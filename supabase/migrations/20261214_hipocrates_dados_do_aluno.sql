-- Hipócrates · dados do aluno
-- PARA REVISÃO. Não foi aplicada em nenhum banco.
--
-- Na versão 1 do app esses dados ficam no navegador (localStorage, por usuário).
-- Estas tabelas são o espelho no Supabase para sincronizar entre aparelhos.
-- Todas usam RLS: cada aluno lê e escreve só o que é dele.
-- As questões continuam como arquivos estáticos; aqui só entram IDs.

create table if not exists public.hip_tentativas (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  questao_id  text not null,
  alternativa text not null,
  correta     boolean not null,
  origem      text not null check (origem in ('banco','lista','simulado','caderno')),
  ref_id      uuid,                       -- lista ou simulado de origem
  respondida_em timestamptz not null default now()
);
create index if not exists hip_tentativas_user_q on public.hip_tentativas (user_id, questao_id, respondida_em desc);

create table if not exists public.hip_pastas (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users(id) on delete cascade,
  nome      text not null check (char_length(nome) between 1 and 60),
  pai_id    uuid references public.hip_pastas(id) on delete set null,
  criada_em timestamptz not null default now()
);

create table if not exists public.hip_listas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  nome       text not null check (char_length(nome) between 1 and 100),
  pasta_id   uuid references public.hip_pastas(id) on delete set null,
  tipo       text not null default 'lista' check (tipo in ('lista','simulado')),
  questoes   text[] not null check (cardinality(questoes) between 1 and 1000),
  tempo_min  int check (tempo_min is null or tempo_min between 5 and 600),
  ultima_pos int not null default 0,
  criada_em  timestamptz not null default now()
);

create table if not exists public.hip_simulados_exec (
  lista_id           uuid primary key references public.hip_listas(id) on delete cascade,
  user_id            uuid not null references auth.users(id) on delete cascade,
  iniciado_em        timestamptz not null default now(),
  finalizado_em      timestamptz,
  respostas          jsonb not null default '{}'::jsonb,   -- { questao_id: alternativa }
  atual              int not null default 0,
  segundos_restantes int not null
);

create table if not exists public.hip_caderno_erros (
  user_id          uuid not null references auth.users(id) on delete cascade,
  questao_id       text not null,
  motivo           text check (motivo is null or char_length(motivo) <= 60),  -- tipo pronto ou criado pelo aluno
  nota             text,
  nivel            int not null default 0,          -- 0..3 → revisões em 1, 3, 7, 15 dias
  proxima_revisao  date not null,
  acertos_seguidos int not null default 0,
  vezes_errada     int not null default 1,
  entrou_em        timestamptz not null default now(),
  dominada_em      timestamptz,
  primary key (user_id, questao_id)
);
create index if not exists hip_caderno_revisao on public.hip_caderno_erros (user_id, proxima_revisao) where dominada_em is null;

create table if not exists public.hip_flashcards (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  frente     text not null,
  verso      text not null,
  baralho    text not null default 'Meus flashcards',
  questao_id text,
  criado_em  timestamptz not null default now()
);

-- estado de repetição espaçada (SM-2) dos flashcards próprios e da base
create table if not exists public.hip_flashcards_srs (
  user_id      uuid not null references auth.users(id) on delete cascade,
  card_id      text not null,
  ease_factor  numeric(4,2) not null default 2.5,
  intervalo    int not null default 1,
  repeticoes   int not null default 0,
  vence_em     date not null,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, card_id)
);

create table if not exists public.hip_preferencias (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  por_pagina  int not null default 5,
  fonte       numeric(3,2) not null default 1,
  meta_diaria int not null default 30,
  ordem       text not null default 'padrao',
  filtro      jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- RLS: dono lê e escreve só as próprias linhas
do $$
declare t text;
begin
  foreach t in array array['hip_tentativas','hip_pastas','hip_listas','hip_simulados_exec','hip_caderno_erros','hip_flashcards','hip_flashcards_srs','hip_preferencias']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_dono', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_dono', t);
  end loop;
end $$;
