-- tetto. · migração 021: notificações no celular (contas a vencer e relatório pronto).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez.

-- celulares/computadores que ativaram as notificações
create table if not exists public.push_inscricoes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  aparelho text,
  created_at timestamptz not null default now()
);
create index if not exists push_inscricoes_owner on public.push_inscricoes(owner_id);

-- chaves do app para assinar as notificações (geradas sozinhas no primeiro uso)
create table if not exists public.push_config (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null
);

-- o que já foi avisado (para não repetir no mesmo dia)
create table if not exists public.push_enviados (
  owner_id uuid not null references auth.users(id) on delete cascade,
  chave text not null,
  enviado_em timestamptz not null default now(),
  primary key (owner_id, chave)
);

-- só o servidor do app mexe nessas tabelas
alter table public.push_inscricoes enable row level security;
alter table public.push_config enable row level security;
alter table public.push_enviados enable row level security;
revoke all on public.push_config from anon, authenticated;
grant all on public.push_inscricoes, public.push_config, public.push_enviados to service_role;
