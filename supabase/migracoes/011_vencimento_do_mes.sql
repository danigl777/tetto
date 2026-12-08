-- tetto. · migração 011: mudar o vencimento de uma conta só num mês (ex.: dia útil diferente).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.contas
  add column if not exists vencimentos_mes jsonb not null default '{}'::jsonb;  -- { "2026-12": "2026-12-11", ... }
