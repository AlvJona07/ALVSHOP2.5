-- =============================================================================
-- ALV SHOP v2.5 · Bóveda y Bot Canjeador de PINes (redeempins.com) + Logs en Vivo
-- =============================================================================

-- 1. Ampliar private.order_internal_pins con intentos, último error y estados completos
alter table private.order_internal_pins
  add column if not exists attempts   integer not null default 0,
  add column if not exists last_error text,
  add column if not exists updated_at timestamptz not null default now();

-- Actualizar constraint de estado si existiera
do $$
declare
  v_con text;
begin
  select conname into v_con
    from pg_constraint
   where conrelid = 'private.order_internal_pins'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%redemption_status%'
   limit 1;
  if v_con is not null then
    execute format('alter table private.order_internal_pins drop constraint %I', v_con);
  end if;
  alter table private.order_internal_pins
    add constraint order_internal_pins_status_chk
    check (redemption_status in ('pending', 'redeeming', 'redeemed', 'failed', 'manual_required'));
end $$;

-- 2. Configuración del Bot de Pines (Interruptor Maestro + URL de Worker)
create table if not exists public.pin_bot_settings (
  id                  smallint primary key default 1 check (id = 1),
  auto_redeem_enabled boolean not null default true,
  worker_url          text,
  updated_at          timestamptz not null default now()
);

insert into public.pin_bot_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.pin_bot_settings enable row level security;

drop policy if exists pin_bot_settings_admin_all on public.pin_bot_settings;
create policy pin_bot_settings_admin_all
  on public.pin_bot_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update on public.pin_bot_settings to authenticated;

-- 3. Tabla de Logs en Vivo traducidos para el Administrador
create table if not exists public.bot_live_logs (
  id         uuid primary key default gen_random_uuid(),
  source     text not null default 'pin_bot' check (source in ('pin_bot', 'supplier_dispatch', 'binance_bot')),
  level      text not null default 'info' check (level in ('info', 'success', 'warning', 'error')),
  order_id   uuid references public.orders(id) on delete set null,
  order_code text,
  pin_id     uuid,
  player_id  text,
  title      text not null,
  message    text not null,
  raw_detail text,
  created_at timestamptz not null default now()
);

create index if not exists idx_bot_live_logs_created on public.bot_live_logs(created_at desc);
create index if not exists idx_bot_live_logs_source on public.bot_live_logs(source, created_at desc);

alter table public.bot_live_logs enable row level security;

drop policy if exists bot_live_logs_admin_read on public.bot_live_logs;
create policy bot_live_logs_admin_read
  on public.bot_live_logs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert on public.bot_live_logs to authenticated;

-- 4. RPCs administrativas para gestionar la bóveda de PINes (sin exponer nunca el PIN a clientes)
create or replace function public.admin_list_internal_pins(p_status text default null)
returns table (
  id                  uuid,
  order_id            uuid,
  order_code          text,
  provider            text,
  external_product_id text,
  player_id           text,
  provider_order_ref  text,
  redemption_status   text,
  redeemed_note       text,
  last_error          text,
  attempts            integer,
  redeemed_at         timestamptz,
  created_at          timestamptz,
  updated_at          timestamptz
)
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.require_permission('orders');
  return query
  select p.id, p.order_id, p.order_code, p.provider, p.external_product_id,
         p.player_id, p.provider_order_ref, p.redemption_status, p.redeemed_note,
         p.last_error, p.attempts, p.redeemed_at, p.created_at, p.updated_at
    from private.order_internal_pins p
   where (p_status is null or p_status = '' or p.redemption_status = p_status)
   order by p.created_at desc
   limit 150;
end;
$$;

