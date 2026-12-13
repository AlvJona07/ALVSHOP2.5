-- =====================================================================
-- ALV SHOP v2 · 0007 · Wrappers RPC seguros para tablas en PRIVATE
-- (integraciones externas, métricas de Binance Pay, costos y stock)
-- =====================================================================

-- 1. Verificación rápida de idempotencia Binance antes de golpear API externa
create or replace function public.svc_is_binance_tx_redeemed(p_tx_id text)
returns boolean
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select exists (
    select 1 from private.binance_verified_transactions
     where binance_transaction_id = btrim(p_tx_id)
  );
$$;

-- 2. Estadísticas e historial del Bot Verificador Binance Pay (Sección 5.13 y 5.3)
create or replace function public.admin_binance_bot_stats(p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
begin
  if not (public.has_admin_permission('integrations') or public.has_admin_permission('wallet')) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'total_verified', (select count(*) from private.binance_verified_transactions),
    'total_usdt', coalesce((select sum(amount) from private.binance_verified_transactions where currency = 'USDT'), 0),
    'last_24h_count', (select count(*) from private.binance_verified_transactions where created_at > now() - interval '24 hours'),
    'last_24h_usdt', coalesce((select sum(amount) from private.binance_verified_transactions where currency = 'USDT' and created_at > now() - interval '24 hours'), 0),
    'recent', coalesce((
      select jsonb_agg(row_to_json(t))
        from (
          select b.id, b.binance_transaction_id, b.purpose, b.order_id, b.topup_id,
                 b.amount, b.currency, b.status, b.created_at,
                 p.full_name as user_name, p.email::text as user_email
            from private.binance_verified_transactions b
            left join public.profiles p on p.id = b.user_id
           order by b.created_at desc
           limit least(greatest(p_limit, 1), 100)
        ) t
    ), '[]'::jsonb)
  );
end;
$$;

-- 3. Credenciales cifradas de integraciones externas (Sección 5.13 y 6.6.4)
create or replace function public.svc_upsert_integration_credential(
  p_integration_id uuid, p_key_name text, p_secret_cipher text, p_admin_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_id uuid;
begin
  insert into private.api_provider_credentials(integration_id, key_name, secret_cipher, rotated_at)
  values (p_integration_id, btrim(p_key_name), p_secret_cipher, now())
  on conflict (integration_id, key_name)
  do update set secret_cipher = excluded.secret_cipher, rotated_at = now()
  returning id into v_id;

  perform private.log_audit_as(p_admin_id, 'integration_credential_upsert', 'integration',
    p_integration_id::text, jsonb_build_object('key_name', p_key_name));
  return v_id;
end;
$$;

create or replace function public.svc_get_integration_credentials(p_integration_id uuid)
returns table (key_name text, secret_cipher text)
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select c.key_name, c.secret_cipher
    from private.api_provider_credentials c
   where c.integration_id = p_integration_id;
$$;

create or replace function public.admin_list_integration_credential_keys(p_integration_id uuid)
returns table (id uuid, key_name text, created_at timestamptz, rotated_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
begin
  if not public.has_admin_permission('integrations') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select c.id, c.key_name, c.created_at, c.rotated_at
      from private.api_provider_credentials c
     where c.integration_id = p_integration_id
     order by c.key_name;
end;
$$;

create or replace function public.admin_delete_integration_credential(p_credential_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('integrations');
begin
  delete from private.api_provider_credentials where id = p_credential_id;
  perform private.log_audit('integration_credential_delete', 'credential', p_credential_id::text, '{}'::jsonb);
end;
$$;

-- 4. Operaciones complementarias de Stock Streaming y Costos
create or replace function public.admin_delete_stock_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('stock');
begin
  delete from private.stock_streaming_items where id = p_item_id and status <> 'assigned';
  perform private.log_audit('stock_item_delete', 'stock_item', p_item_id::text, '{}'::jsonb);
end;
$$;

create or replace function public.admin_delete_stock_batch(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('stock');
begin
  if exists (select 1 from private.stock_streaming_items where batch_id = p_batch_id) then
    raise exception 'BATCH_NOT_EMPTY';
  end if;
  delete from private.stock_batches where id = p_batch_id;
  perform private.log_audit('stock_batch_delete', 'stock_batch', p_batch_id::text, '{}'::jsonb);
end;
$$;

create or replace function public.admin_get_item_costs(p_item_ids uuid[])
returns table (item_id uuid, cost_usd numeric)
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
begin
  if not public.has_admin_permission('catalog') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select c.item_id, c.cost_usd
      from private.catalog_item_costs c
     where c.item_id = any(p_item_ids);
end;
$$;

-- Permisos estrictos
revoke execute on function public.svc_is_binance_tx_redeemed(text) from public, anon, authenticated;
revoke execute on function public.svc_upsert_integration_credential(uuid, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.svc_get_integration_credentials(uuid) from public, anon, authenticated;
revoke execute on function public.admin_binance_bot_stats(integer) from public, anon;
revoke execute on function public.admin_list_integration_credential_keys(uuid) from public, anon;
revoke execute on function public.admin_delete_integration_credential(uuid) from public, anon;
revoke execute on function public.admin_delete_stock_item(uuid) from public, anon;
revoke execute on function public.admin_delete_stock_batch(uuid) from public, anon;
revoke execute on function public.admin_get_item_costs(uuid[]) from public, anon;

grant execute on function public.admin_binance_bot_stats(integer) to authenticated, service_role;
grant execute on function public.admin_list_integration_credential_keys(uuid) to authenticated, service_role;
grant execute on function public.admin_delete_integration_credential(uuid) to authenticated, service_role;
grant execute on function public.admin_delete_stock_item(uuid) to authenticated, service_role;
grant execute on function public.admin_delete_stock_batch(uuid) to authenticated, service_role;
grant execute on function public.admin_get_item_costs(uuid[]) to authenticated, service_role;

grant execute on function public.svc_is_binance_tx_redeemed(text) to service_role;
grant execute on function public.svc_upsert_integration_credential(uuid, text, text, uuid) to service_role;
grant execute on function public.svc_get_integration_credentials(uuid) to service_role;
