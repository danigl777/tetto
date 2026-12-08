-- tetto. · migração 009: boletos e notas anexados às contas, um conjunto por mês.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

create table if not exists public.contas_arquivos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conta_id uuid not null references public.contas(id) on delete cascade,
  referencia date not null,                      -- primeiro dia do mês
  path text not null,
  nome text,
  created_at timestamptz not null default now()
);

alter table public.contas_arquivos enable row level security;
drop policy if exists "dono" on public.contas_arquivos;
create policy "dono" on public.contas_arquivos for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists contas_arquivos_owner_idx on public.contas_arquivos (owner_id, referencia);

grant select, insert, update, delete on public.contas_arquivos to authenticated, service_role;
