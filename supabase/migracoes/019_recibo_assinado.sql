-- tetto. · migração 019: recibo assinado fora do app (Adobe + certificado do Windows).
-- O recibo só é liberado para envio depois que o PDF assinado é anexado.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez.

alter table public.baixas add column if not exists recibo_assinado boolean not null default true;
