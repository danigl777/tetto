-- tetto. · migração 015: venda de terreno (parcelas que restam e comissões), separada da locação.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

create table if not exists public.vendas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  descricao text not null,                 -- ex.: Terreno Rua X
  comprador text,
  total_parcelas integer,                  -- total do contrato (ex.: 40), para mostrar "13 de 40"
  comissao_pct numeric(6,3),               -- % de comissão sobre cada parcela recebida
  comissionado text,                       -- quem recebe a comissão
  aliquota_pct numeric(6,3),               -- % de imposto sobre o que entra da venda (calculado à parte)
  obs text,
  created_at timestamptz not null default now()
);

create table if not exists public.vendas_parcelas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  venda_id uuid not null references public.vendas(id) on delete cascade,
  numero integer not null,
  vencimento date not null,
  valor numeric(12,2) not null,
  recebida_em date,
  valor_pago numeric(12,2),
  comprovante_path text,
  comissao_valor numeric(12,2),            -- comissão desta parcela (pode ajustar)
  comissao_paga_em date,
  unique (venda_id, numero)
);

alter table public.vendas enable row level security;
alter table public.vendas_parcelas enable row level security;
drop policy if exists "dono" on public.vendas;
create policy "dono" on public.vendas for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "dono" on public.vendas_parcelas;
create policy "dono" on public.vendas_parcelas for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists vendas_parcelas_owner_idx on public.vendas_parcelas (owner_id, vencimento);

grant select, insert, update, delete on public.vendas, public.vendas_parcelas to authenticated, service_role;
