-- tetto. · migração 018: correção (IGP-M/IPCA) já aplicada ao aluguel, mostrada separada do valor base.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez.

alter table public.contratos add column if not exists reajuste_valor numeric(12,2);
