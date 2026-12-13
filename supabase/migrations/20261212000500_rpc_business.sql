-- =====================================================================
-- ALV SHOP v2 · 0005 · Funciones RPC atómicas de negocio
-- Todas: SECURITY DEFINER + search_path fijo + autorización interna
-- + revalidación de reglas de negocio + bloqueos de fila.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Utilidades internas
-- ---------------------------------------------------------------------
create or replace function private.log_audit_as(
  p_actor uuid, p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = public, private, pg_temp
as $$
  insert into private.audit_logs(actor_id, action, target_type, target_id, details)
  values (p_actor, p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;

create or replace function private.notify_user(
  p_user uuid, p_kind text, p_title text, p_body text, p_url text default null)
returns void
language sql
security definer
set search_path = public, private, pg_temp
as $$
  insert into public.notifications(user_id, kind, title, body, url)
  values (p_user, p_kind, left(p_title, 120), left(p_body, 500), p_url);
$$;

create or replace function private.notify_admins(
  p_permission text, p_kind text, p_title text, p_body text, p_url text default null)
returns void
language sql
security definer
set search_path = public, private, pg_temp
as $$
  insert into public.notifications(user_id, kind, title, body, url)
  select p.id, p_kind, left(p_title, 120), left(p_body, 500), p_url
    from public.profiles p
   where not p.is_suspended
     and (p.role = 'admin_principal'
          or (p.role = 'admin_secundario' and p.admin_permissions ? p_permission));
$$;

create or replace function private.require_user()
returns uuid
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and is_suspended) then
    raise exception 'ACCOUNT_SUSPENDED' using errcode = '28000';
  end if;
  return v_uid;
end;
$$;

create or replace function private.require_permission(p_permission text)
returns uuid
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid uuid := private.require_user();
begin
  if not public.has_admin_permission(p_permission) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Precio efectivo (grado vigente con respaldo al precio base cliente_g4)
create or replace function private.item_price_for_rank(p_item uuid, p_rank public.customer_rank)
returns numeric
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select price_usd from public.catalog_prices where item_id = p_item and rank = p_rank),
    (select price_usd from public.catalog_prices where item_id = p_item and rank = 'cliente_g4'));
$$;

-- Precio + stock disponible para la UI (sin exponer otros grados)
create or replace function public.catalog_item_meta(p_item_ids uuid[])
returns table (item_id uuid, price_usd numeric, stock_available integer)
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select c.id,
         private.item_price_for_rank(c.id, public.current_rank()),
         case when c.stock_batch_id is null then null
              else (select count(*)::integer from private.stock_streaming_items s
                     where s.batch_id = c.stock_batch_id and s.status = 'available') end
    from public.catalog_items c
   where c.id = any(p_item_ids)
     and c.is_active
   limit 500;
$$;

