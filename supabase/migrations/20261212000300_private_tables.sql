-- =====================================================================
-- ALV SHOP v2 · 0003 · Tablas sensibles en esquema PRIVATE
-- No expuestas por PostgREST. Acceso solo vía funciones controladas.
-- =====================================================================

-- ---------- Lotes / servicios de Stock Streaming ----------
create table private.stock_batches (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 80),
  service     text not null check (char_length(service) between 2 and 60),
  description text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Credenciales cifradas en la app (AES-256-GCM: "iv.authTag.ciphertext" base64url)
create table private.stock_streaming_items (
  id                uuid primary key default gen_random_uuid(),
  batch_id          uuid not null references private.stock_batches(id) on delete restrict,
  account_login     text not null check (char_length(account_login) <= 200),
  secret_cipher     text not null check (secret_cipher ~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'),
  profile_name      text check (profile_name is null or char_length(profile_name) <= 60),
  pin_cipher        text check (pin_cipher is null or pin_cipher ~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'),
  expires_on        date,
  status            public.stock_status not null default 'available',
  order_id          uuid references public.orders(id) on delete set null,
  assigned_user_id  uuid references public.profiles(id) on delete set null,
  assigned_at       timestamptz,
  notes             text,
  created_at        timestamptz not null default now()
);
create index idx_stock_available on private.stock_streaming_items(batch_id, created_at) where status = 'available';
create index idx_stock_order on private.stock_streaming_items(order_id);

alter table public.catalog_items
  add constraint fk_catalog_stock_batch foreign key (stock_batch_id)
  references private.stock_batches(id) on delete set null;

-- ---------- Transacciones Binance Pay verificadas (idempotencia) ----------
create table private.binance_verified_transactions (
  id                     uuid primary key default gen_random_uuid(),
  binance_transaction_id text not null check (binance_transaction_id ~ '^[A-Za-z0-9]{6,64}$'),
  user_id                uuid not null references public.profiles(id) on delete restrict,
  purpose                public.binance_purpose not null,
  order_id               uuid references public.orders(id) on delete set null,
  topup_id               uuid references public.wallet_topup_requests(id) on delete set null,
  amount                 numeric(18,8) not null check (amount > 0),
  currency               text not null,
  status                 text not null default 'REDEEMED' check (status in ('REDEEMED')),
  raw_payload            jsonb not null default '{}'::jsonb,
  created_at             timestamptz not null default now()
);
create unique index uq_binance_transaction_id on private.binance_verified_transactions(binance_transaction_id);

-- ---------- Bitácora de auditoría inmutable ----------
create table private.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid,
  action      text not null,
  target_type text,
  target_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index idx_audit_created on private.audit_logs(created_at desc);
create index idx_audit_target on private.audit_logs(target_type, target_id);

create or replace function private.audit_logs_immutable()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'audit_logs es inmutable: % no permitido', tg_op;
end;
$$;
create trigger trg_audit_no_update before update or delete on private.audit_logs
  for each row execute function private.audit_logs_immutable();
create trigger trg_audit_no_truncate before truncate on private.audit_logs
  for each statement execute function private.audit_logs_immutable();

-- ---------- Credenciales de proveedores externos (cifradas) ----------
create table private.api_provider_credentials (
  id             uuid primary key default gen_random_uuid(),
  integration_id uuid not null references public.external_integrations(id) on delete cascade,
  key_name       text not null check (key_name ~ '^[A-Za-z0-9_-]{1,60}$'),
  secret_cipher  text not null,
  created_at     timestamptz not null default now(),
  rotated_at     timestamptz,
  unique (integration_id, key_name)
);

-- ---------- Expiraciones de rangos temporales ----------
create table private.user_role_expirations (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  granted_rank  public.customer_rank not null,
  previous_rank public.customer_rank not null,
  coupon_id     uuid references public.coupons(id) on delete set null,
  expires_at    timestamptz not null,
  reverted_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index idx_role_exp_pending on private.user_role_expirations(expires_at) where reverted_at is null;

-- ---------- OTP de recuperación de contraseña ----------
create table private.password_reset_otps (
  id           uuid primary key default gen_random_uuid(),
  ticket_id    uuid not null references public.support_tickets(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  otp_hash     text not null, -- HMAC-SHA256 del código (nunca en claro)
  channel      text not null check (channel in ('email', 'whatsapp')),
  attempts     smallint not null default 0,
  max_attempts smallint not null default 3,
  expires_at   timestamptz not null default now() + interval '10 minutes',
  verified_at  timestamptz,
  consumed_at  timestamptz,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index idx_otp_ticket on private.password_reset_otps(ticket_id, created_at desc);

-- ---------- Costos del catálogo (analítica, no público) ----------
create table private.catalog_item_costs (
  item_id  uuid primary key references public.catalog_items(id) on delete cascade,
  cost_usd numeric(14,4) not null default 0 check (cost_usd >= 0)
);

-- ---------- Permisos del esquema privado ----------
revoke all on all tables in schema private from public, anon, authenticated;
grant select, insert, update on all tables in schema private to service_role;
revoke update, delete, truncate on private.audit_logs from service_role;
grant usage, select on all sequences in schema private to service_role;
