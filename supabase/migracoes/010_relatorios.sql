-- tetto. · migração 010: relatórios mensais (rascunho até a conferência, depois aprovado e guardado).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

create table if not exists public.relatorios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  referencia date not null,                      -- primeiro dia do mês
  situacao text not null default 'rascunho' check (situacao in ('rascunho','aprovado')),
  dados jsonb,                                   -- retrato do mês no momento da aprovação
  obs text,                                      -- anotações da conferência (extrato do banco etc.)
  aprovado_em timestamptz,
  pdf_path text,
  created_at timestamptz not null default now(),
  unique (owner_id, referencia)
);

alter table public.relatorios enable row level security;
drop policy if exists "dono" on public.relatorios;
create policy "dono" on public.relatorios for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists relatorios_owner_idx on public.relatorios (owner_id, referencia);

grant select, insert, update, delete on public.relatorios to authenticated, service_role;