-- Ruta de ancestros activos
create or replace function private.catalog_path_active(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with recursive tree as (
    select id, parent_id, is_active from public.catalog_items where id = p_item
    union all
    select c.id, c.parent_id, c.is_active from public.catalog_items c join tree t on c.id = t.parent_id
  )
  select bool_and(is_active) from tree;
$$;

create or replace function private.catalog_path_names(p_item uuid)
returns text[]
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with recursive tree as (
    select id, parent_id, name, 0 as depth from public.catalog_items where id = p_item
    union all
    select c.id, c.parent_id, c.name, t.depth + 1 from public.catalog_items c join tree t on c.id = t.parent_id
  )
  select array_agg(name order by depth desc) from tree;
$$;

-- Validación de campos personalizados del comprador
create or replace function private.validate_custom_fields(p_item uuid, p_values jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  f        record;
  v_value  text;
  v_result jsonb := '{}'::jsonb;
begin
  if p_values is null or jsonb_typeof(p_values) <> 'object' then
    p_values := '{}'::jsonb;
  end if;
  for f in select * from public.catalog_custom_fields where item_id = p_item order by sort_order loop
    v_value := btrim(coalesce(p_values->>f.field_key, ''));
    if v_value = '' then
      if f.is_required then
        raise exception 'FIELD_REQUIRED:%', f.label;
      end if;
      continue;
    end if;
    if v_value ~ '[[:cntrl:]]' then
      raise exception 'FIELD_INVALID:%', f.label;
    end if;
    if char_length(v_value) > f.max_length then
      raise exception 'FIELD_TOO_LONG:%', f.label;
    end if;
    if (f.validation = 'numbers'      and v_value !~ '^[0-9]+$')
    or (f.validation = 'letters'      and v_value !~ '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]+$')
    or (f.validation = 'alphanumeric' and v_value !~ '^[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ ]+$')
    or (f.validation = 'email'        and v_value !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
      raise exception 'FIELD_INVALID:%', f.label;
    end if;
    v_result := v_result || jsonb_build_object(f.field_key, v_value);
  end loop;
  return v_result;
end;
$$;

-- Movimiento de billetera atómico (bloqueo de fila)
create or replace function private.wallet_apply(
  p_user uuid, p_amount numeric, p_type public.wallet_tx_type, p_description text,
  p_order uuid default null, p_topup uuid default null, p_reference text default null,
  p_actor uuid default null)
returns numeric
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_balance numeric(14,4);
begin
  if p_amount is null or p_amount = 0 then
    raise exception 'INVALID_AMOUNT';
  end if;
  select balance into v_balance from public.wallets where user_id = p_user for update;
  if not found then
    insert into public.wallets(user_id) values (p_user) on conflict do nothing;
    select balance into v_balance from public.wallets where user_id = p_user for update;
  end if;
  if v_balance + p_amount < 0 then
    raise exception 'INSUFFICIENT_BALANCE';
  end if;
  update public.wallets set balance = balance + p_amount, updated_at = now()
   where user_id = p_user returning balance into v_balance;
  insert into public.wallet_transactions(user_id, type, amount, balance_after, status, reference,
                                         order_id, topup_id, description, created_by)
  values (p_user, p_type, p_amount, v_balance, 'credited', p_reference, p_order, p_topup,
          left(p_description, 300), p_actor);
  return v_balance;
end;
$$;

-- Despacho automático de Stock Streaming (FOR UPDATE SKIP LOCKED)
create or replace function private.dispatch_stock(p_order uuid)
returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_order    public.orders%rowtype;
  v_batch    uuid;
  v_assigned integer := 0;
begin
  select * into v_order from public.orders where id = p_order for update;
  if v_order.status <> 'processing' then
    return 0;
  end if;
  select stock_batch_id into v_batch from public.catalog_items where id = v_order.item_id;
  if v_batch is null then
    return 0;
  end if;
  if exists (select 1 from private.stock_streaming_items where order_id = p_order) then
    return 0; -- idempotente
  end if;

  with picked as (
    select id from private.stock_streaming_items
     where batch_id = v_batch and status = 'available'
     order by created_at
     for update skip locked
     limit v_order.quantity
  )
  update private.stock_streaming_items s
     set status = 'assigned', order_id = p_order, assigned_user_id = v_order.user_id, assigned_at = now()
    from picked where s.id = picked.id;
  get diagnostics v_assigned = row_count;

  if v_assigned = v_order.quantity then
    update public.orders
       set status = 'completed', completed_at = now(),
           delivery_message = coalesce(delivery_message, 'Credenciales entregadas automáticamente.')
     where id = p_order;
    perform private.notify_user(v_order.user_id, 'order_completed', 'Pedido completado',
      'Tu compra fue entregada. Revisa tus credenciales en el detalle del pedido.', '/perfil?tab=pedidos');
  else
    update public.orders
       set admin_notes = concat_ws(E'\n', admin_notes,
             format('Stock insuficiente: asignadas %s de %s', v_assigned, v_order.quantity))
     where id = p_order;
    perform private.notify_admins('orders', 'stock_low', 'Stock insuficiente',
      'Un pedido pagado no pudo despacharse completo por falta de stock.', '/admin/pedidos');
  end if;
  return v_assigned;
end;
$$;

-- ---------------------------------------------------------------------
-- A. Autenticación
-- ---------------------------------------------------------------------
-- Resuelve correo o nickname -> correo (solo servidor; respuestas genéricas en la app)
create or replace function public.resolve_login_identifier(p_identifier text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select email::text from public.profiles
   where not is_guest
     and (email = btrim(p_identifier)::extensions.citext
          or nickname = btrim(p_identifier)::extensions.citext)
   limit 1;
$$;

create or replace function public.is_nickname_available(p_nickname text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_nickname ~ '^[A-Za-z0-9_.]{3,24}$'
     and not exists (select 1 from public.profiles where nickname = p_nickname::extensions.citext);
$$;

-- ---------------------------------------------------------------------
-- B. Pedidos
-- ---------------------------------------------------------------------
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
  v_uid       uuid := private.require_user();
  v_profile   public.profiles%rowtype;
  v_item      public.catalog_items%rowtype;
  v_rank      public.customer_rank;
  v_price     numeric(14,4);
  v_rate      numeric(18,6);
  v_decimals  smallint;
  v_subtotal  numeric(14,4);
  v_discount  numeric(14,4) := 0;
  v_net       numeric(14,4);
  v_net_local numeric(18,4);
  v_coupon    public.coupons%rowtype;
  v_method    public.payment_methods%rowtype;
  v_fields    jsonb;
  v_status    public.order_status := 'new';
  v_order_id  uuid;
  v_stock     integer;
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
    -- descuento truncado a centavos (redondeo a favor de la plataforma)
    v_discount := trunc(v_subtotal * v_coupon.discount_percent / 100, 2);
  end if;

  v_net := v_subtotal - v_discount;
  -- cobro en moneda local redondeado hacia arriba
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
                             'image_url', v_item.image_url, 'stock_linked', v_item.stock_batch_id is not null),
          p_quantity, p_currency, v_rate, v_price, v_subtotal, v_discount, v_coupon.id, v_rank,
          v_net, v_net_local, case when p_payment_kind = 'wallet' then null else p_payment_method_id end,
          p_payment_kind, left(btrim(p_payment_reference), 120), p_receipt_path, v_fields,
          v_status, case when v_status = 'processing' then now() end)
  returning id into v_order_id;

  if v_coupon.id is not null then
    insert into public.coupon_redemptions(coupon_id, user_id, order_id, kind)
    values (v_coupon.id, v_uid, v_order_id, 'discount');
    update public.coupons set uses_count = uses_count + 1 where id = v_coupon.id;
  end if;

  if p_payment_kind = 'wallet' then
    if v_net > 0 then
      perform private.wallet_apply(v_uid, -v_net, 'purchase',
        'Compra: ' || v_item.name, v_order_id, null, v_order_id::text, v_uid);
    end if;
    perform private.notify_admins('orders', 'order_paid', 'Pedido pagado con saldo',
      v_item.name || ' · ' || v_net::text || ' USD', '/admin/pedidos');
    perform private.notify_user(v_uid, 'payment_confirmed', 'Pago confirmado',
      'Tu pedido de ' || v_item.name || ' está en proceso.', '/perfil?tab=pedidos');
    perform private.dispatch_stock(v_order_id);
  else
    perform private.notify_admins('orders', 'order_new', 'Pedido nuevo',
      v_item.name || ' · pendiente de verificación de pago', '/admin/pedidos');
  end if;

  select status into v_status from public.orders where id = v_order_id;
  return jsonb_build_object('order_id', v_order_id, 'status', v_status,
                            'net_paid_amount', v_net, 'net_paid_local', v_net_local,
                            'currency', p_currency);
end;
$$;

create or replace function public.admin_update_order_status(
  p_order_id uuid, p_status public.order_status, p_reason text default null,
  p_delivery_message text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin    uuid := private.require_permission('orders');
  v_order    public.orders%rowtype;
  v_refund   numeric(14,4);
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if not ((v_order.status = 'new' and p_status in ('processing', 'rejected'))
       or (v_order.status = 'processing' and p_status in ('completed', 'rejected'))) then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.orders
     set status = p_status,
         processed_by = v_admin,
         rejection_reason = case when p_status = 'rejected' then left(p_reason, 500) else rejection_reason end,
         delivery_message = coalesce(left(p_delivery_message, 2000), delivery_message),
         paid_at = case when p_status = 'processing' then now() else paid_at end,
         completed_at = case when p_status = 'completed' then now() else completed_at end
   where id = p_order_id;

  -- Rechazo de un pedido ya cobrado => reembolso del neto pagado a la billetera
  if p_status = 'rejected' and v_order.status = 'processing' then
    v_refund := v_order.net_paid_amount - v_order.refunded_amount;
    if v_refund > 0 then
      perform private.wallet_apply(v_order.user_id, v_refund, 'refund',
        'Reembolso por pedido rechazado', p_order_id, null, p_order_id::text, v_admin);
      update public.orders set refunded_amount = refunded_amount + v_refund where id = p_order_id;
    end if;
  end if;

  perform private.log_audit('order_status', 'order', p_order_id::text,
    jsonb_build_object('from', v_order.status, 'to', p_status, 'reason', p_reason));

  if p_status = 'processing' then
    perform private.notify_user(v_order.user_id, 'payment_confirmed', 'Pago confirmado',
      'Tu pago fue verificado y tu pedido está en proceso.', '/perfil?tab=pedidos');
    perform private.dispatch_stock(p_order_id);
  elsif p_status = 'completed' then
    perform private.notify_user(v_order.user_id, 'order_completed', 'Pedido completado',
      'Tu compra fue entregada con éxito.', '/perfil?tab=pedidos');
  else
    perform private.notify_user(v_order.user_id, 'order_rejected', 'Pedido rechazado',
      coalesce(left(p_reason, 200), 'Tu pedido fue rechazado.'), '/perfil?tab=pedidos');
  end if;

  select * into v_order from public.orders where id = p_order_id;
  return jsonb_build_object('order_id', p_order_id, 'user_id', v_order.user_id, 'status', v_order.status);
end;
$$;

create or replace function public.admin_refund_order(p_order_id uuid, p_amount numeric, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('orders');
  v_order public.orders%rowtype;
begin
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'INVALID_AMOUNT';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status not in ('processing', 'completed') then
    raise exception 'NOT_REFUNDABLE';
  end if;
  -- Techo estricto: neto pagado (anti-arbitraje de cupones)
  if v_order.refunded_amount + p_amount > v_order.net_paid_amount then
    raise exception 'REFUND_EXCEEDS_NET_PAID';
  end if;
  perform private.wallet_apply(v_order.user_id, p_amount, 'refund',
    'Reembolso: ' || coalesce(left(p_reason, 200), ''), p_order_id, null, p_order_id::text, v_admin);
  update public.orders set refunded_amount = refunded_amount + p_amount where id = p_order_id;
  perform private.log_audit('order_refund', 'order', p_order_id::text,
    jsonb_build_object('amount', p_amount, 'reason', p_reason));
  perform private.notify_user(v_order.user_id, 'refund', 'Reembolso acreditado',
    'Se acreditaron ' || p_amount::text || ' USD a tu billetera.', '/perfil?tab=billetera');
  return jsonb_build_object('order_id', p_order_id, 'user_id', v_order.user_id, 'refunded', p_amount);
end;
$$;

-- Entrega de credenciales cifradas (solo servidor; descifra en Vercel)
create or replace function public.svc_get_order_delivery(p_order_id uuid, p_user_id uuid, p_is_admin boolean default false)
returns table (account_login text, secret_cipher text, profile_name text, pin_cipher text, expires_on date)
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select s.account_login, s.secret_cipher, s.profile_name, s.pin_cipher, s.expires_on
    from private.stock_streaming_items s
    join public.orders o on o.id = s.order_id
   where s.order_id = p_order_id
     and (o.user_id = p_user_id or p_is_admin);
$$;

-- ---------------------------------------------------------------------
-- C. Billetera: recargas manuales y ajustes
-- ---------------------------------------------------------------------
create or replace function public.request_topup(
  p_payment_method_id uuid, p_amount_local numeric, p_reference text default null,
  p_receipt_path text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid    uuid := private.require_user();
  v_method public.payment_methods%rowtype;
  v_rate   numeric(18,6);
  v_usd    numeric(14,4);
  v_id     uuid;
begin
  if exists (select 1 from public.profiles where id = v_uid and is_guest) then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_amount_local is null or p_amount_local <= 0 or p_amount_local <> round(p_amount_local, 2) then
    raise exception 'INVALID_AMOUNT';
  end if;
  select * into v_method from public.payment_methods
   where id = p_payment_method_id and is_active and kind = 'manual' and allow_topup;
  if not found then
    raise exception 'INVALID_PAYMENT_METHOD';
  end if;
  if coalesce(btrim(p_reference), '') = '' and p_receipt_path is null then
    raise exception 'PAYMENT_PROOF_REQUIRED';
  end if;
  select rate_to_usd into v_rate from public.currencies where code = v_method.currency_code and is_active;
  if v_rate is null then
    raise exception 'INVALID_CURRENCY';
  end if;
  -- conversión truncada (ROUND_DOWN) a favor de la plataforma
  v_usd := trunc(p_amount_local / v_rate, 4);
  if v_usd < 1.00 then
    raise exception 'MIN_TOPUP_1_USD';
  end if;
  if (select count(*) from public.wallet_topup_requests
       where user_id = v_uid and status = 'pending') >= 5 then
    raise exception 'TOO_MANY_PENDING';
  end if;

  insert into public.wallet_topup_requests(user_id, source, payment_method_id, currency_code,
                                           amount_local, exchange_rate, amount_usd, reference, receipt_path)
  values (v_uid, 'manual', v_method.id, v_method.currency_code, p_amount_local, v_rate, v_usd,
          left(btrim(p_reference), 120), p_receipt_path)
  returning id into v_id;

  perform private.notify_admins('wallet', 'topup_new', 'Nueva solicitud de recarga',
    p_amount_local::text || ' ' || v_method.currency_code || ' (' || v_usd::text || ' USD)', '/admin/saldo');
  return jsonb_build_object('topup_id', v_id, 'amount_usd', v_usd);
end;
$$;

create or replace function public.admin_review_topup(p_topup_id uuid, p_approve boolean, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('wallet');
  v_topup public.wallet_topup_requests%rowtype;
begin
  select * into v_topup from public.wallet_topup_requests where id = p_topup_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_topup.status <> 'pending' then
    raise exception 'ALREADY_REVIEWED';
  end if;

  if p_approve then
    perform private.wallet_apply(v_topup.user_id, v_topup.amount_usd, 'topup_manual',
      'Recarga manual aprobada', null, p_topup_id, v_topup.reference, v_admin);
    update public.wallet_topup_requests
       set status = 'credited', reviewed_by = v_admin, reviewed_at = now()
     where id = p_topup_id;
    perform private.notify_user(v_topup.user_id, 'topup_credited', 'Recarga acreditada',
      'Se acreditaron ' || v_topup.amount_usd::text || ' USD a tu billetera.', '/perfil?tab=billetera');
  else
    if coalesce(btrim(p_reason), '') = '' then
      raise exception 'REASON_REQUIRED';
    end if;
    update public.wallet_topup_requests
       set status = 'rejected', rejection_reason = left(p_reason, 500), reviewed_by = v_admin, reviewed_at = now()
     where id = p_topup_id;
    perform private.notify_user(v_topup.user_id, 'topup_rejected', 'Recarga rechazada',
      left(p_reason, 200), '/perfil?tab=billetera');
  end if;

  perform private.log_audit(case when p_approve then 'topup_credit' else 'topup_reject' end,
    'topup', p_topup_id::text, jsonb_build_object('amount_usd', v_topup.amount_usd, 'reason', p_reason));
  return jsonb_build_object('topup_id', p_topup_id, 'user_id', v_topup.user_id,
                            'status', case when p_approve then 'credited' else 'rejected' end);
end;
$$;

create or replace function public.admin_adjust_balance(p_user_id uuid, p_amount numeric, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin   uuid;
  v_balance numeric(14,4);
begin
  if not (public.has_admin_permission('wallet') and public.has_admin_permission('users')) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  v_admin := private.require_user();
  if p_amount is null or p_amount = 0 or p_amount <> round(p_amount, 2) then
    raise exception 'INVALID_AMOUNT';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'REASON_REQUIRED';
  end if;
  v_balance := private.wallet_apply(p_user_id, p_amount, 'admin_adjust',
    'Ajuste administrativo: ' || left(p_reason, 200), null, null, null, v_admin);
  perform private.log_audit('balance_adjust', 'user', p_user_id::text,
    jsonb_build_object('amount', p_amount, 'reason', p_reason, 'balance_after', v_balance));
  return jsonb_build_object('user_id', p_user_id, 'balance', v_balance);
end;
$$;

-- ---------------------------------------------------------------------
-- D. Cupones y códigos de rango
-- ---------------------------------------------------------------------
create or replace function public.redeem_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid     uuid := private.require_user();
  v_profile public.profiles%rowtype;
  v_coupon  public.coupons%rowtype;
  v_current public.customer_rank;
  v_expires timestamptz;
begin
  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.is_guest then
    raise exception 'AUTH_REQUIRED';
  end if;
  select * into v_coupon from public.coupons
   where code = btrim(coalesce(p_code, ''))::extensions.citext for update;
  if not found or not v_coupon.is_active
     or (v_coupon.valid_until is not null and v_coupon.valid_until <= now()) then
    raise exception 'COUPON_INVALID';
  end if;

  if v_coupon.grants_rank is null then
    -- Código solo de descuento: se aplica en el checkout
    return jsonb_build_object('type', 'discount', 'discount_percent', v_coupon.discount_percent);
  end if;

  if (v_coupon.max_uses_global is not null and v_coupon.uses_count >= v_coupon.max_uses_global)
     or (select count(*) from public.coupon_redemptions r
          where r.coupon_id = v_coupon.id and r.user_id = v_uid and r.kind = 'rank')
        >= v_coupon.max_uses_per_user then
    raise exception 'COUPON_INVALID';
  end if;

  v_current := public.effective_rank(v_profile.rank, v_profile.base_rank, v_profile.rank_expires_at);

  if v_coupon.rank_duration_type = 'permanent' then
    update public.profiles
       set rank = v_coupon.grants_rank, base_rank = v_coupon.grants_rank, rank_expires_at = null
     where id = v_uid;
  else
    v_expires := coalesce(v_coupon.rank_until, now() + make_interval(days => v_coupon.rank_duration_days));
    if v_expires <= now() then
      raise exception 'COUPON_INVALID';
    end if;
    update public.profiles
       set rank = v_coupon.grants_rank,
           base_rank = case when rank_expires_at is not null and rank_expires_at > now()
                            then base_rank else v_current end,
           rank_expires_at = v_expires
     where id = v_uid;
    insert into private.user_role_expirations(user_id, granted_rank, previous_rank, coupon_id, expires_at)
    values (v_uid, v_coupon.grants_rank,
            (select base_rank from public.profiles where id = v_uid), v_coupon.id, v_expires);
  end if;

  insert into public.coupon_redemptions(coupon_id, user_id, kind) values (v_coupon.id, v_uid, 'rank');
  update public.coupons set uses_count = uses_count + 1 where id = v_coupon.id;
  perform private.log_audit('rank_code_redeemed', 'user', v_uid::text,
    jsonb_build_object('coupon_id', v_coupon.id, 'rank', v_coupon.grants_rank, 'expires_at', v_expires));

  return jsonb_build_object('type', 'rank', 'rank', v_coupon.grants_rank, 'expires_at', v_expires,
                            'discount_percent', v_coupon.discount_percent);
end;
$$;

-- Limpieza de rangos vencidos (la vigencia ya se evalúa en tiempo real)
create or replace function public.revert_expired_ranks()
returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_count integer;
begin
  update private.user_role_expirations e
     set reverted_at = now()
    from public.profiles p
   where e.user_id = p.id and e.reverted_at is null and e.expires_at <= now();
  update public.profiles
     set rank = base_rank, rank_expires_at = null
   where rank_expires_at is not null and rank_expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- E. Usuarios y roles
-- ---------------------------------------------------------------------
create or replace function public.admin_update_user(
  p_user_id uuid, p_full_name text, p_whatsapp_country_code text, p_whatsapp_number text,
  p_country text, p_age smallint, p_nickname text)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('users');
begin
  if (select role from public.profiles where id = p_user_id) = 'admin_principal' and not public.is_main_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  update public.profiles
     set full_name = left(btrim(p_full_name), 120),
         whatsapp_country_code = coalesce(p_whatsapp_country_code, ''),
         whatsapp_number = regexp_replace(coalesce(p_whatsapp_number, ''), '[^0-9]', '', 'g'),
         country = upper(nullif(btrim(p_country), '')),
         age = p_age,
         nickname = nullif(btrim(p_nickname), '')::extensions.citext
   where id = p_user_id;
  perform private.log_audit('user_update', 'user', p_user_id::text, '{}'::jsonb);
end;
$$;

create or replace function public.admin_set_user_rank(
  p_user_id uuid, p_rank public.customer_rank, p_expires_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('users');
  v_prev  public.customer_rank;
begin
  select public.effective_rank(rank, base_rank, rank_expires_at) into v_prev
    from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if p_expires_at is null then
    update public.profiles set rank = p_rank, base_rank = p_rank, rank_expires_at = null where id = p_user_id;
  else
    if p_expires_at <= now() then
      raise exception 'INVALID_DATE';
    end if;
    update public.profiles
       set base_rank = case when rank_expires_at is not null and rank_expires_at > now() then base_rank else v_prev end,
           rank = p_rank, rank_expires_at = p_expires_at
     where id = p_user_id;
    insert into private.user_role_expirations(user_id, granted_rank, previous_rank, expires_at)
    values (p_user_id, p_rank, (select base_rank from public.profiles where id = p_user_id), p_expires_at);
  end if;
  perform private.log_audit('rank_change', 'user', p_user_id::text,
    jsonb_build_object('from', v_prev, 'to', p_rank, 'expires_at', p_expires_at));
  return jsonb_build_object('user_id', p_user_id, 'rank', p_rank);
end;
$$;

-- Roles administrativos: exclusivo del Admin Principal
create or replace function public.admin_set_user_role(
  p_user_id uuid, p_role public.user_role, p_permissions jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_user();
  v_allowed text[] := array['dashboard','orders','wallet','users','catalog','stock','finance',
                            'branding','coupons','support','feed','social','integrations','payment_links'];
  v_perm  text;
begin
  if not public.is_main_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_user_id = v_admin then
    raise exception 'CANNOT_CHANGE_OWN_ROLE';
  end if;
  if jsonb_typeof(coalesce(p_permissions, '[]'::jsonb)) <> 'array' then
    raise exception 'INVALID_PERMISSIONS';
  end if;
  for v_perm in select jsonb_array_elements_text(coalesce(p_permissions, '[]'::jsonb)) loop
    if not (v_perm = any(v_allowed)) then
      raise exception 'INVALID_PERMISSIONS';
    end if;
  end loop;
  update public.profiles
     set role = p_role,
         admin_permissions = case when p_role = 'admin_secundario' then coalesce(p_permissions, '[]'::jsonb) else '[]'::jsonb end,
         mfa_required = p_role <> 'user'
   where id = p_user_id and not is_guest;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  perform private.log_audit('role_change', 'user', p_user_id::text,
    jsonb_build_object('role', p_role, 'permissions', p_permissions));
  return jsonb_build_object('user_id', p_user_id, 'role', p_role);
end;
$$;

create or replace function public.admin_set_user_suspended(p_user_id uuid, p_suspended boolean, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('users');
  v_role  public.user_role;
begin
  select role into v_role from public.profiles where id = p_user_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if p_user_id = v_admin or v_role = 'admin_principal'
     or (v_role = 'admin_secundario' and not public.is_main_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  update public.profiles set is_suspended = p_suspended where id = p_user_id;
  perform private.log_audit(case when p_suspended then 'user_suspend' else 'user_unsuspend' end,
    'user', p_user_id::text, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('user_id', p_user_id, 'suspended', p_suspended);
end;
$$;

-- Bootstrap del primer Admin Principal (solo servidor / SQL editor)
create or replace function public.svc_bootstrap_main_admin(p_email text)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_id uuid;
begin
  if exists (select 1 from public.profiles where role = 'admin_principal') then
    raise exception 'MAIN_ADMIN_ALREADY_EXISTS';
  end if;
  update public.profiles
     set role = 'admin_principal', mfa_required = true, rank = 'revendedor_especial', base_rank = 'revendedor_especial'
   where email = p_email::extensions.citext and not is_guest
  returning id into v_id;
  if v_id is null then
    raise exception 'NOT_FOUND';
  end if;
  perform private.log_audit_as(null, 'bootstrap_main_admin', 'user', v_id::text, '{}'::jsonb);
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- F. Binance Pay (solo servidor tras verificación criptográfica)
-- ---------------------------------------------------------------------
create or replace function public.svc_redeem_binance_tx(
  p_tx_id     text,
  p_user_id   uuid,
  p_purpose   public.binance_purpose,
  p_order_id  uuid,
  p_amount    numeric,
  p_currency  text,
  p_tolerance numeric default 0.01,
  p_raw       jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_order   public.orders%rowtype;
  v_topup   uuid;
  v_credit  numeric(14,4);
begin
  if p_tx_id !~ '^[A-Za-z0-9]{6,64}$' then
    raise exception 'TX_INVALID_FORMAT';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if upper(p_currency) <> 'USDT' then
    raise exception 'INVALID_CURRENCY';
  end if;
  if exists (select 1 from private.binance_verified_transactions where binance_transaction_id = p_tx_id) then
    raise exception 'TX_ALREADY_REDEEMED';
  end if;

  if p_purpose = 'order' then
    select * into v_order from public.orders where id = p_order_id for update;
    if not found or v_order.user_id <> p_user_id then
      raise exception 'NOT_FOUND';
    end if;
    if v_order.status <> 'new' or v_order.payment_kind <> 'binance_pay' then
      raise exception 'ORDER_NOT_PAYABLE';
    end if;
    if p_amount + coalesce(p_tolerance, 0) < v_order.net_paid_amount then
      raise exception 'AMOUNT_INSUFFICIENT:%:%', v_order.net_paid_amount, p_amount;
    end if;
    insert into private.binance_verified_transactions(binance_transaction_id, user_id, purpose, order_id,
                                                      amount, currency, raw_payload)
    values (p_tx_id, p_user_id, 'order', p_order_id, p_amount, upper(p_currency), coalesce(p_raw, '{}'::jsonb));
    update public.orders
       set status = 'processing', paid_at = now(), payment_reference = p_tx_id
     where id = p_order_id;
    perform private.log_audit_as(p_user_id, 'binance_order_paid', 'order', p_order_id::text,
      jsonb_build_object('tx', p_tx_id, 'amount', p_amount));
    perform private.notify_user(p_user_id, 'payment_confirmed', 'Pago confirmado',
      'Binance Pay verificado. Tu pedido está en proceso.', '/perfil?tab=pedidos');
    perform private.notify_admins('orders', 'order_paid', 'Pedido pagado (Binance Pay)',
      p_amount::text || ' USDT verificado automáticamente', '/admin/pedidos');
    perform private.dispatch_stock(p_order_id);
    select * into v_order from public.orders where id = p_order_id;
    return jsonb_build_object('purpose', 'order', 'order_id', p_order_id, 'status', v_order.status);
  end if;

  -- Recarga de billetera
  if p_amount < 1.00 then
    raise exception 'MIN_TOPUP_1_USD';
  end if;
  if exists (select 1 from public.profiles where id = p_user_id and (is_guest or is_suspended)) then
    raise exception 'FORBIDDEN';
  end if;
  v_credit := trunc(p_amount, 4);
  insert into public.wallet_topup_requests(user_id, source, currency_code, amount_local, exchange_rate,
                                           amount_usd, reference, status, reviewed_at)
  values (p_user_id, 'binance_pay', 'USDT', v_credit, 1, v_credit, p_tx_id, 'credited', now())
  returning id into v_topup;
  insert into private.binance_verified_transactions(binance_transaction_id, user_id, purpose, topup_id,
                                                    amount, currency, raw_payload)
  values (p_tx_id, p_user_id, 'topup', v_topup, p_amount, upper(p_currency), coalesce(p_raw, '{}'::jsonb));
  perform private.wallet_apply(p_user_id, v_credit, 'topup_binance', 'Recarga Binance Pay',
    null, v_topup, p_tx_id, null);
  perform private.log_audit_as(p_user_id, 'binance_topup', 'topup', v_topup::text,
    jsonb_build_object('tx', p_tx_id, 'amount', p_amount));
  perform private.notify_user(p_user_id, 'topup_credited', 'Recarga acreditada',
    'Se acreditaron ' || v_credit::text || ' USD vía Binance Pay.', '/perfil?tab=billetera');
  return jsonb_build_object('purpose', 'topup', 'topup_id', v_topup, 'amount_usd', v_credit);
end;
$$;

-- ---------------------------------------------------------------------
-- G. Soporte y recuperación con OTP
-- ---------------------------------------------------------------------
create or replace function public.create_support_ticket(
  p_reason text, p_message text, p_guest_email text default null, p_guest_whatsapp text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid      uuid := private.require_user();
  v_is_guest boolean;
  v_id       uuid;
  v_number   bigint;
begin
  select is_guest into v_is_guest from public.profiles where id = v_uid;
  if coalesce(btrim(p_reason), '') = '' or char_length(p_reason) > 80 then
    raise exception 'INVALID_REASON';
  end if;
  if coalesce(btrim(p_message), '') = '' or char_length(p_message) > 2000 then
    raise exception 'INVALID_MESSAGE';
  end if;
  if v_is_guest then
    if coalesce(btrim(p_guest_email), '') = '' and coalesce(btrim(p_guest_whatsapp), '') = '' then
      raise exception 'CONTACT_REQUIRED';
    end if;
    if p_guest_email is not null and btrim(p_guest_email) <> ''
       and p_guest_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception 'INVALID_EMAIL';
    end if;
  end if;
  if (select count(*) from public.support_tickets where user_id = v_uid and status <> 'closed') >= 5 then
    raise exception 'TOO_MANY_OPEN_TICKETS';
  end if;

  insert into public.support_tickets(user_id, is_guest, guest_email, guest_whatsapp, reason, unread_admin)
  values (v_uid, v_is_guest, nullif(btrim(p_guest_email), '')::extensions.citext,
          left(regexp_replace(coalesce(p_guest_whatsapp, ''), '[^0-9+]', '', 'g'), 20),
          btrim(p_reason), 1)
  returning id, ticket_number into v_id, v_number;

  insert into public.support_messages(ticket_id, sender_id, sender_kind, body)
  values (v_id, v_uid, case when v_is_guest then 'guest'::public.sender_kind else 'user'::public.sender_kind end,
          btrim(p_message));

  perform private.notify_admins('support', 'support_new', 'Nuevo ticket #' || v_number,
    btrim(p_reason), '/admin/soporte?ticket=' || v_id);
  return jsonb_build_object('ticket_id', v_id, 'ticket_number', v_number);
end;
$$;

create or replace function public.send_support_message(p_ticket_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid    uuid := private.require_user();
  v_ticket public.support_tickets%rowtype;
  v_admin  boolean := public.has_admin_permission('support');
  v_kind   public.sender_kind;
  v_id     uuid;
begin
  if coalesce(btrim(p_body), '') = '' or char_length(p_body) > 2000 then
    raise exception 'INVALID_MESSAGE';
  end if;
  select * into v_ticket from public.support_tickets where id = p_ticket_id for update;
  if not found or (v_ticket.user_id <> v_uid and not v_admin) then
    raise exception 'NOT_FOUND';
  end if;
  if v_ticket.status = 'closed' then
    raise exception 'TICKET_CLOSED';
  end if;

  if v_ticket.user_id = v_uid then
    v_kind := case when v_ticket.is_guest then 'guest'::public.sender_kind else 'user'::public.sender_kind end;
    update public.support_tickets
       set last_message_at = now(), unread_admin = unread_admin + 1 where id = p_ticket_id;
  else
    v_kind := 'admin';
    update public.support_tickets
       set last_message_at = now(), unread_user = unread_user + 1,
           assigned_to = coalesce(assigned_to, v_uid) where id = p_ticket_id;
  end if;

  insert into public.support_messages(ticket_id, sender_id, sender_kind, body)
  values (p_ticket_id, v_uid, v_kind, btrim(p_body)) returning id into v_id;

  if v_kind = 'admin' then
    perform private.notify_user(v_ticket.user_id, 'support_reply', 'Soporte respondió',
      left(btrim(p_body), 120), '/soporte?ticket=' || p_ticket_id);
  end if;
  return jsonb_build_object('message_id', v_id, 'ticket_user_id', v_ticket.user_id, 'sender_kind', v_kind);
end;
$$;

create or replace function public.mark_ticket_read(p_ticket_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid uuid := private.require_user();
begin
  update public.support_tickets
     set unread_user = case when user_id = v_uid then 0 else unread_user end,
         unread_admin = case when user_id <> v_uid and public.has_admin_permission('support') then 0 else unread_admin end
   where id = p_ticket_id and (user_id = v_uid or public.has_admin_permission('support'));
end;
$$;

create or replace function public.admin_close_ticket(p_ticket_id uuid, p_closed boolean default true)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('support');
begin
  update public.support_tickets set status = case when p_closed then 'closed'::public.ticket_status else 'open'::public.ticket_status end
   where id = p_ticket_id;
  insert into public.support_messages(ticket_id, sender_id, sender_kind, body)
  values (p_ticket_id, v_admin, 'system', case when p_closed then 'Ticket cerrado por soporte.' else 'Ticket reabierto.' end);
end;
$$;

-- Busca la cuenta a recuperar (solo servidor; nunca se muestra al invitado)
create or replace function public.svc_find_account_for_recovery(p_email text, p_whatsapp text)
returns table (user_id uuid, email text, whatsapp text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select id, email::text, whatsapp_country_code || whatsapp_number
    from public.profiles
   where not is_guest
     and ((p_email is not null and email = btrim(p_email)::extensions.citext)
          or (p_whatsapp is not null and btrim(p_whatsapp) <> ''
              and (whatsapp_country_code || whatsapp_number) = regexp_replace(p_whatsapp, '[^0-9+]', '', 'g')))
   limit 1;
$$;

create or replace function public.svc_create_password_otp(
  p_ticket_id uuid, p_user_id uuid, p_otp_hash text, p_channel text, p_admin_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_id uuid;
begin
  -- invalida OTP previos del ticket
  update private.password_reset_otps set consumed_at = now()
   where ticket_id = p_ticket_id and consumed_at is null;
  insert into private.password_reset_otps(ticket_id, user_id, otp_hash, channel, created_by)
  values (p_ticket_id, p_user_id, p_otp_hash, p_channel, p_admin_id)
  returning id into v_id;
  update public.support_tickets
     set status = 'pending_otp', target_user_id = p_user_id, otp_verified_at = null
   where id = p_ticket_id;
  insert into public.support_messages(ticket_id, sender_id, sender_kind, body)
  values (p_ticket_id, p_admin_id, 'system',
          'Se envió un código de verificación de 6 dígitos al ' ||
          case when p_channel = 'email' then 'correo' else 'WhatsApp' end ||
          ' registrado en la cuenta. Válido por 10 minutos.');
  perform private.log_audit_as(p_admin_id, 'otp_issued', 'ticket', p_ticket_id::text,
    jsonb_build_object('channel', p_channel));
  return v_id;
end;
$$;

create or replace function public.svc_verify_password_otp(p_ticket_id uuid, p_otp_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_otp private.password_reset_otps%rowtype;
begin
  select * into v_otp from private.password_reset_otps
   where ticket_id = p_ticket_id and consumed_at is null and verified_at is null
   order by created_at desc limit 1 for update;
  if not found or v_otp.expires_at <= now() or v_otp.attempts >= v_otp.max_attempts then
    return jsonb_build_object('ok', false, 'remaining', 0);
  end if;
  update private.password_reset_otps set attempts = attempts + 1 where id = v_otp.id;
  if v_otp.otp_hash = p_otp_hash then
    update private.password_reset_otps set verified_at = now() where id = v_otp.id;
    update public.support_tickets set otp_verified_at = now(), status = 'open' where id = p_ticket_id;
    insert into public.support_messages(ticket_id, sender_kind, body)
    values (p_ticket_id, 'system', 'Identidad verificada con código OTP.');
    return jsonb_build_object('ok', true, 'remaining', v_otp.max_attempts - v_otp.attempts - 1);
  end if;
  return jsonb_build_object('ok', false, 'remaining', v_otp.max_attempts - v_otp.attempts - 1);
end;
$$;

-- Gate de backend: solo con OTP verificado (<15 min) y no consumido
create or replace function public.svc_consume_password_reset(p_ticket_id uuid, p_admin_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_otp private.password_reset_otps%rowtype;
begin
  select * into v_otp from private.password_reset_otps
   where ticket_id = p_ticket_id and verified_at is not null and consumed_at is null
     and verified_at > now() - interval '15 minutes'
   order by verified_at desc limit 1 for update;
  if not found then
    raise exception 'OTP_NOT_VERIFIED';
  end if;
  update private.password_reset_otps set consumed_at = now() where id = v_otp.id;
  insert into public.support_messages(ticket_id, sender_id, sender_kind, body)
  values (p_ticket_id, p_admin_id, 'system', 'Contraseña restablecida por soporte.');
  perform private.log_audit_as(p_admin_id, 'password_reset', 'user', v_otp.user_id::text,
    jsonb_build_object('ticket_id', p_ticket_id));
  return v_otp.user_id;
end;
$$;

-- ---------------------------------------------------------------------
-- H. Comunidad / Feed
-- ---------------------------------------------------------------------
create or replace function public.admin_moderate_post(p_post_id uuid, p_approve boolean, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('feed');
  v_post  public.feed_posts%rowtype;
begin
  select * into v_post from public.feed_posts where id = p_post_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  update public.feed_posts
     set status = case when p_approve then 'approved'::public.post_status else 'rejected'::public.post_status end,
         rejection_reason = case when p_approve then null else left(p_reason, 300) end,
         approved_by = v_admin, approved_at = case when p_approve then now() end
   where id = p_post_id;
  perform private.notify_user(v_post.author_id, 'post_moderated',
    case when p_approve then 'Publicación aprobada' else 'Publicación rechazada' end,
    case when p_approve then 'Tu publicación ya es visible en la comunidad.' else coalesce(left(p_reason, 200), 'No cumple las normas.') end,
    '/perfil');
  perform private.log_audit('post_moderation', 'post', p_post_id::text,
    jsonb_build_object('approved', p_approve, 'reason', p_reason));
  return jsonb_build_object('post_id', p_post_id, 'author_id', v_post.author_id, 'approved', p_approve);
end;
$$;

create or replace function public.admin_create_post(p_image_url text, p_caption text, p_order_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('feed');
  v_id    uuid;
begin
  insert into public.feed_posts(author_id, kind, image_url, caption, order_id, status, approved_by, approved_at)
  values (v_admin, case when p_order_id is null then 'admin_post'::public.post_kind else 'order_success'::public.post_kind end,
          p_image_url, coalesce(p_caption, ''), p_order_id, 'approved', v_admin, now())
  returning id into v_id;
  return v_id;
end;
$$;

-- El cliente comparte su orden finalizada (queda pendiente de aprobación)
create or replace function public.share_order_success(p_order_id uuid, p_caption text default '')
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid   uuid := private.require_user();
  v_order public.orders%rowtype;
  v_id    uuid;
begin
  select * into v_order from public.orders where id = p_order_id and user_id = v_uid;
  if not found or v_order.status <> 'completed' then
    raise exception 'NOT_FOUND';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and nickname is not null) then
    raise exception 'NICKNAME_REQUIRED';
  end if;
  if exists (select 1 from public.feed_posts where order_id = p_order_id) then
    raise exception 'ALREADY_SHARED';
  end if;
  insert into public.feed_posts(author_id, kind, image_url, caption, order_id, status)
  values (v_uid, 'order_success', v_order.item_snapshot->>'image_url', coalesce(p_caption, ''), p_order_id, 'pending')
  returning id into v_id;
  perform private.notify_admins('feed', 'feed_post', 'Nueva publicación en cola',
    'Orden exitosa compartida pendiente de aprobación.', '/admin/feed');
  return v_id;
end;
$$;

-- Notificaciones de auditoría social para administradores
create or replace function private.feed_social_audit()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor  text;
  v_author text;
begin
  if tg_table_name = 'feed_posts' then
    if new.status = 'pending' then
      select coalesce(nickname::text, full_name) into v_actor from public.profiles where id = new.author_id;
      perform private.notify_admins('feed', 'feed_post', 'Nueva publicación pendiente',
        'El usuario ' || coalesce(v_actor, '?') || ' envió una publicación para moderación.', '/admin/feed');
    end if;
    return null;
  end if;

  select coalesce(nickname::text, full_name) into v_actor from public.profiles where id = new.user_id;
  select coalesce(p.nickname::text, p.full_name) into v_author
    from public.feed_posts f join public.profiles p on p.id = f.author_id where f.id = new.post_id;

  if tg_table_name = 'feed_likes' then
    perform private.notify_admins('feed', 'feed_like', 'Nuevo me gusta',
      'El usuario ' || coalesce(v_actor, '?') || ' le dio like a la publicación de ' || coalesce(v_author, '?'), '/comunidad');
  else
    perform private.notify_admins('feed', 'feed_comment', 'Nuevo comentario',
      'El usuario ' || coalesce(v_actor, '?') || ' comentó en la publicación de ' || coalesce(v_author, '?'), '/comunidad');
  end if;
  return null;
end;
$$;
create trigger trg_feed_audit_posts after insert on public.feed_posts
  for each row execute function private.feed_social_audit();
create trigger trg_feed_audit_likes after insert on public.feed_likes
  for each row execute function private.feed_social_audit();
create trigger trg_feed_audit_comments after insert on public.feed_comments
  for each row execute function private.feed_social_audit();

-- ---------------------------------------------------------------------
-- I. Notificaciones
-- ---------------------------------------------------------------------
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid   uuid := private.require_user();
  v_count integer;
begin
  update public.notifications set read_at = now()
   where user_id = v_uid and read_at is null and (p_ids is null or id = any(p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- J. Stock Streaming (admin)
-- ---------------------------------------------------------------------
create or replace function public.admin_list_stock_batches()
returns table (id uuid, name text, service text, description text, is_active boolean,
               available integer, assigned integer, warranty integer, expired integer, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
begin
  if not (public.has_admin_permission('stock') or public.has_admin_permission('catalog')) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select b.id, b.name, b.service, b.description, b.is_active,
           count(*) filter (where s.status = 'available')::integer,
           count(*) filter (where s.status = 'assigned')::integer,
           count(*) filter (where s.status = 'warranty')::integer,
           count(*) filter (where s.status = 'expired')::integer,
           b.created_at
      from private.stock_batches b
      left join private.stock_streaming_items s on s.batch_id = b.id
     group by b.id
     order by b.created_at desc;
end;
$$;

create or replace function public.admin_upsert_stock_batch(
  p_id uuid, p_name text, p_service text, p_description text, p_is_active boolean default true)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('stock');
  v_id    uuid;
begin
  if p_id is null then
    insert into private.stock_batches(name, service, description, is_active)
    values (btrim(p_name), btrim(p_service), p_description, coalesce(p_is_active, true))
    returning id into v_id;
  else
    update private.stock_batches
       set name = btrim(p_name), service = btrim(p_service), description = p_description,
           is_active = coalesce(p_is_active, true)
     where id = p_id returning id into v_id;
  end if;
  perform private.log_audit('stock_batch_upsert', 'stock_batch', v_id::text, jsonb_build_object('name', p_name));
  return v_id;
end;
$$;

-- Los secretos llegan YA cifrados (AES-256-GCM) desde el servidor
create or replace function public.admin_add_stock_items(p_batch_id uuid, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('stock');
  v_count integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 500 then
    raise exception 'INVALID_ITEMS';
  end if;
  insert into private.stock_streaming_items(batch_id, account_login, secret_cipher, profile_name, pin_cipher, expires_on, notes)
  select p_batch_id, x->>'account_login', x->>'secret_cipher', nullif(x->>'profile_name', ''),
         nullif(x->>'pin_cipher', ''), nullif(x->>'expires_on', '')::date, nullif(x->>'notes', '')
    from jsonb_array_elements(p_items) x;
  get diagnostics v_count = row_count;
  perform private.log_audit('stock_items_added', 'stock_batch', p_batch_id::text, jsonb_build_object('count', v_count));
  return v_count;
end;
$$;

create or replace function public.admin_list_stock_items(
  p_batch_id uuid, p_status public.stock_status default null, p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, account_login text, profile_name text, expires_on date, status public.stock_status,
               order_id uuid, assigned_user_id uuid, assigned_at timestamptz, notes text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
begin
  if not public.has_admin_permission('stock') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select s.id, s.account_login, s.profile_name, s.expires_on, s.status, s.order_id,
           s.assigned_user_id, s.assigned_at, s.notes, s.created_at
      from private.stock_streaming_items s
     where s.batch_id = p_batch_id and (p_status is null or s.status = p_status)
     order by s.created_at desc
     limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end;
$$;

create or replace function public.admin_set_stock_item_status(p_item_id uuid, p_status public.stock_status)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('stock');
begin
  update private.stock_streaming_items set status = p_status where id = p_item_id;
  perform private.log_audit('stock_item_status', 'stock_item', p_item_id::text, jsonb_build_object('status', p_status));
end;
$$;

-- Lectura de secreto cifrado por un admin (solo servidor, siempre auditada)
create or replace function public.svc_get_stock_secret(p_item_id uuid, p_admin_id uuid)
returns table (account_login text, secret_cipher text, pin_cipher text)
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.log_audit_as(p_admin_id, 'stock_secret_viewed', 'stock_item', p_item_id::text, '{}'::jsonb);
  return query select s.account_login, s.secret_cipher, s.pin_cipher
                 from private.stock_streaming_items s where s.id = p_item_id;
end;
$$;

create or replace function public.admin_set_item_cost(p_item_id uuid, p_cost numeric)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('catalog');
begin
  insert into private.catalog_item_costs(item_id, cost_usd) values (p_item_id, round(p_cost, 4))
  on conflict (item_id) do update set cost_usd = excluded.cost_usd;
end;
$$;

-- ---------------------------------------------------------------------
-- K. Dashboard
-- ---------------------------------------------------------------------
create or replace function public.admin_dashboard_stats(p_from timestamptz default now() - interval '30 days',
                                                        p_to timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('dashboard');
  v_result jsonb;
begin
  select jsonb_build_object(
    'revenue_usd', coalesce((select sum(net_paid_amount - refunded_amount) from public.orders
                              where status in ('processing', 'completed') and created_at between p_from and p_to), 0),
    'cost_usd', coalesce((select sum(c.cost_usd * o.quantity) from public.orders o
                           join private.catalog_item_costs c on c.item_id = o.item_id
                          where o.status in ('processing', 'completed') and o.created_at between p_from and p_to), 0),
    'topups_usd', coalesce((select sum(amount_usd) from public.wallet_topup_requests
                             where status = 'credited' and created_at between p_from and p_to), 0),
    'orders_by_status', coalesce((select jsonb_object_agg(status, n) from
                                   (select status, count(*) n from public.orders
                                     where created_at between p_from and p_to group by status) s), '{}'::jsonb),
    'pending_topups', (select count(*) from public.wallet_topup_requests where status = 'pending'),
    'pending_posts', (select count(*) from public.feed_posts where status = 'pending'),
    'open_tickets', (select count(*) from public.support_tickets where status <> 'closed'),
    'users_total', (select count(*) from public.profiles where not is_guest),
    'users_new', (select count(*) from public.profiles where not is_guest and created_at between p_from and p_to),
    'wallet_liability_usd', coalesce((select sum(balance) from public.wallets), 0),
    'daily', coalesce((select jsonb_agg(d order by d->>'day') from (
                select jsonb_build_object('day', to_char(date_trunc('day', created_at), 'YYYY-MM-DD'),
                                          'revenue', sum(net_paid_amount - refunded_amount),
                                          'orders', count(*)) d
                  from public.orders
                 where status in ('processing', 'completed') and created_at between p_from and p_to
                 group by date_trunc('day', created_at)) x), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.admin_list_audit_logs(p_limit integer default 100, p_offset integer default 0)
returns table (id uuid, actor_id uuid, action text, target_type text, target_id text, details jsonb, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
begin
  if not public.is_main_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query select a.id, a.actor_id, a.action, a.target_type, a.target_id, a.details, a.created_at
                 from private.audit_logs a order by a.created_at desc
                limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0);
end;
$$;
