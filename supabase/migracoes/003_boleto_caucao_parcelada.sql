-- tetto. · migração 003: aviso de envio do boleto, caução parcelada e comprovante da caução.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.contratos
  add column if not exists boleto_envio_dias smallint not null default 10,
  add column if not exists caucao_parcelada boolean not null default false,
  add column if not exists caucao_parcelas jsonb not null default '[]'::jsonb,
  add column if not exists caucao_comprovante_path text;
