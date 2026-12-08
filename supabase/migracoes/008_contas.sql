-- tetto. · migração 008: contas a pagar (minhas e do inquilino) com repetição mensal.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.contas
  add column if not exists categoria text,
  add column if not exists fim date,            -- até quando repete (vazio = sem data para acabar)
  add column if not exists obs text;

-- um pagamento por conta e por mês (contas que repetem têm um registro a cada mês pago)
create table if not exists public.contas_pagamentos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conta_id uuid not null references public.contas(id) on delete cascade,
  referencia date not null,                      -- primeiro dia do mês
  valor_pago numeric(12,2) not null,
  pago_em date not null,
  comprovante_path text,
  created_at timestamptz not null default now(),
  unique (conta_id, referencia)
);

alter table public.contas_pagamentos enable row level security;
drop policy if exists "dono" on public.contas_pagamentos;
create policy "dono" on public.contas_pagamentos for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists contas_pagamentos_owner_idx on public.contas_pagamentos (owner_id);
create index if not exists contas_owner_idx on public.contas (owner_id);

grant select, insert, update, delete on public.contas, public.contas_pagamentos to authenticated, service_role;
