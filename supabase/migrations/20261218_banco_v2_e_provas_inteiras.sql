-- Colunas acrescentadas à tabela questoes em 18 e 19/dez/2026, já aplicadas no Supabase
-- pelo SQL Editor (banco v2 e provas inteiras). Só acrescentam; não apagam nada.
alter table questoes add column if not exists prova_de_titulo boolean not null default false; -- prova de título de especialista
alter table questoes add column if not exists gabarito_situacao text;  -- definitivo_oficial, medway_enare_2023, sem_definitivo, nao_conferido, nao_casado
alter table questoes add column if not exists gabarito_fonte text;     -- endereço do gabarito definitivo (ou v32)
alter table questoes add column if not exists so_na_prova boolean not null default false; -- aparece só na prova inteira, não conta no banco
alter table questoes add column if not exists repetida_de text;                           -- id da questão igual que conta no banco
alter table questoes add column if not exists oculta boolean not null default false;      -- fora do site, sem apagar
