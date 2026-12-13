-- =====================================================================
-- ALV SHOP v2 · 0002 · Tablas públicas (todas con RLS desde su creación)
-- Montos: NUMERIC(14,4) en USD (cero punto flotante)
-- Identificadores: UUID v4 no secuenciales
-- =====================================================================

-- ---------- Perfiles ----------
create table public.profiles (
  id                    uuid primary key references auth.users(id) on delete cascade,
  full_name             text not null check (char_length(full_name) between 2 and 120),
  email                 extensions.citext not null unique,
  whatsapp_country_code text not null default '' check (whatsapp_country_code ~ '^(\+[0-9]{1,4})?$'),
  whatsapp_number       text not null default '' check (whatsapp_number ~ '^[0-9]{0,15}$'),
  country               text check (country is null or char_length(country) <= 2),
  nickname              extensions.citext unique check (nickname is null or nickname ~ '^[A-Za-z0-9_.]{3,24}$'),
  age                   smallint check (age is null or age between 10 and 120),
  avatar_url            text check (avatar_url is null or avatar_url ~* '^https?://'),
  bio                   text check (bio is null or char_length(bio) <= 300),
  role                  public.user_role not null default 'user',
  rank                  public.customer_rank not null default 'cliente_g4',
  base_rank             public.customer_rank not null default 'cliente_g4',
  rank_expires_at       timestamptz,
  admin_permissions     jsonb not null default '[]'::jsonb check (jsonb_typeof(admin_permissions) = 'array'),
  is_guest              boolean not null default false,
  is_suspended          boolean not null default false,
  mfa_required          boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
alter table public.profiles enable row level security;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------- Billeteras ----------
create table public.wallets (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  balance    numeric(14,4) not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
alter table public.wallets enable row level security;

-- ---------- Monedas ----------
create table public.currencies (
  code        text primary key check (code ~ '^[A-Z]{3,5}$'),
  name        text not null,
  symbol      text not null default '$',
  rate_to_usd numeric(18,6) not null check (rate_to_usd > 0), -- unidades de esta moneda por 1 USD
  decimals    smallint not null default 2 check (decimals between 0 and 4),
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  updated_at  timestamptz not null default now()
);
alter table public.currencies enable row level security;
create trigger trg_currencies_updated before update on public.currencies
  for each row execute function public.touch_updated_at();

-- ---------- Métodos de pago ----------
create table public.payment_methods (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 2 and 80),
  kind            public.payment_kind not null default 'manual',
  currency_code   text not null references public.currencies(code) on update cascade,
  instructions    text check (instructions is null or char_length(instructions) <= 2000),
  account_details jsonb not null default '{}'::jsonb,
  binance_pay_id  text,
  binance_email   text,
  qr_image_url    text check (qr_image_url is null or qr_image_url ~* '^https?://'),
  logo_url        text check (logo_url is null or logo_url ~* '^https?://'),
  auto_verify     boolean not null default false,
  allow_topup     boolean not null default true,
  allow_checkout  boolean not null default true,
  is_active       boolean not null default true,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
alter table public.payment_methods enable row level security;
create trigger trg_payment_methods_updated before update on public.payment_methods
  for each row execute function public.touch_updated_at();

-- ---------- Branding (singleton) ----------
create table public.branding_settings (
  id                 smallint primary key default 1 check (id = 1),
  store_name         text not null default 'ALV SHOP',
  logo_url           text,
  favicon_url        text,
  hero_media_type    text not null default 'image' check (hero_media_type in ('image', 'video')),
  hero_media_url     text,
  hero_title         text not null default 'Recargas y servicios digitales al instante',
  hero_subtitle      text not null default 'Diamantes, streaming y gift cards con acreditación automática.',
  hero_cta_text      text not null default 'Ir a la tienda',
  hero_cta_url       text not null default '/tienda',
  primary_color      text not null default '#0066FF' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color       text not null default '#38BDF8' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  button_radius      text not null default 'xl' check (button_radius in ('none', 'md', 'xl', 'full')),
  button_style       text not null default 'solid' check (button_style in ('solid', 'gradient', 'outline')),
  christmas_mode     boolean not null default true,
  snow_enabled       boolean not null default true,
  whatsapp_number    text not null default '',
  whatsapp_message   text not null default 'Hola ALV SHOP, necesito ayuda.',
  footer_description text not null default 'Tu tienda de confianza para recargas, streaming y productos digitales.',
  maintenance_mode   boolean not null default false,
  updated_at         timestamptz not null default now()
);
alter table public.branding_settings enable row level security;
create trigger trg_branding_updated before update on public.branding_settings
  for each row execute function public.touch_updated_at();

-- ---------- Redes sociales oficiales ----------
create table public.social_links (
  id         uuid primary key default gen_random_uuid(),
  label      text not null check (char_length(label) between 2 and 40),
  icon_url   text check (icon_url is null or icon_url ~* '^https?://'),
  url        text not null check (url ~* '^https?://'),
  sort_order integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.social_links enable row level security;

-- ---------- Catálogo multinivel ----------
-- Un único árbol con nivel explícito: category > subcategory > product > subproduct.
-- has_children = contenedor; si es false el ítem es vendible.
create table public.catalog_items (
  id             uuid primary key default gen_random_uuid(),
  parent_id      uuid references public.catalog_items(id) on delete restrict,
  level          public.catalog_level not null,
  name           text not null check (char_length(name) between 1 and 120),
  slug           text not null check (slug ~ '^[a-z0-9-]{1,140}$'),
  description    text check (description is null or char_length(description) <= 2000),
  image_url      text check (image_url is null or image_url ~* '^https?://'),
  has_children   boolean not null default false,
  stock_batch_id uuid, -- FK a private.stock_batches (se agrega en 0003)
  delivery_note  text check (delivery_note is null or char_length(delivery_note) <= 1000),
  is_active      boolean not null default true,
  is_featured    boolean not null default false,
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (parent_id, slug),
  check ((level = 'category' and parent_id is null) or (level <> 'category' and parent_id is not null)),
  check (not (has_children and stock_batch_id is not null)),
  check (not (level = 'subproduct' and has_children))
);
alter table public.catalog_items enable row level security;
create index idx_catalog_parent on public.catalog_items(parent_id, sort_order);
create unique index uq_catalog_root_slug on public.catalog_items(slug) where parent_id is null;
create trigger trg_catalog_updated before update on public.catalog_items
  for each row execute function public.touch_updated_at();

create or replace function public.catalog_check_parent_level()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_parent_level public.catalog_level;
  v_parent_container boolean;
begin
  if new.parent_id is null then
    return new;
  end if;
  select level, has_children into v_parent_level, v_parent_container
    from public.catalog_items where id = new.parent_id;
  if not v_parent_container then
    raise exception 'El elemento padre no está marcado como contenedor de subnivel';
  end if;
  if (v_parent_level = 'category'    and new.level <> 'subcategory')
  or (v_parent_level = 'subcategory' and new.level <> 'product')
  or (v_parent_level = 'product'     and new.level <> 'subproduct')
  or (v_parent_level = 'subproduct') then
    raise exception 'Nivel de catálogo inválido para el padre seleccionado';
  end if;
  return new;
end;
$$;
create trigger trg_catalog_parent_level before insert or update of parent_id, level on public.catalog_items
  for each row execute function public.catalog_check_parent_level();

-- Precios diferenciados por los 10 grados (USD)
create table public.catalog_prices (
  item_id   uuid not null references public.catalog_items(id) on delete cascade,
  rank      public.customer_rank not null,
  price_usd numeric(14,4) not null check (price_usd >= 0),
  primary key (item_id, rank)
);
alter table public.catalog_prices enable row level security;

-- Constructor de campos personalizados
create table public.catalog_custom_fields (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.catalog_items(id) on delete cascade,
  label       text not null check (char_length(label) between 1 and 60),
  field_key   text not null check (field_key ~ '^[a-z0-9_]{1,40}$'),
  field_type  public.field_type not null default 'text',
  validation  public.field_validation not null default 'any',
  is_required boolean not null default true,
  max_length  smallint not null default 100 check (max_length between 1 and 100),
  placeholder text check (placeholder is null or char_length(placeholder) <= 80),
  use_player_validator boolean not null default false,
  sort_order  integer not null default 0,
  unique (item_id, field_key)
);
alter table public.catalog_custom_fields enable row level security;

-- ---------- Cupones / Códigos de rango ----------
create table public.coupons (
  id                 uuid primary key default gen_random_uuid(),
  code               extensions.citext not null unique check (code ~ '^[A-Za-z0-9_-]{4,32}$'),
  description        text,
  discount_percent   numeric(5,2) check (discount_percent is null or (discount_percent > 0 and discount_percent <= 100)),
  grants_rank        public.customer_rank,
  rank_duration_type public.rank_duration,
  rank_duration_days integer check (rank_duration_days is null or rank_duration_days between 1 and 3650),
  rank_until         timestamptz,
  valid_until        timestamptz,
  max_uses_global    integer check (max_uses_global is null or max_uses_global > 0),
  max_uses_per_user  integer not null default 1 check (max_uses_per_user > 0),
  uses_count         integer not null default 0 check (uses_count >= 0),
  is_active          boolean not null default true,
  created_by         uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  check (discount_percent is not null or grants_rank is not null),
  check (grants_rank is null or rank_duration_type is not null),
  check (rank_duration_type is distinct from 'limited' or rank_duration_days is not null or rank_until is not null)
);
alter table public.coupons enable row level security;

create table public.coupon_redemptions (
  id         uuid primary key default gen_random_uuid(),
  coupon_id  uuid not null references public.coupons(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  order_id   uuid,
  kind       text not null check (kind in ('discount', 'rank')),
  created_at timestamptz not null default now()
);
alter table public.coupon_redemptions enable row level security;
create index idx_coupon_redemptions_user on public.coupon_redemptions(coupon_id, user_id);

-- ---------- Pedidos ----------
create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles(id) on delete restrict,
  item_id            uuid references public.catalog_items(id) on delete set null,
  item_snapshot      jsonb not null,
  quantity           integer not null default 1 check (quantity between 1 and 100),
  currency_code      text not null references public.currencies(code),
  exchange_rate      numeric(18,6) not null check (exchange_rate > 0),
  unit_price_usd     numeric(14,4) not null check (unit_price_usd >= 0),
  subtotal_amount    numeric(14,4) not null check (subtotal_amount >= 0),
  discount_amount    numeric(14,4) not null default 0 check (discount_amount >= 0),
  applied_coupon_id  uuid references public.coupons(id) on delete set null,
  applied_rank       public.customer_rank not null,
  net_paid_amount    numeric(14,4) not null check (net_paid_amount >= 0),
  net_paid_local     numeric(18,4) not null check (net_paid_local >= 0),
  refunded_amount    numeric(14,4) not null default 0 check (refunded_amount >= 0),
  payment_method_id  uuid references public.payment_methods(id) on delete set null,
  payment_kind       public.payment_kind not null,
  payment_reference  text check (payment_reference is null or char_length(payment_reference) <= 120),
  receipt_path       text,
  custom_field_values jsonb not null default '{}'::jsonb,
  status             public.order_status not null default 'new',
  rejection_reason   text check (rejection_reason is null or char_length(rejection_reason) <= 500),
  delivery_message   text check (delivery_message is null or char_length(delivery_message) <= 2000),
  admin_notes        text,
  processed_by       uuid references public.profiles(id) on delete set null,
  paid_at            timestamptz,
  completed_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (net_paid_amount = subtotal_amount - discount_amount),
  check (refunded_amount <= net_paid_amount)
);
alter table public.orders enable row level security;
create index idx_orders_user on public.orders(user_id, created_at desc);
create index idx_orders_status on public.orders(status, created_at desc);
create trigger trg_orders_updated before update on public.orders
  for each row execute function public.touch_updated_at();

-- Montos inmutables una vez creada la orden (trazabilidad para reembolsos)
create or replace function public.orders_protect_amounts()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.subtotal_amount   is distinct from old.subtotal_amount
  or new.discount_amount   is distinct from old.discount_amount
  or new.applied_coupon_id is distinct from old.applied_coupon_id
  or new.applied_rank      is distinct from old.applied_rank
  or new.net_paid_amount   is distinct from old.net_paid_amount
  or new.user_id           is distinct from old.user_id then
    raise exception 'Los montos de la orden son inmutables';
  end if;
  return new;
end;
$$;
create trigger trg_orders_protect before update on public.orders
  for each row execute function public.orders_protect_amounts();

alter table public.coupon_redemptions
  add constraint fk_coupon_redemptions_order foreign key (order_id) references public.orders(id) on delete set null;

-- ---------- Solicitudes de recarga de billetera ----------
create table public.wallet_topup_requests (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete restrict,
  source            public.topup_source not null default 'manual',
  payment_method_id uuid references public.payment_methods(id) on delete set null,
  currency_code     text not null references public.currencies(code),
  amount_local      numeric(18,4) not null check (amount_local > 0),
  exchange_rate     numeric(18,6) not null check (exchange_rate > 0),
  amount_usd        numeric(14,4) not null check (amount_usd >= 1.00),
  reference         text check (reference is null or char_length(reference) <= 120),
  receipt_path      text,
  status            public.topup_status not null default 'pending',
  rejection_reason  text check (rejection_reason is null or char_length(rejection_reason) <= 500),
  reviewed_by       uuid references public.profiles(id) on delete set null,
  reviewed_at       timestamptz,
  created_at        timestamptz not null default now()
);
alter table public.wallet_topup_requests enable row level security;
create index idx_topups_status on public.wallet_topup_requests(status, created_at desc);
create index idx_topups_user on public.wallet_topup_requests(user_id, created_at desc);

-- ---------- Movimientos de billetera ----------
create table public.wallet_transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete restrict,
  type          public.wallet_tx_type not null,
  amount        numeric(14,4) not null check (amount <> 0),
  balance_after numeric(14,4) check (balance_after is null or balance_after >= 0),
  status        public.wallet_tx_status not null default 'credited',
  reference     text,
  order_id      uuid references public.orders(id) on delete set null,
  topup_id      uuid references public.wallet_topup_requests(id) on delete set null,
  description   text,
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
alter table public.wallet_transactions enable row level security;
create index idx_wallet_tx_user on public.wallet_transactions(user_id, created_at desc);

-- ---------- Comunidad ----------
create table public.stories (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid not null references public.profiles(id) on delete cascade,
  media_url  text not null check (media_url ~* '^https?://'),
  caption    text check (caption is null or char_length(caption) <= 200),
  expires_at timestamptz not null default now() + interval '24 hours',
  created_at timestamptz not null default now()
);
alter table public.stories enable row level security;
create index idx_stories_author on public.stories(author_id, created_at desc);

create table public.feed_posts (
  id               uuid primary key default gen_random_uuid(),
  author_id        uuid not null references public.profiles(id) on delete cascade,
  kind             public.post_kind not null default 'user_post',
  image_url        text check (image_url is null or image_url ~* '^https?://'),
  caption          text not null default '' check (public.word_count(caption) <= 250 and char_length(caption) <= 3000),
  order_id         uuid references public.orders(id) on delete set null,
  status           public.post_status not null default 'pending',
  rejection_reason text,
  likes_count      integer not null default 0 check (likes_count >= 0),
  comments_count   integer not null default 0 check (comments_count >= 0),
  approved_by      uuid references public.profiles(id) on delete set null,
  approved_at      timestamptz,
  created_at       timestamptz not null default now()
);
alter table public.feed_posts enable row level security;
create index idx_feed_status on public.feed_posts(status, created_at desc);
create index idx_feed_author on public.feed_posts(author_id, created_at desc);

create table public.feed_likes (
  post_id    uuid not null references public.feed_posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.feed_likes enable row level security;

create table public.feed_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.feed_posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
alter table public.feed_comments enable row level security;
create index idx_feed_comments_post on public.feed_comments(post_id, created_at);

-- ---------- Soporte ----------
create table public.support_tickets (
  id              uuid primary key default gen_random_uuid(),
  ticket_number   bigint generated always as identity unique, -- solo visual, nunca en canales
  user_id         uuid not null references public.profiles(id) on delete cascade,
  is_guest        boolean not null default false,
  guest_email     extensions.citext,
  guest_whatsapp  text,
  reason          text not null check (char_length(reason) between 2 and 80),
  status          public.ticket_status not null default 'open',
  assigned_to     uuid references public.profiles(id) on delete set null,
  target_user_id  uuid references public.profiles(id) on delete set null, -- cuenta a recuperar (solo admins la ven)
  otp_verified_at timestamptz,
  last_message_at timestamptz not null default now(),
  unread_admin    integer not null default 0,
  unread_user     integer not null default 0,
  created_at      timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
create index idx_tickets_user on public.support_tickets(user_id, last_message_at desc);
create index idx_tickets_status on public.support_tickets(status, last_message_at desc);

create table public.support_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets(id) on delete cascade,
  sender_id   uuid references public.profiles(id) on delete set null,
  sender_kind public.sender_kind not null,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at  timestamptz not null default now()
);
alter table public.support_messages enable row level security;
create index idx_support_messages_ticket on public.support_messages(ticket_id, created_at);

-- ---------- Notificaciones ----------
create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  endpoint     text not null unique check (endpoint ~* '^https://'),
  p256dh       text not null,
  auth         text not null,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.push_subscriptions enable row level security;
create index idx_push_user on public.push_subscriptions(user_id);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text not null,
  url        text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;
create index idx_notifications_user on public.notifications(user_id, created_at desc);

-- ---------- Likes Free Fire ----------
create table public.likes_packages (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  likes_amount integer not null check (likes_amount > 0),
  price_usd    numeric(14,4) not null check (price_usd >= 0),
  is_active    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
alter table public.likes_packages enable row level security;

-- ---------- Integraciones (metadatos SIN secretos) ----------
create table public.external_integrations (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  kind             public.integration_kind not null,
  base_url         text check (base_url is null or base_url ~* '^https?://'),
  http_method      text not null default 'POST' check (http_method in ('GET', 'POST', 'PUT', 'PATCH')),
  headers_template jsonb not null default '{}'::jsonb,
  body_template    jsonb not null default '{}'::jsonb,
  response_mapping jsonb not null default '{}'::jsonb,
  is_active        boolean not null default false,
  last_status      text,
  last_checked_at  timestamptz,
  created_at       timestamptz not null default now()
);
alter table public.external_integrations enable row level security;

-- ---------- Pool de links de pago ----------
create table public.payment_links_pool (
  id                uuid primary key default gen_random_uuid(),
  url               text not null check (url ~* '^https://'),
  amount            numeric(14,4) not null check (amount > 0),
  currency_code     text not null references public.currencies(code),
  status            public.link_status not null default 'available',
  assigned_order_id uuid references public.orders(id) on delete set null,
  used_at           timestamptz,
  created_at        timestamptz not null default now()
);
alter table public.payment_links_pool enable row level security;
