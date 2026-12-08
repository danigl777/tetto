-- tetto. · migração 016: venda de terreno no formato da planilha
-- (comissão dividida entre corretores, PIS/COFINS por parcela e IRPJ/CSLL trimestral)
-- e já cadastra a venda de R$ 1.300.000 com as 12 parcelas (pagas até 24/11/2026).
-- Rode em Supabase > SQL Editor > New query > Run. Precisa da 015 rodada antes. Pode rodar mais de uma vez.

alter table public.vendas add column if not exists valor_total numeric(14,2);
alter table public.vendas add column if not exists comissionados jsonb not null default '[]'::jsonb; -- [{"nome":"…","pct":50}]

alter table public.vendas_parcelas add column if not exists comissao_pagos jsonb not null default '{}'::jsonb; -- {"0":"2026-07-24"} por corretor
alter table public.vendas_parcelas add column if not exists imposto_valor numeric(12,2);   -- PIS/COFINS da parcela (vazio = calcula pela alíquota)
alter table public.vendas_parcelas add column if not exists imposto_pago_em date;

create table if not exists public.vendas_irpj (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  venda_id uuid not null references public.vendas(id) on delete cascade,
  referencia text not null,                -- ex.: 3º trimestre/2026
  valor numeric(12,2) not null,
  vencimento date,
  pago_em date,
  created_at timestamptz not null default now()
);
alter table public.vendas_irpj enable row level security;
drop policy if exists "dono" on public.vendas_irpj;
create policy "dono" on public.vendas_irpj for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
grant select, insert, update, delete on public.vendas_irpj to authenticated, service_role;

-- cadastra a venda da planilha (só se ainda não houver nenhuma venda)
do $$
declare
  dono uuid := (select owner_id from public.imoveis group by owner_id order by count(*) desc limit 1);
  v uuid;
begin
  if dono is null or exists (select 1 from public.vendas where owner_id = dono) then return; end if;
  insert into public.vendas (owner_id, descricao, valor_total, total_parcelas, comissao_pct, aliquota_pct, comissionados)
  values (dono, 'Venda do terreno', 1300000, 12, 6, 3.65,
          '[{"nome":"Corretor 1","pct":50},{"nome":"Corretor 2","pct":25},{"nome":"Corretor 3","pct":25}]'::jsonb)
  returning id into v;

  insert into public.vendas_parcelas (owner_id, venda_id, numero, vencimento, valor, recebida_em, valor_pago, comissao_valor, comissao_pagos, imposto_valor, imposto_pago_em) values
    (dono, v, 1,  '2026-07-24', 325000, '2026-07-24', 325000, 19500, '{"0":"2026-07-24","1":"2026-07-24","2":"2026-07-24"}', 11862.50, '2026-08-25'),
    (dono, v, 2,  '2026-08-24', 325000, '2026-08-24', 325000, 19500, '{"0":"2026-08-24","1":"2026-08-24","2":"2026-08-24"}', 11862.50, '2026-09-25'),
    (dono, v, 3,  '2026-09-24', 65000,  '2026-09-24', 65000,  3900,  '{"0":"2026-09-24","1":"2026-09-24","2":"2026-09-24"}', 2372.50,  '2026-10-25'),
    (dono, v, 4,  '2026-10-24', 65000,  '2026-10-23', 65000,  3900,  '{"0":"2026-10-23","1":"2026-10-23","2":"2026-10-23"}', 2372.50, '2026-11-25'),
    (dono, v, 5,  '2026-11-24', 65000,  '2026-11-24', 65000,  3900,  '{"0":"2026-11-24","1":"2026-11-24","2":"2026-11-24"}', 2372.50, '2026-12-08'),
    (dono, v, 6,  '2026-12-24', 65000, null, null, 3900, '{}', null, null),
    (dono, v, 7,  '2027-01-24', 65000, null, null, 3900, '{}', null, null),
    (dono, v, 8,  '2027-02-24', 65000, null, null, 3900, '{}', null, null),
    (dono, v, 9,  '2027-03-24', 65000, null, null, 3900, '{}', null, null),
    (dono, v, 10, '2027-04-24', 65000, null, null, 3900, '{}', null, null),
    (dono, v, 11, '2027-05-24', 65000, null, null, 3900, '{}', null, null),
    (dono, v, 12, '2027-06-24', 65000, null, null, 3900, '{}', null, null);

  insert into public.vendas_irpj (owner_id, venda_id, referencia, valor, vencimento, pago_em)
  values (dono, v, '3º trimestre/2026', 22021.94, '2026-10-30', '2026-10-30');
end $$;

-- PIS/COFINS da venda vai na mesma guia dos aluguéis: tudo recebido até novembro/2026 já está pago
update public.vendas_parcelas set imposto_pago_em = coalesce(imposto_pago_em, '2026-12-08')
where recebida_em is not null and recebida_em <= '2026-11-30' and imposto_pago_em is null;
