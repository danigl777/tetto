-- tetto. · migração 004: libera o acesso do app às tabelas.
-- Projetos novos do Supabase não liberam automaticamente tabelas criadas pelo SQL Editor.
-- As regras de RLS continuam valendo: cada proprietária só vê os próprios dados.
-- Rode em Supabase > SQL Editor > New query > Run. Pode rodar mais de uma vez sem problema.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- a tabela de tentativas de login é só do servidor
revoke all on public.login_tentativas from authenticated, anon;

-- tabelas criadas no futuro já nascem liberadas
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
