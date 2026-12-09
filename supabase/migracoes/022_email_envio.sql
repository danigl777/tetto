-- tetto. · migração 022: envio do relatório aprovado por e-mail (pelo Gmail da empresa).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez.

create table if not exists public.email_envio (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  gmail text not null,
  senha_app text not null,
  updated_at timestamptz not null default now()
);
-- só o servidor do app lê (a senha nunca vai para o navegador)
alter table public.email_envio enable row level security;
revoke all on public.email_envio from anon, authenticated;
grant all on public.email_envio to service_role;
