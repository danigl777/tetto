-- tetto. · esquema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro em Supabase > SQL Editor > New query > Run.
-- Todo registro pertence a um proprietário (owner_id = usuário logado),
-- e as regras de acesso (RLS) garantem que cada um veja só os próprios dados.

create extension if not exists pgcrypto;

-- Perfil da proprietária (1 por usuário do Supabase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  telefone text,
  idioma text not null default 'pt',
  -- dados da locadora (aparecem no recibo)
  razao_social text,
  cpf_cnpj text,
  email_contato text,
  site text,
  created_at timestamptz not null default now()
);

create table if not exists public.imoveis (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,             -- ex.: Apto 302
  endereco text,
  tipo text,                      -- apartamento, casa, sala comercial, studio
  foto_path text,
  iptu text,
  planta_path text,
  site_condominio text,
  created_at timestamptz not null default now()
);

create table if not exists public.inquilinos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,
  telefone text,                  -- com WhatsApp
  email text,
  imovel_id uuid references public.imoveis(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.contratos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  inquilino_id uuid not null references public.inquilinos(id) on delete cascade,
  imovel_id uuid references public.imoveis(id) on delete set null,
  valor numeric(12,2) not null,
  dia_vencimento smallint not null check (dia_vencimento between 1 and 31),
  inicio date not null,
  fim date,
  indice_reajuste text not null default 'IGP-M',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.contrato_documentos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  tipo text not null check (tipo in ('contrato','aditivo')),
  nome text,
  arquivo_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.boletos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  referencia date not null,       -- primeiro dia do mês de referência
  vencimento date not null,
  valor numeric(12,2) not null,
  pdf_path text,
  linha_digitavel text,
  enviado_em timestamptz,
  situacao text not null default 'a_emitir'
    check (situacao in ('a_emitir','enviado','pago','atrasado','cancelado')),
  created_at timestamptz not null default now(),
  unique (contrato_id, referencia)
);

create table if not exists public.baixas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  boleto_id uuid not null unique references public.boletos(id) on delete cascade,
  vencimento date not null,
  valor_pago numeric(12,2) not null,
  data_pagamento date not null,
  numero_recibo text not null,    -- ex.: 2026-0012
  assinatura_nome text,
  assinatura_em timestamptz,
  assinatura_codigo text,
  recibo_pdf_path text,
  created_at timestamptz not null default now(),
  unique (owner_id, numero_recibo)
);

create table if not exists public.contas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  origem text not null check (origem in ('proprietaria','inquilino')),
  inquilino_id uuid references public.inquilinos(id) on delete set null,
  descricao text not null,
  valor numeric(12,2) not null,
  vencimento date not null,
  repete_mensal boolean not null default false,
  lembrete boolean not null default true,
  valor_pago numeric(12,2),
  pago_em date,
  created_at timestamptz not null default now()
);

create table if not exists public.processos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  inquilino_id uuid not null references public.inquilinos(id) on delete cascade,
  numero text not null,
  valor_acordado numeric(12,2) not null,
  num_parcelas smallint not null check (num_parcelas > 0),
  primeiro_vencimento date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.parcelas_judiciais (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  processo_id uuid not null references public.processos(id) on delete cascade,
  numero smallint not null,
  vencimento date not null,
  valor numeric(12,2) not null,
  recebida_em date,
  unique (processo_id, numero)
);

create table if not exists public.laudos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  tipo text not null default 'observacao' check (tipo in ('laudo_entrada','observacao')),
  texto text,
  fotos text[] not null default '{}',
  data date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.mensagens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  inquilino_id uuid references public.inquilinos(id) on delete set null,
  tipo text not null,             -- boleto, lembrete, atraso, baixa, documento
  texto text,
  canal text not null check (canal in ('email','whatsapp')),
  enviada_em timestamptz not null default now()
);

-- Tentativas de login (bloqueio após 5 erros por 15 min).
-- Só o servidor (service_role) acessa: RLS ligado e nenhuma regra para usuários.
create table if not exists public.login_tentativas (
  email text primary key,
  falhas smallint not null default 0,
  bloqueado_ate timestamptz,
  atualizado_em timestamptz not null default now()
);

-- Regras de acesso: cada proprietária só vê e altera o que é dela.
alter table public.profiles enable row level security;
alter table public.login_tentativas enable row level security;

drop policy if exists "perfil próprio" on public.profiles;
create policy "perfil próprio" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['imoveis','inquilinos','contratos','contrato_documentos','boletos',
    'baixas','contas','processos','parcelas_judiciais','laudos','mensagens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "dono" on public.%I', t);
    execute format('create policy "dono" on public.%I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
    execute format('create index if not exists %I on public.%I (owner_id)', t || '_owner_idx', t);
  end loop;
end $$;

-- Cria o perfil automaticamente quando a conta é criada
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nome) values (new.id, new.raw_user_meta_data->>'nome')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- Arquivos (boletos, contratos, fotos, recibos): bucket privado,
-- cada proprietária só acessa a pasta com o próprio id (ex.: <owner_id>/boletos/...).
insert into storage.buckets (id, name, public) values ('arquivos', 'arquivos', false)
  on conflict (id) do nothing;

drop policy if exists "arquivos do dono" on storage.objects;
create policy "arquivos do dono" on storage.objects for all
  using (bucket_id = 'arquivos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'arquivos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Migrações posteriores (rode também em instalações novas):
-- supabase/migracoes/002_cadastro_completo.sql
-- supabase/migracoes/003_boleto_caucao_parcelada.sql
-- supabase/migracoes/004_permissoes.sql
-- supabase/migracoes/005_primeiro_aluguel.sql
-- supabase/migracoes/006_avisos_resolvidos.sql
-- supabase/migracoes/007_enquadramento_foto.sql
-- supabase/migracoes/008_contas.sql
-- supabase/migracoes/009_arquivos_contas.sql
-- supabase/migracoes/010_relatorios.sql
-- supabase/migracoes/011_vencimento_do_mes.sql
-- supabase/migracoes/012_galpoes_pendencias.sql
-- supabase/migracoes/013_parcelas.sql
-- supabase/migracoes/014_judiciais.sql
-- supabase/migracoes/015_venda_terreno.sql
-- supabase/migracoes/016_venda_comissoes_impostos.sql
-- supabase/migracoes/017_reembolso_inquilino.sql
-- supabase/migracoes/018_reajuste_aplicado.sql
-- supabase/migracoes/019_recibo_assinado.sql