create or replace function public.admin_update_pin_status(
  p_pin_id         uuid,
  p_status         text,
  p_player_id      text default null,
  p_note           text default null,
  p_complete_order boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('orders');
  v_row   private.order_internal_pins%rowtype;
  v_order public.orders%rowtype;
begin
  if p_status not in ('pending', 'redeeming', 'redeemed', 'failed', 'manual_required') then
    raise exception 'INVALID_STATUS';
  end if;

  select * into v_row from private.order_internal_pins where id = p_pin_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  update private.order_internal_pins
     set redemption_status = p_status,
         player_id = coalesce(nullif(btrim(p_player_id), ''), player_id),
         redeemed_note = coalesce(nullif(btrim(p_note), ''), redeemed_note),
         last_error = case when p_status in ('redeemed', 'pending') then null else coalesce(nullif(btrim(p_note), ''), last_error) end,
         redeemed_at = case when p_status = 'redeemed' then coalesce(redeemed_at, now()) else null end,
         updated_at = now()
   where id = p_pin_id
   returning * into v_row;

  if p_complete_order and p_status = 'redeemed' and v_row.order_id is not null then
    update public.orders
       set status = 'completed',
           completed_at = coalesce(completed_at, now()),
           delivery_message = coalesce(nullif(btrim(delivery_message), ''), 'Recarga acreditada exitosamente en tu cuenta.'),
           processed_by = coalesce(processed_by, v_admin)
     where id = v_row.order_id
     returning * into v_order;
  end if;

  perform private.log_audit(
    'pin_status_update',
    'order_internal_pin',
    p_pin_id::text,
    jsonb_build_object(
      'order_code', v_row.order_code,
      'status', p_status,
      'player_id', v_row.player_id,
      'complete_order', p_complete_order
    )
  );

  return jsonb_build_object(
    'pin_id', v_row.id,
    'order_id', v_row.order_id,
    'order_code', v_row.order_code,
    'status', v_row.redemption_status,
    'player_id', v_row.player_id,
    'user_id', v_order.user_id
  );
end;
$$;

create or replace function public.admin_reveal_internal_pin(p_pin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin uuid := private.require_permission('orders');
  v_row   private.order_internal_pins%rowtype;
begin
  select * into v_row from private.order_internal_pins where id = p_pin_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  perform private.log_audit(
    'pin_revealed',
    'order_internal_pin',
    p_pin_id::text,
    jsonb_build_object('order_code', v_row.order_code, 'revealed_by', v_admin)
  );

  return jsonb_build_object(
    'pin_id', v_row.id,
    'order_code', v_row.order_code,
    'player_id', v_row.player_id,
    'pin_cipher', v_row.pin_cipher
  );
end;
$$;

-- 5. RPCs de servicio (service_role) para el Worker Canjeador de redeempins.com
create or replace function public.svc_claim_pending_pins(p_limit integer default 5)
returns table (
  id         uuid,
  order_id   uuid,
  order_code text,
  player_id  text,
  pin_cipher text,
  attempts   integer
)
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  return query
  with picked as (
    select p.id
      from private.order_internal_pins p
     where p.redemption_status = 'pending'
     order by p.created_at asc
     limit greatest(1, least(coalesce(p_limit, 5), 20))
     for update skip locked
  )
  update private.order_internal_pins t
     set redemption_status = 'redeeming',
         attempts = t.attempts + 1,
         updated_at = now()
    from picked
   where t.id = picked.id
  returning t.id, t.order_id, t.order_code, t.player_id, t.pin_cipher, t.attempts;
end;
$$;

create or replace function public.svc_report_pin_result(
  p_pin_id         uuid,
  p_status         text,
  p_note           text default null,
  p_complete_order boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_row   private.order_internal_pins%rowtype;
  v_order public.orders%rowtype;
begin
  if p_status not in ('redeemed', 'failed', 'manual_required', 'pending') then
    raise exception 'INVALID_STATUS';
  end if;

  update private.order_internal_pins
     set redemption_status = p_status,
         redeemed_note = coalesce(nullif(btrim(p_note), ''), redeemed_note),
         last_error = case when p_status = 'redeemed' then null else nullif(btrim(p_note), '') end,
         redeemed_at = case when p_status = 'redeemed' then now() else redeemed_at end,
         updated_at = now()
   where id = p_pin_id
   returning * into v_row;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if p_complete_order and p_status = 'redeemed' and v_row.order_id is not null then
    update public.orders
       set status = 'completed',
           completed_at = now(),
           delivery_message = 'Recarga canjeada y acreditada automáticamente en tu cuenta.'
     where id = v_row.order_id
     returning * into v_order;
  elsif v_row.order_id is not null then
    select * into v_order from public.orders where id = v_row.order_id;
  end if;

  return jsonb_build_object(
    'pin_id', v_row.id,
    'order_id', v_row.order_id,
    'order_code', v_row.order_code,
    'player_id', v_row.player_id,
    'status', v_row.redemption_status,
    'user_id', v_order.user_id,
    'item_id', v_order.item_id,
    'net_paid_amount', v_order.net_paid_amount
  );
end;
$$;

grant execute on function public.admin_list_internal_pins(text) to authenticated;
grant execute on function public.admin_update_pin_status(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.admin_reveal_internal_pin(uuid) to authenticated;

revoke all on function public.svc_claim_pending_pins(integer) from public, anon, authenticated;
grant execute on function public.svc_claim_pending_pins(integer) to service_role;

revoke all on function public.svc_report_pin_result(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.svc_report_pin_result(uuid, text, text, boolean) to service_role;
