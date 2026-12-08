-- tetto. · migração 007: enquadramento da foto de capa do imóvel (posição e zoom).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.imoveis
  add column if not exists foto_pos_x numeric(5,2) not null default 50,
  add column if not exists foto_pos_y numeric(5,2) not null default 50,
  add column if not exists foto_zoom numeric(4,2) not null default 1;
