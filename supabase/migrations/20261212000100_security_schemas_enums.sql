-- =====================================================================
-- ALV SHOP v2 · 0001 · Hardening base, esquemas, extensiones y tipos
-- =====================================================================

-- ---------- Extensiones necesarias ----------
create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- Defensa OOB: eliminar extensiones de red/FS si existieran ----------
drop extension if exists dblink cascade;
drop extension if exists postgres_fdw cascade;
drop extension if exists file_fdw cascade;

-- ---------- Esquema privado (NO expuesto por PostgREST) ----------
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;
grant usage on schema private to service_role;

-- ---------- Mínimo privilegio sobre PUBLIC ----------
revoke create on schema public from public;

-- Nada nuevo se otorga por defecto a anon/authenticated: todo explícito.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema private revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema private revoke execute on functions from public, anon, authenticated;

-- ---------- statement_timeout bajo (defensa SQLi time-based / pg_sleep) ----------
do $$
begin
  execute 'alter role anon set statement_timeout = ''3s''';
  execute 'alter role authenticated set statement_timeout = ''8s''';
exception when others then
  raise notice 'No se pudo ajustar statement_timeout: %', sqlerrm;
end $$;

-- ---------- Desactivar introspección OpenAPI pública ----------
do $$
begin
  execute 'alter role authenticator set pgrst.openapi_mode = ''disabled''';
  perform pg_notify('pgrst', 'reload config');
exception when others then
  raise notice 'OpenAPI mode no ajustable vía SQL (configurar en Dashboard): %', sqlerrm;
end $$;

-- ---------- Tipos ENUM ----------
create type public.user_role as enum ('admin_principal', 'admin_secundario', 'user');

create type public.customer_rank as enum (
  'cliente_g4', 'cliente_g3', 'cliente_g2', 'cliente_g1', 'cliente_especial',
  'revendedor_g4', 'revendedor_g3', 'revendedor_g2', 'revendedor_g1', 'revendedor_especial'
);

create type public.order_status       as enum ('new', 'processing', 'completed', 'rejected');
create type public.topup_status       as enum ('pending', 'credited', 'rejected');
create type public.topup_source       as enum ('manual', 'binance_pay');
create type public.wallet_tx_type     as enum ('topup_binance', 'topup_manual', 'purchase', 'refund', 'admin_adjust');
create type public.wallet_tx_status   as enum ('credited', 'pending', 'rejected');
create type public.payment_kind       as enum ('wallet', 'binance_pay', 'manual');
create type public.post_status        as enum ('pending', 'approved', 'rejected');
create type public.post_kind          as enum ('user_post', 'order_success', 'admin_post');
create type public.stock_status       as enum ('available', 'assigned', 'warranty', 'expired');
create type public.ticket_status      as enum ('open', 'pending_otp', 'closed');
create type public.sender_kind        as enum ('user', 'guest', 'admin', 'system');
create type public.catalog_level      as enum ('category', 'subcategory', 'product', 'subproduct');
create type public.field_type         as enum ('email', 'password', 'player_id', 'text', 'custom');
create type public.field_validation   as enum ('numbers', 'letters', 'alphanumeric', 'email', 'any');
create type public.rank_duration      as enum ('permanent', 'limited');
create type public.integration_kind   as enum ('player_validator', 'provider', 'binance_pay', 'webhook');
create type public.link_status        as enum ('available', 'used', 'disabled');
create type public.binance_purpose    as enum ('order', 'topup');

-- ---------- Utilidades inmutables ----------
create or replace function public.word_count(p_text text)
returns integer
language sql
immutable
set search_path = pg_catalog
as $$
  select case
    when p_text is null or btrim(p_text) = '' then 0
    else coalesce(array_length(regexp_split_to_array(btrim(p_text), '\s+'), 1), 0)
  end;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
