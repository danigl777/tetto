-- tetto. · migração 020: aba Reajustes (data base, índice combinado, histórico).
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez.

-- data do último reajuste (ou do início); o próximo é 12 meses depois
alter table public.contratos add column if not exists reajuste_base date;
-- o que o contrato diz sobre o reajuste (cláusula, observação)
alter table public.contratos add column if not exists reajuste_obs text;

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
