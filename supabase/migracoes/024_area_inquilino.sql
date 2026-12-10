-- tetto. · migração 024: área do inquilino (pagamento informado, contas do inquilino e relatório).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez.

-- 1) pagamento do aluguel informado pelo inquilino (o proprietário confere e dá baixa)
create table if not exists public.pagamentos_informados (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  inquilino_id uuid not null references public.inquilinos(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  referencia date not null,               -- primeiro dia do mês do aluguel
  pago_em date not null,
  valor numeric(12,2) not null,
  comprovante_path text,
  obs text,
  situacao text not null default 'pendente' check (situacao in ('pendente','confirmado','recusado')),
  created_at timestamptz not null default now()
);
alter table public.pagamentos_informados enable row level security;
drop policy if exists "dono" on public.pagamentos_informados;
create policy "dono" on public.pagamentos_informados for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists pag_inf_owner_idx on public.pagamentos_informados (owner_id, situacao);

-- 2) contas do inquilino: lembrete por e-mail (as contas ficam na mesma tabela, com origem = 'inquilino')
alter table public.contas add column if not exists lembrete boolean not null default true;

-- 3) relatório mensal do inquilino (conferido e aprovado por ele)
create table if not exists public.relatorios_inquilino (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  inquilino_id uuid not null references public.inquilinos(id) on delete cascade,
  referencia date not null,
  aprovado_em timestamptz,
  created_at timestamptz not null default now(),
  unique (inquilino_id, referencia)
);
alter table public.relatorios_inquilino enable row level security;
drop policy if exists "dono" on public.relatorios_inquilino;
create policy "dono" on public.relatorios_inquilino for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

grant select, insert, update, delete on public.pagamentos_informados, public.relatorios_inquilino to authenticated, service_role;
