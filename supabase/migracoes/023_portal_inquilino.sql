-- Página do inquilino (link exclusivo): número da versão do link.
-- Ao "trocar o link", a versão sobe e o link antigo para de funcionar.
alter table public.inquilinos add column if not exists portal_versao integer not null default 1;
