-- tetto. · migração 002: CNPJ e representante legal, condomínio, prefeitura,
-- forma de pagamento, regras de atraso para o boleto e caução.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

alter table public.inquilinos
  add column if not exists tipo_pessoa text not null default 'pf',
  add column if not exists documento text,
  add column if not exists rep_nome text,
  add column if not exists rep_cpf text,
  add column if not exists rep_endereco text;

alter table public.imoveis
  add column if not exists em_condominio boolean not null default false,
  add column if not exists site_prefeitura text;

alter table public.contratos
  add column if not exists forma_pagamento text not null default 'boleto',
  add column if not exists dados_bancarios text,
  add column if not exists multa_percentual numeric(5,2),
  add column if not exists juros_percentual_mes numeric(5,2),
  add column if not exists protesto_dias smallint,
  add column if not exists caucao_valor numeric(12,2),
  add column if not exists caucao_data date;

do $$ begin
  alter table public.inquilinos add constraint inquilinos_tipo_pessoa_chk check (tipo_pessoa in ('pf','pj'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.contratos add constraint contratos_forma_pagamento_chk check (forma_pagamento in ('boleto','transferencia'));
exception when duplicate_object then null; end $$;
