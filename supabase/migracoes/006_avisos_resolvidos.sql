-- tetto. · migração 006: avisos do Painel marcados como resolvidos.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

create table if not exists public.avisos_resolvidos (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  chave text not null,
  resolvido_em timestamptz not null default now(),
  primary key (owner_id, chave)
);

alter table public.avisos_resolvidos enable row level security;
drop policy if exists "dono" on public.avisos_resolvidos;
create policy "dono" on public.avisos_resolvidos for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

grant select, insert, update, delete on public.avisos_resolvidos to authenticated, service_role;
