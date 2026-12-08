-- tetto. · migração 013: contas parceladas (aparece "1 de 3", "2 de 3"…).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.contas
  add column if not exists parcelas integer check (parcelas is null or parcelas between 2 and 120);
