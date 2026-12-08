-- tetto. · migração 017: contas que o inquilino reembolsa (IPTU, condomínio…) junto com o aluguel.
-- A empresa paga a conta e o valor entra no boleto do inquilino do galpão (e no PIS/COFINS).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez.

alter table public.contas add column if not exists reembolso boolean not null default false;
