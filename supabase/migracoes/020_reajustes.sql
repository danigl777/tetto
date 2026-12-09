-- tetto. · migração 020: aba Reajustes (data base, índice combinado, histórico).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez.

-- data do último reajuste (ou do início); o próximo é 12 meses depois
alter table public.contratos add column if not exists reajuste_base date;
-- o que o contrato diz sobre o reajuste (cláusula, observação)
alter table public.contratos add column if not exists reajuste_obs text;
-- percentual mínimo do contrato (ex.: 2% se o IGP-M vier menor ou negativo)
alter table public.contratos add column if not exists reajuste_minimo numeric(5,2);

create table if not exists public.reajustes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  data date not null,
  indice text not null,
  percentual numeric(8,4) not null,
  valor_anterior numeric(12,2) not null,
  valor_novo numeric(12,2) not null,
  created_at timestamptz not null default now()
);
create index if not exists reajustes_contrato on public.reajustes(contrato_id);
alter table public.reajustes enable row level security;
drop policy if exists "reajustes do dono" on public.reajustes;
create policy "reajustes do dono" on public.reajustes for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- dados de reajuste lidos dos contratos (TEAMWORK, LADYVIRA, GASSER/OUROLINK)
update public.contratos c set indice_reajuste = 'IGP-M', reajuste_minimo = null, reajuste_base = '2026-08-25',
       reajuste_obs = 'Anual em 25/08 pelo IGP-M/FGV (quadro resumo VI e cl. 2ª §3º); negativo não reduz'
  from public.inquilinos i where i.id = c.inquilino_id and c.ativo and i.nome ilike '%teamwork%';
update public.contratos c set indice_reajuste = 'IGP-M', reajuste_minimo = 2, reajuste_base = coalesce(c.reajuste_base, '2026-08-01'),
       reajuste_obs = 'Anual pelo IGP-M (cl. 4ª §3º), mínimo de 2%; início 01/08/2026'
  from public.inquilinos i where i.id = c.inquilino_id and c.ativo and (i.nome ilike '%ladyvira%' or i.nome ilike '%ladyv%' or i.nome ilike '%lady vira%');
update public.contratos c set indice_reajuste = 'IGP-M', reajuste_minimo = 2, reajuste_base = coalesce(c.reajuste_base, '2026-07-21'),
       reajuste_obs = 'Anual pelo IGP-M (quadro resumo VII e cl. 2ª §4º), mínimo de 2%; início 21/07/2026'
  from public.inquilinos i where i.id = c.inquilino_id and c.ativo and (i.nome ilike '%gasser%' or i.nome ilike '%ourolink%');

-- TEAMWORK: o reajuste já aplicado (2,96%, IGP-M ago/24 a jul/25) fica no histórico
insert into public.reajustes (owner_id, contrato_id, data, indice, percentual, valor_anterior, valor_novo)
select c.owner_id, c.id, '2025-08-25', 'IGP-M', round(c.reajuste_valor / c.valor * 100, 4), c.valor, c.valor + c.reajuste_valor
  from public.contratos c join public.inquilinos i on i.id = c.inquilino_id
 where c.ativo and i.nome ilike '%teamwork%' and c.reajuste_valor > 0
   and not exists (select 1 from public.reajustes r where r.contrato_id = c.id);

-- quem já teve reajuste aplicado (ex.: TEAMWORK): o último aniversário vira a data base
-- e o reajuste entra no histórico; o próximo conta a partir dele
update public.contratos c
   set reajuste_base = (c.inicio + (interval '1 year' * floor(extract(year from age(current_date, c.inicio)))))::date
 where c.reajuste_valor > 0 and c.reajuste_base is null and c.inicio <= current_date - interval '1 year';

insert into public.reajustes (owner_id, contrato_id, data, indice, percentual, valor_anterior, valor_novo)
select c.owner_id, c.id, c.reajuste_base, coalesce(c.indice_reajuste, 'IGP-M'),
       round(c.reajuste_valor / c.valor * 100, 4), c.valor, c.valor + c.reajuste_valor
  from public.contratos c
 where c.reajuste_valor > 0 and c.reajuste_base is not null
   and not exists (select 1 from public.reajustes r where r.contrato_id = c.id);
