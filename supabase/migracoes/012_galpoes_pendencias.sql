-- tetto. · migração 012: habite-se e alvará do imóvel, ficha do galpão (contas ligadas e reparos)
-- e pendências anteriores ao app (ex.: boleto em atraso que já foi para protesto).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.imoveis
  add column if not exists habite_se_path text,
  add column if not exists alvara_path text;

-- conta ligada a um galpão (IPTU, condomínio, água, luz…)
alter table public.contas
  add column if not exists imovel_id uuid references public.imoveis(id) on delete set null;
create index if not exists contas_imovel_idx on public.contas (imovel_id);

-- reparos e manutenções feitos no galpão
create table if not exists public.reparos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  imovel_id uuid not null references public.imoveis(id) on delete cascade,
  data date not null,
  descricao text not null,
  valor numeric(12,2),
  fornecedor text,
  comprovante_path text,
  created_at timestamptz not null default now()
);
alter table public.reparos enable row level security;
drop policy if exists "dono" on public.reparos;
create policy "dono" on public.reparos for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists reparos_owner_idx on public.reparos (owner_id, imovel_id);

-- pendências de antes do app: boletos atrasados, protestos, acordos…
create table if not exists public.pendencias (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  inquilino_id uuid not null references public.inquilinos(id) on delete cascade,
  descricao text not null,                        -- ex.: Aluguel de agosto/2026
  vencimento date,
  valor numeric(12,2) not null,
  protestado boolean not null default false,
  obs text,
  pago_em date,
  valor_pago numeric(12,2),
  comprovante_path text,
  created_at timestamptz not null default now()
);
alter table public.pendencias enable row level security;
drop policy if exists "dono" on public.pendencias;
create policy "dono" on public.pendencias for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists pendencias_owner_idx on public.pendencias (owner_id, inquilino_id);

grant select, insert, update, delete on public.reparos, public.pendencias to authenticated, service_role;
