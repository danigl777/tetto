-- tetto. · migração 005: data do primeiro aluguel (para contratos com carência).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.contratos
  add column if not exists primeiro_aluguel date;
