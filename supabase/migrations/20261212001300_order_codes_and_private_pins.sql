-- =====================================================================
-- 13. Códigos correlativos ALVSHOP_000001 y bóveda privada de PINs internos
--     (Los PINs de proveedores como RecargasAmérica quedan 100% ocultos al cliente)
-- =====================================================================

-- 1. Secuencia correlativa para códigos de pedido ALVSHOP_000001
create sequence if not exists public.order_code_seq start with 1 increment by 1 minvalue 1;

alter table public.orders
  add column if not exists order_code text;

-- Backfill de pedidos existentes (si los hubiera) en orden cronológico
do $$
declare
  r record;
  v_seq bigint := 0;
begin
  for r in select id from public.orders where order_code is null order by created_at asc, id asc loop
    v_seq := nextval('public.order_code_seq');
    update public.orders
       set order_code = 'ALVSHOP_' || lpad(v_seq::text, 6, '0')
     where id = r.id;
  end loop;
end $$;

alter table public.orders
  alter column order_code set default ('ALVSHOP_' || lpad(nextval('public.order_code_seq')::text, 6, '0')),
  alter column order_code set not null;

create unique index if not exists idx_orders_order_code on public.orders(order_code);

-- 2. Actualizar create_order para devolver también order_code (ALVSHOP_000001)
create or replace function public.create_order(
  p_item_id           uuid,
  p_quantity          integer,
  p_currency          text,
  p_payment_kind      public.payment_kind,
  p_payment_method_id uuid default null,
  p_coupon_code       text default null,
  p_custom_fields     jsonb default '{}'::jsonb,
  p_payment_reference text default null,
  p_receipt_path      text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid        uuid := private.require_user();
  v_profile    public.profiles%rowtype;
  v_item       public.catalog_items%rowtype;
  v_rank       public.customer_rank;
  v_price      numeric(14,4);
  v_rate       numeric(18,6);
  v_decimals   smallint;
  v_subtotal   numeric(14,4);
  v_discount   numeric(14,4) := 0;
  v_net        numeric(14,4);
  v_net_local  numeric(18,4);
  v_coupon     public.coupons%rowtype;
  v_method     public.payment_methods%rowtype;
  v_fields     jsonb;
  v_status     public.order_status := 'new';
  v_order_id   uuid;
  v_order_code text;
  v_stock      integer;
begin
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.is_guest then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then
    raise exception 'INVALID_QUANTITY';
  end if;

  select * into v_item from public.catalog_items where id = p_item_id;
  if not found or not v_item.is_active or v_item.has_children
     or not private.catalog_path_active(p_item_id) then
    raise exception 'ITEM_NOT_AVAILABLE';
  end if;

  v_rank  := public.effective_rank(v_profile.rank, v_profile.base_rank, v_profile.rank_expires_at);
  v_price := private.item_price_for_rank(p_item_id, v_rank);
  if v_price is null then
    raise exception 'ITEM_WITHOUT_PRICE';
  end if;

  v_fields := private.validate_custom_fields(p_item_id, p_custom_fields);

  if v_item.stock_batch_id is not null then
    select count(*) into v_stock from private.stock_streaming_items
     where batch_id = v_item.stock_batch_id and status = 'available';
    if v_stock < p_quantity then
      raise exception 'OUT_OF_STOCK';
    end if;
  end if;

  select rate_to_usd, decimals into v_rate, v_decimals
    from public.currencies where code = p_currency and is_active;
  if not found then
    raise exception 'INVALID_CURRENCY';
  end if;

  v_subtotal := round(v_price * p_quantity, 4);

  if p_coupon_code is not null and btrim(p_coupon_code) <> '' then
    select * into v_coupon from public.coupons
     where code = btrim(p_coupon_code)::extensions.citext for update;
    if not found or not v_coupon.is_active or v_coupon.discount_percent is null
       or (v_coupon.valid_until is not null and v_coupon.valid_until <= now())
       or (v_coupon.max_uses_global is not null and v_coupon.uses_count >= v_coupon.max_uses_global)
       or (select count(*) from public.coupon_redemptions r
            where r.coupon_id = v_coupon.id and r.user_id = v_uid and r.kind = 'discount')
          >= v_coupon.max_uses_per_user then
      raise exception 'COUPON_INVALID';
    end if;
    v_discount := trunc(v_subtotal * v_coupon.discount_percent / 100, 2);
  end if;

  v_net := v_subtotal - v_discount;
  v_net_local := ceil(v_net * v_rate * power(10, v_decimals)) / power(10, v_decimals);

  if p_payment_kind = 'wallet' then
    v_status := 'processing';
  elsif p_payment_kind = 'binance_pay' then
    select * into v_method from public.payment_methods
     where id = p_payment_method_id and is_active and kind = 'binance_pay' and allow_checkout;
    if not found then
      raise exception 'INVALID_PAYMENT_METHOD';
    end if;
  else
    select * into v_method from public.payment_methods
     where id = p_payment_method_id and is_active and kind = 'manual' and allow_checkout;
    if not found or v_method.currency_code <> p_currency then
      raise exception 'INVALID_PAYMENT_METHOD';
    end if;
    if coalesce(btrim(p_payment_reference), '') = '' and p_receipt_path is null then
      raise exception 'PAYMENT_PROOF_REQUIRED';
    end if;
  end if;

  insert into public.orders(user_id, item_id, item_snapshot, quantity, currency_code, exchange_rate,
                            unit_price_usd, subtotal_amount, discount_amount, applied_coupon_id,
                            applied_rank, net_paid_amount, net_paid_local, payment_method_id,
                            payment_kind, payment_reference, receipt_path, custom_field_values,
                            status, paid_at)
  values (v_uid, p_item_id,
          jsonb_build_object('name', v_item.name, 'path', private.catalog_path_names(p_item_id),
                             'image_url', v_item.image_url, 'stock_linked', v_item.stock_batch_id is not null,
                             'external_provider', v_item.external_provider,
                             'external_product_id', v_item.external_product_id),
          p_quantity, p_currency, v_rate, v_price, v_subtotal, v_discount, v_coupon.id, v_rank,
          v_net, v_net_local, case when p_payment_kind = 'wallet' then null else p_payment_method_id end,
          p_payment_kind, left(btrim(p_payment_reference), 120), p_receipt_path, v_fields,
          v_status, case when v_status = 'processing' then now() end)
  returning id, order_code into v_order_id, v_order_code;

  if v_coupon.id is not null then
    insert into public.coupon_redemptions(coupon_id, user_id, order_id, kind)
    values (v_coupon.id, v_uid, v_order_id, 'discount');
    update public.coupons set uses_count = uses_count + 1 where id = v_coupon.id;
  end if;

  if p_payment_kind = 'wallet' then
    if v_net > 0 then
      perform private.wallet_apply(v_uid, -v_net, 'purchase',
        'Compra ' || v_order_code || ': ' || v_item.name, v_order_id, null, v_order_code, v_uid);
    end if;
    perform private.notify_admins('orders', 'order_paid', 'Pedido ' || v_order_code || ' pagado',
      v_item.name || ' · ' || v_net::text || ' USD', '/admin/pedidos');
    perform private.notify_user(v_uid, 'payment_confirmed', 'Pago confirmado · ' || v_order_code,
      'Tu pedido de ' || v_item.name || ' está en proceso.', '/perfil?tab=pedidos');
    perform private.dispatch_stock(v_order_id);
  else
    perform private.notify_admins('orders', 'order_new', 'Pedido nuevo ' || v_order_code,
      v_item.name || ' · pendiente de verificación de pago', '/admin/pedidos');
  end if;

  select status into v_status from public.orders where id = v_order_id;
  return jsonb_build_object('order_id', v_order_id, 'order_code', v_order_code,
                            'status', v_status, 'net_paid_amount', v_net,
                            'net_paid_local', v_net_local, 'currency', p_currency);
end;
$$;

-- 3. Bóveda privada de PINs internos para canje por Bot / Admin (invisible al cliente)
create table if not exists private.order_internal_pins (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references public.orders(id) on delete cascade,
  order_code          text not null,
  provider            text not null default 'recargas_america',
  external_product_id text,
  player_id           text,
  pin_cipher          text not null,
  provider_order_ref  text,
  redemption_status   text not null default 'pending_redeem'
    check (redemption_status in ('pending_redeem', 'redeeming', 'redeemed', 'failed')),
  redeemed_note       text,
  redeemed_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_order_internal_pins_order on private.order_internal_pins(order_id);
create index if not exists idx_order_internal_pins_status on private.order_internal_pins(redemption_status, created_at);

-- RPCs de servicio (solo service_role / backend) para la bóveda de PINs internos
create or replace function public.svc_insert_internal_pin(
  p_order_id            uuid,
  p_order_code          text,
  p_provider            text,
  p_external_product_id text,
  p_player_id           text,
  p_pin_cipher          text,
  p_provider_order_ref  text default null)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_id uuid;
begin
  insert into private.order_internal_pins(
    order_id, order_code, provider, external_product_id, player_id, pin_cipher, provider_order_ref
  ) values (
    p_order_id, p_order_code, coalesce(p_provider, 'recargas_america'),
    p_external_product_id, p_player_id, p_pin_cipher, p_provider_order_ref
  ) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.svc_list_internal_pins(p_status text default null)
returns table (
  id uuid,
  order_id uuid,
  order_code text,
  provider text,
  external_product_id text,
  player_id text,
  pin_cipher text,
  provider_order_ref text,
  redemption_status text,
  redeemed_note text,
  redeemed_at timestamptz,
  created_at timestamptz
)
language sql
security definer
set search_path = public, private, pg_temp
as $$
  select id, order_id, order_code, provider, external_product_id, player_id,
         pin_cipher, provider_order_ref, redemption_status, redeemed_note, redeemed_at, created_at
    from private.order_internal_pins
   where p_status is null or redemption_status = p_status
   order by created_at desc
   limit 200;
$$;

revoke all on function public.svc_insert_internal_pin(uuid, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.svc_insert_internal_pin(uuid, text, text, text, text, text, text) to service_role;

revoke all on function public.svc_list_internal_pins(text) from public, anon, authenticated;
grant execute on function public.svc_list_internal_pins(text) to service_role;
