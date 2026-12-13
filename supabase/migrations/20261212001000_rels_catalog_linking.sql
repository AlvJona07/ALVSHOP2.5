-- =====================================================================
-- ALV SHOP v2 · 0010 · Vinculación de productos aprobados de APIs
-- (Rels Store: Cajas, Pases y Fragmentos FF) con el Catálogo Multinivel
-- =====================================================================

alter table public.catalog_items
  add column if not exists external_provider text,
  add column if not exists external_product_id text,
  add column if not exists external_meta jsonb not null default '{}'::jsonb;

create index if not exists idx_catalog_external
  on public.catalog_items(external_provider, external_product_id)
  where external_product_id is not null;

create table if not exists public.external_approved_products (
  id                  uuid primary key default gen_random_uuid(),
  provider            text not null default 'rels_store',
  external_product_id text not null,
  name                text not null,
  section             text not null default 'regalos',
  provider_price      numeric(14,4) not null default 0,
  provider_currency   text not null default 'USD',
  meta                jsonb not null default '{}'::jsonb,
  is_approved         boolean not null default true,
  updated_at          timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  unique (provider, external_product_id)
);

alter table public.external_approved_products enable row level security;

create policy ext_approved_admin_read on public.external_approved_products
  for select to authenticated
  using (public.has_admin_permission('integrations') or public.has_admin_permission('catalog'));

create policy ext_approved_admin_write on public.external_approved_products
  for all to authenticated
  using (public.has_admin_permission('integrations'))
  with check (public.has_admin_permission('integrations'));

grant select, insert, update, delete on public.external_approved_products to authenticated, service_role;

-- Registrar la integración base de Rels Store (inactiva hasta que el Admin pegue la llave y la habilite)
insert into public.external_integrations (name, kind, base_url, http_method, is_active, last_status)
select
  'Rels Store (Cajas, Pases y Fragmentos FF)',
  'provider',
  'https://app.relsstore.pe/api/v1',
  'POST',
  false,
  'Pendiente de configurar API Key (rels_...)'
where not exists (
  select 1 from public.external_integrations where base_url = 'https://app.relsstore.pe/api/v1'
);
