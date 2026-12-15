-- Hipócrates · ranking
-- Depende de 20261214_hipocrates_dados_do_aluno.sql (tabela hip_tentativas).
-- Só cria coisas novas: não apaga nem altera dados que já existem.
--
-- Como funciona:
--  * o app manda cada resposta do aluno logado para hip_tentativas, com a grande área;
--  * o aluno escolhe um apelido em hip_ranking_perfil e pode ficar de fora;
--  * a função hip_ranking() devolve só apelido, posição, questões e acerto de quem participa.
--    Ninguém lê as respostas dos outros: a função soma e devolve só esses números.

alter table public.hip_tentativas add column if not exists grande_area text;
create unique index if not exists hip_tentativas_unica on public.hip_tentativas (user_id, questao_id, respondida_em);
create index if not exists hip_tentativas_quando on public.hip_tentativas (respondida_em);

-- resposta com data no futuro vira "agora" (o app manda o horário em que o aluno respondeu)
create or replace function public.hip_tentativas_sem_futuro() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.respondida_em > now() + interval '10 minutes' then new.respondida_em := now(); end if;
  return new;
end $$;
drop trigger if exists hip_tentativas_sem_futuro on public.hip_tentativas;
create trigger hip_tentativas_sem_futuro before insert or update on public.hip_tentativas
  for each row execute function public.hip_tentativas_sem_futuro();

create table if not exists public.hip_ranking_perfil (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  apelido       text not null check (char_length(btrim(apelido)) between 3 and 24),
  participa     boolean not null default true,
  atualizado_em timestamptz not null default now()
);
create unique index if not exists hip_ranking_apelido_unico on public.hip_ranking_perfil (lower(btrim(apelido)));
alter table public.hip_ranking_perfil enable row level security;
drop policy if exists hip_ranking_perfil_dono on public.hip_ranking_perfil;
create policy hip_ranking_perfil_dono on public.hip_ranking_perfil for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- p_periodo: 'semana' | 'mes' | 'ano' | 'sempre'   (horário de Brasília/Bahia; semana começa na segunda)
-- p_criterio: 'questoes' | 'acerto'   (acerto só conta quem fez 50 questões ou mais no período)
-- p_area: nome da grande área, ou null para o geral
-- Conta cada questão uma vez por período, pela primeira resposta dada nele.
create or replace function public.hip_ranking(p_periodo text, p_criterio text default 'questoes', p_area text default null, p_limite int default 50)
returns table (posicao int, apelido text, questoes int, acerto numeric, sou_eu boolean)
language sql stable security definer set search_path = public as $$
  with inicio as (
    select case p_periodo
      when 'semana' then date_trunc('week',  now() at time zone 'America/Bahia') at time zone 'America/Bahia'
      when 'mes'    then date_trunc('month', now() at time zone 'America/Bahia') at time zone 'America/Bahia'
      when 'ano'    then date_trunc('year',  now() at time zone 'America/Bahia') at time zone 'America/Bahia'
      else '-infinity'::timestamptz end as t
  ),
  primeiras as (
    select distinct on (t.user_id, t.questao_id) t.user_id, t.correta
    from public.hip_tentativas t, inicio i
    where t.respondida_em >= i.t and (p_area is null or t.grande_area = p_area)
    order by t.user_id, t.questao_id, t.respondida_em
  ),
  por_aluno as (
    select p.user_id, count(*)::int as questoes, round(100.0 * avg(p.correta::int), 1) as acerto
    from primeiras p group by p.user_id
  ),
  visiveis as (
    select a.*, r.apelido from por_aluno a join public.hip_ranking_perfil r on r.user_id = a.user_id
    where r.participa and (p_criterio <> 'acerto' or a.questoes >= 50)
  ),
  ordenados as (
    select (rank() over (order by case when p_criterio = 'acerto' then v.acerto else v.questoes end desc, v.questoes desc))::int as posicao,
           v.apelido, v.questoes, v.acerto, v.user_id = auth.uid() as sou_eu
    from visiveis v
  )
  select * from ordenados o
  where o.posicao <= greatest(1, least(coalesce(p_limite, 50), 100)) or o.sou_eu
  order by o.posicao, o.apelido;
$$;
revoke all on function public.hip_ranking(text, text, text, int) from public, anon;
grant execute on function public.hip_ranking(text, text, text, int) to authenticated;
