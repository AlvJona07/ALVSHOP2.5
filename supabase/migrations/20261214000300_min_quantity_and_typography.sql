-- =============================================================================
-- ALV SHOP v2.5 · Cantidad mínima/máxima por producto + Tipografías en Branding y Catálogo
-- =============================================================================

-- 1. Columnas de cantidad mínima/máxima y tipografía personalizada en catalog_items
alter table public.catalog_items
  add column if not exists min_quantity integer not null default 1 check (min_quantity >= 1),
  add column if not exists max_quantity integer not null default 1 check (max_quantity >= 1),
  add column if not exists font_family  text;

-- 2. Columnas de tipografías globales en branding_settings
alter table public.branding_settings
  add column if not exists font_headings text not null default 'Inter',
  add column if not exists font_body     text not null default 'Inter',
  add column if not exists font_buttons  text not null default 'Inter',
  add column if not exists font_catalog  text not null default 'Inter';

-- 3. Actualizar create_order para validar min_quantity y max_quantity configurados por producto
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
  v_min_qty    integer;
  v_max_qty    integer;
begin
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.is_guest then
    raise exception 'AUTH_REQUIRED';
  end if;

  select * into v_item from public.catalog_items where id = p_item_id;
  if not found or not v_item.is_active or v_item.has_children
     or not private.catalog_path_active(p_item_id) then
    raise exception 'ITEM_NOT_AVAILABLE';
  end if;

  v_min_qty := greatest(1, coalesce(v_item.min_quantity, 1));
  v_max_qty := greatest(v_min_qty, coalesce(v_item.max_quantity, 1));

  if p_quantity is null or p_quantity < v_min_qty or p_quantity > v_max_qty then
    raise exception 'INVALID_QUANTITY';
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
