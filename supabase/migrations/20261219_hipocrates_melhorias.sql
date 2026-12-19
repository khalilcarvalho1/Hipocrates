-- Hipócrates · melhorias de 19/dez/2026
-- Rodar no SQL Editor do Supabase (projeto nvojyyeljpasiqlmznic). Pode rodar de novo sem erro.
-- Não apaga nem muda nenhuma questão: só cria tabelas, colunas, funções e um índice.
--
-- 1. hip_dados_aluno: listas, caderno, flashcards, favoritas e anotações de cada aluno, para ver
--    o mesmo em todo aparelho (as respostas já ficam em hip_tentativas).
-- 2. hip_tentativas.ref: de qual lista ou simulado veio a resposta.
-- 3. hip_avisos_erro e hip_admins: o botão "Avisar erro nesta questão" e a fila /avisos.
-- 4. hip_estatistica e hip_dificuldade: quantos marcaram cada letra e a dificuldade real.
-- 5. hip_buscar: busca por palavra nos enunciados (o índice está no arquivo 2, separado).

-- ── 1. dados do aluno ───────────────────────────────────────────────────────
create table if not exists public.hip_dados_aluno (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  dados         jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  constraint hip_dados_aluno_tamanho check (pg_column_size(dados) < 2000000)
);
alter table public.hip_dados_aluno enable row level security;
drop policy if exists hip_dados_aluno_dono on public.hip_dados_aluno;
create policy hip_dados_aluno_dono on public.hip_dados_aluno for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── 2. origem da resposta ───────────────────────────────────────────────────
alter table public.hip_tentativas add column if not exists ref text;
create index if not exists hip_tentativas_q on public.hip_tentativas (questao_id);

-- ── 3. avisos de erro ───────────────────────────────────────────────────────
create table if not exists public.hip_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.hip_admins enable row level security;  -- sem política: ninguém lê pela API

create or replace function public.hip_sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hip_admins where user_id = auth.uid())
$$;
grant execute on function public.hip_sou_admin() to authenticated;

create table if not exists public.hip_avisos_erro (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  questao_id text not null check (char_length(questao_id) <= 200),
  tipo       text not null check (tipo in ('gabarito','enunciado','alternativas','imagem','tema','prova','outro')),
  texto      text check (texto is null or char_length(texto) <= 1000),
  situacao   text not null default 'aberto' check (situacao in ('aberto','corrigido','descartado')),
  criado_em  timestamptz not null default now()
);
create index if not exists hip_avisos_fila on public.hip_avisos_erro (situacao, criado_em desc);
create index if not exists hip_avisos_questao on public.hip_avisos_erro (questao_id);
alter table public.hip_avisos_erro enable row level security;
drop policy if exists hip_avisos_inserir on public.hip_avisos_erro;
drop policy if exists hip_avisos_ler on public.hip_avisos_erro;
drop policy if exists hip_avisos_mudar on public.hip_avisos_erro;
create policy hip_avisos_inserir on public.hip_avisos_erro for insert to authenticated
  with check (user_id = auth.uid() and situacao = 'aberto');
create policy hip_avisos_ler on public.hip_avisos_erro for select to authenticated
  using (user_id = auth.uid() or public.hip_sou_admin());
create policy hip_avisos_mudar on public.hip_avisos_erro for update to authenticated
  using (public.hip_sou_admin()) with check (public.hip_sou_admin());

-- no máximo 40 avisos por aluno por dia
create or replace function public.hip_avisos_limite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.hip_avisos_erro where user_id = new.user_id and criado_em > now() - interval '1 day') >= 40 then
    raise exception 'limite de avisos por dia';
  end if;
  return new;
end $$;
drop trigger if exists hip_avisos_limite on public.hip_avisos_erro;
create trigger hip_avisos_limite before insert on public.hip_avisos_erro for each row execute function public.hip_avisos_limite();

-- ── 4. estatística e dificuldade (só a primeira resposta de cada aluno conta) ──
create or replace function public.hip_estatistica(p_ids text[]) returns table (questao_id text, alternativa text, n bigint)
language sql stable security definer set search_path = public as $$
  with primeira as (
    select distinct on (t.user_id, t.questao_id) t.questao_id, lower(t.alternativa) as alternativa
    from public.hip_tentativas t
    where t.questao_id = any (p_ids[1:50])
    order by t.user_id, t.questao_id, t.respondida_em asc
  )
  select questao_id, alternativa, count(*) from primeira group by 1, 2
$$;
grant execute on function public.hip_estatistica(text[]) to anon, authenticated;

create or replace function public.hip_dificuldade(p_minimo int default 20) returns table (questao_id text, acertos bigint, total bigint)
language sql stable security definer set search_path = public as $$
  with primeira as (
    select distinct on (t.user_id, t.questao_id) t.questao_id, t.correta
    from public.hip_tentativas t
    order by t.user_id, t.questao_id, t.respondida_em asc
  )
  select questao_id, count(*) filter (where correta), count(*)
  from primeira group by 1 having count(*) >= greatest(coalesce(p_minimo, 20), 10)
$$;
grant execute on function public.hip_dificuldade(int) to anon, authenticated;

-- ── 5. busca por palavra ─────────────────────────────────────────────────────
create extension if not exists unaccent with schema extensions;
create or replace function public.hip_sem_acento(t text) returns text
language sql immutable parallel safe set search_path = public, extensions as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))
$$;

-- Usa o índice do arquivo 2 quando ele existe; sem o índice, procura do jeito lento.
create or replace function public.hip_buscar(p_termo text, p_limite int default 1000) returns table (id text)
language plpgsql stable set search_path = public, extensions as $$
declare
  t text := btrim(coalesce(p_termo, ''));
begin
  if char_length(t) < 3 then return; end if;
  if exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'questoes_busca') then
    return query
      select q.id from public.questoes q
      where to_tsvector('portuguese', public.hip_sem_acento(q.enunciado)) @@ websearch_to_tsquery('portuguese', public.hip_sem_acento(t))
        and not coalesce(q.oculta, false)
      limit least(greatest(coalesce(p_limite, 1000), 1), 1000);
  else
    return query
      select q.id from public.questoes q
      where q.enunciado ilike '%' || replace(replace(t, '%', ''), '_', '') || '%'
        and not coalesce(q.oculta, false)
      limit least(greatest(coalesce(p_limite, 1000), 1), 1000);
  end if;
end $$;
grant execute on function public.hip_buscar(text, int) to anon, authenticated;

-- Para ver se ficou tudo certo:
select
  (select count(*) from pg_tables where schemaname = 'public' and tablename in ('hip_dados_aluno','hip_avisos_erro','hip_admins')) as tabelas_novas_de_3,
  (select count(*) from pg_proc where proname in ('hip_estatistica','hip_dificuldade','hip_buscar','hip_sou_admin')) as funcoes_novas_de_4,
  pg_size_pretty(pg_database_size(current_database())) as tamanho_do_banco;
