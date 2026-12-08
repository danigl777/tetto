-- tetto. · migração 014: aba Judiciais (processos com ou sem acordo, parcelas com baixa e anexos).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.processos
  add column if not exists vara text,
  add column if not exists advogado text,
  add column if not exists assunto text,                         -- ex.: despejo, cobrança, acordo de aluguéis
  add column if not exists situacao text not null default 'acordo', -- andamento | acordo | encerrado
  add column if not exists obs text;
-- processo só para acompanhar ainda não tem acordo
alter table public.processos alter column valor_acordado drop not null;
alter table public.processos alter column num_parcelas drop not null;
alter table public.processos alter column primeiro_vencimento drop not null;
alter table public.processos drop constraint if exists processos_num_parcelas_check;

alter table public.parcelas_judiciais
  add column if not exists valor_pago numeric(12,2),
  add column if not exists comprovante_path text;

create table if not exists public.processos_arquivos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  processo_id uuid not null references public.processos(id) on delete cascade,
  path text not null,
  nome text,
  created_at timestamptz not null default now()
);
alter table public.processos_arquivos enable row level security;
drop policy if exists "dono" on public.processos_arquivos;
create policy "dono" on public.processos_arquivos for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

alter table public.processos enable row level security;
alter table public.parcelas_judiciais enable row level security;
drop policy if exists "dono" on public.processos;
create policy "dono" on public.processos for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "dono" on public.parcelas_judiciais;
create policy "dono" on public.parcelas_judiciais for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists parcelas_judiciais_owner_idx on public.parcelas_judiciais (owner_id, vencimento);

grant select, insert, update, delete on public.processos, public.parcelas_judiciais, public.processos_arquivos to authenticated, service_role;
