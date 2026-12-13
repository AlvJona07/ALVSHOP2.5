-- =====================================================================
-- ALV SHOP v2 · 0006 · Escrituras administrativas con RLS (doble
-- verificación), auditoría automática, permisos de ejecución, cron y semilla
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Políticas de escritura para administradores con permiso explícito
-- ---------------------------------------------------------------------
create policy catalog_admin_write on public.catalog_items for all to authenticated
  using (public.has_admin_permission('catalog')) with check (public.has_admin_permission('catalog'));
create policy catalog_prices_admin_write on public.catalog_prices for all to authenticated
  using (public.has_admin_permission('catalog')) with check (public.has_admin_permission('catalog'));
create policy catalog_fields_admin_write on public.catalog_custom_fields for all to authenticated
  using (public.has_admin_permission('catalog')) with check (public.has_admin_permission('catalog'));
create policy likes_packages_admin_write on public.likes_packages for all to authenticated
  using (public.has_admin_permission('catalog')) with check (public.has_admin_permission('catalog'));
create policy currencies_admin_write on public.currencies for all to authenticated
  using (public.has_admin_permission('finance')) with check (public.has_admin_permission('finance'));
create policy payment_methods_admin_write on public.payment_methods for all to authenticated
  using (public.has_admin_permission('finance')) with check (public.has_admin_permission('finance'));
create policy branding_admin_write on public.branding_settings for update to authenticated
  using (public.has_admin_permission('branding')) with check (public.has_admin_permission('branding'));
create policy social_admin_write on public.social_links for all to authenticated
  using (public.has_admin_permission('social')) with check (public.has_admin_permission('social'));
create policy coupons_admin_write on public.coupons for all to authenticated
  using (public.has_admin_permission('coupons')) with check (public.has_admin_permission('coupons'));
create policy integrations_admin_write on public.external_integrations for all to authenticated
  using (public.has_admin_permission('integrations')) with check (public.has_admin_permission('integrations'));
create policy payment_links_admin_write on public.payment_links_pool for all to authenticated
  using (public.has_admin_permission('payment_links')) with check (public.has_admin_permission('payment_links'));
create policy stories_admin_write on public.stories for all to authenticated
  using (public.has_admin_permission('feed')) with check (public.has_admin_permission('feed') and author_id = auth.uid());

grant insert, update, delete on public.catalog_items, public.catalog_prices, public.catalog_custom_fields,
  public.likes_packages, public.currencies, public.payment_methods, public.social_links, public.coupons,
  public.external_integrations, public.payment_links_pool, public.stories
  to authenticated;
grant update on public.branding_settings to authenticated;

-- ---------------------------------------------------------------------
-- 2. Auditoría automática de cambios administrativos de configuración
-- ---------------------------------------------------------------------
create or replace function private.audit_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into private.audit_logs(actor_id, action, target_type, target_id, details)
  values (auth.uid(), tg_table_name || '_' || lower(tg_op), tg_table_name,
          coalesce(v_row->>'id', v_row->>'item_id', v_row->>'code'),
          case when tg_table_name in ('external_integrations') then '{}'::jsonb
               else jsonb_build_object('row', v_row - 'account_details') end);
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['catalog_items', 'catalog_prices', 'catalog_custom_fields', 'likes_packages',
                           'currencies', 'payment_methods', 'branding_settings', 'social_links', 'coupons',
                           'external_integrations', 'payment_links_pool', 'stories'] loop
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function private.audit_admin_change()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. Permisos de ejecución de funciones (todo revocado, luego mínimo)
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

-- Utilidades usadas por RLS / CHECK / UI pública
grant execute on function public.word_count(text) to anon, authenticated;
grant execute on function public.effective_rank(public.customer_rank, public.customer_rank, timestamptz) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_main_admin() to anon, authenticated;
grant execute on function public.has_admin_permission(text) to anon, authenticated;
grant execute on function public.current_rank() to anon, authenticated;
grant execute on function public.can_access_topic(text) to authenticated;
grant execute on function public.catalog_item_meta(uuid[]) to anon, authenticated;
grant execute on function public.is_nickname_available(text) to anon, authenticated;

-- Operaciones de usuario autenticado
grant execute on function public.create_order(uuid, integer, text, public.payment_kind, uuid, text, jsonb, text, text) to authenticated;
grant execute on function public.request_topup(uuid, numeric, text, text) to authenticated;
grant execute on function public.redeem_code(text) to authenticated;
grant execute on function public.create_support_ticket(text, text, text, text) to authenticated;
grant execute on function public.send_support_message(uuid, text) to authenticated;
grant execute on function public.mark_ticket_read(uuid) to authenticated;
grant execute on function public.share_order_success(uuid, text) to authenticated;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- Operaciones administrativas (autorizan internamente por permiso)
grant execute on function public.admin_update_order_status(uuid, public.order_status, text, text) to authenticated;
grant execute on function public.admin_refund_order(uuid, numeric, text) to authenticated;
grant execute on function public.admin_review_topup(uuid, boolean, text) to authenticated;
grant execute on function public.admin_adjust_balance(uuid, numeric, text) to authenticated;
grant execute on function public.admin_update_user(uuid, text, text, text, text, smallint, text) to authenticated;
grant execute on function public.admin_set_user_rank(uuid, public.customer_rank, timestamptz) to authenticated;
grant execute on function public.admin_set_user_role(uuid, public.user_role, jsonb) to authenticated;
grant execute on function public.admin_set_user_suspended(uuid, boolean, text) to authenticated;
grant execute on function public.admin_close_ticket(uuid, boolean) to authenticated;
grant execute on function public.admin_moderate_post(uuid, boolean, text) to authenticated;
grant execute on function public.admin_create_post(text, text, uuid) to authenticated;
grant execute on function public.admin_list_stock_batches() to authenticated;
grant execute on function public.admin_upsert_stock_batch(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.admin_add_stock_items(uuid, jsonb) to authenticated;
grant execute on function public.admin_list_stock_items(uuid, public.stock_status, integer, integer) to authenticated;
grant execute on function public.admin_set_stock_item_status(uuid, public.stock_status) to authenticated;
grant execute on function public.admin_set_item_cost(uuid, numeric) to authenticated;
grant execute on function public.admin_dashboard_stats(timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_list_audit_logs(integer, integer) to authenticated;

-- Solo servidor (service_role): svc_*, resolución de login y mantenimiento
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;

-- ---------------------------------------------------------------------
-- 4. Reversión programada de rangos (si pg_cron está disponible)
-- ---------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('alv_revert_expired_ranks', '*/10 * * * *', 'select public.revert_expired_ranks()');
  perform cron.schedule('alv_expire_stories', '0 * * * *',
    'delete from public.stories where expires_at < now() - interval ''7 days''');
exception when others then
  raise notice 'pg_cron no disponible: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------
-- 5. Datos semilla
-- ---------------------------------------------------------------------
insert into public.branding_settings(id) values (1) on conflict (id) do nothing;

insert into public.currencies(code, name, symbol, rate_to_usd, decimals, sort_order) values
  ('USD',  'Dólar estadounidense', '$',   1,       2, 0),
  ('USDT', 'Tether (Binance)',     '₮',   1,       2, 1),
  ('VES',  'Bolívar venezolano',   'Bs.', 100,     2, 2),
  ('MXN',  'Peso mexicano',        '$',   18.5,    2, 3),
  ('COP',  'Peso colombiano',      '$',   4000,    0, 4),
  ('GTQ',  'Quetzal guatemalteco', 'Q',   7.75,    2, 5)
on conflict (code) do nothing;

insert into public.payment_methods(name, kind, currency_code, instructions, binance_pay_id, binance_email,
                                   auto_verify, sort_order)
values ('Binance Pay', 'binance_pay', 'USDT',
        'Envía el monto exacto en USDT al Pay ID indicado y pega el Transaction ID o sube tu captura.',
        '000000000', 'pagos@alvshop.com', true, 0);

insert into public.payment_methods(name, kind, currency_code, instructions, account_details, sort_order)
values ('Pago Móvil', 'manual', 'VES',
        'Realiza el pago móvil y adjunta la referencia o captura del comprobante.',
        '{"Banco": "0102 - Banco de Venezuela", "Teléfono": "0414-0000000", "Cédula": "V-00000000"}'::jsonb, 1);

insert into public.likes_packages(name, likes_amount, price_usd, sort_order) values
  ('Básico',    100,  0.50, 0),
  ('Popular',   500,  2.00, 1),
  ('Pro',      1000,  3.50, 2),
  ('Leyenda',  5000, 15.00, 3);

-- Catálogo de ejemplo (editable desde el panel)
do $$
declare
  v_ff uuid; v_st uuid; v_nf uuid; v_gc uuid; v_batch uuid; v_item uuid;
  r record;
begin
  insert into public.catalog_items(level, name, slug, description, has_children, is_featured, sort_order)
  values ('category', 'Free Fire', 'free-fire', 'Diamantes y membresías al instante con tu ID.', true, true, 0)
  returning id into v_ff;
  insert into public.catalog_items(level, name, slug, description, has_children, is_featured, sort_order)
  values ('category', 'Streaming', 'streaming', 'Perfiles y cuentas premium con garantía.', true, true, 1)
  returning id into v_st;
  insert into public.catalog_items(level, name, slug, description, has_children, is_featured, sort_order)
  values ('category', 'Gift Cards', 'gift-cards', 'Tarjetas de regalo digitales.', true, true, 2)
  returning id into v_gc;

  insert into private.stock_batches(name, service, description)
  values ('Netflix 1 Perfil', 'Netflix', 'Perfiles individuales 30 días') returning id into v_batch;

  insert into public.catalog_items(parent_id, level, name, slug, has_children, sort_order)
  values (v_st, 'subcategory', 'Netflix', 'netflix', true, 0) returning id into v_nf;

  for r in select * from (values
      (v_ff, 'subcategory'::public.catalog_level, '100 Diamantes',   '100-diamantes',   0.99::numeric, null::uuid, 0),
      (v_ff, 'subcategory'::public.catalog_level, '310 Diamantes',   '310-diamantes',   2.99, null, 1),
      (v_ff, 'subcategory'::public.catalog_level, '520 Diamantes',   '520-diamantes',   4.99, null, 2),
      (v_ff, 'subcategory'::public.catalog_level, 'Tarjeta Semanal', 'tarjeta-semanal', 1.99, null, 3),
      (v_nf, 'product'::public.catalog_level,     'Netflix 1 Perfil (30 días)', 'netflix-1-perfil', 3.50, v_batch, 0),
      (v_gc, 'subcategory'::public.catalog_level, 'Google Play 10 USD', 'google-play-10', 10.50, null, 0),
      (v_gc, 'subcategory'::public.catalog_level, 'PlayStation 10 USD', 'psn-10', 10.75, null, 1)
    ) as t(parent, lvl, name, slug, price, batch, sort) loop
    insert into public.catalog_items(parent_id, level, name, slug, has_children, stock_batch_id, sort_order)
    values (r.parent, r.lvl, r.name, r.slug, false, r.batch, r.sort) returning id into v_item;

    insert into public.catalog_prices(item_id, rank, price_usd)
    select v_item, m.rank, round(r.price * m.factor, 2)
      from (values ('cliente_g4'::public.customer_rank, 1.00), ('cliente_g3', 0.98), ('cliente_g2', 0.96),
                   ('cliente_g1', 0.94), ('cliente_especial', 0.92), ('revendedor_g4', 0.90),
                   ('revendedor_g3', 0.88), ('revendedor_g2', 0.86), ('revendedor_g1', 0.84),
                   ('revendedor_especial', 0.82)) as m(rank, factor);

    if r.parent = v_ff then
      insert into public.catalog_custom_fields(item_id, label, field_key, field_type, validation,
                                               max_length, placeholder, use_player_validator)
      values (v_item, 'ID de jugador', 'player_id', 'player_id', 'numbers', 20, 'Ej: 123456789', true);
    elsif r.parent = v_nf then
      insert into public.catalog_custom_fields(item_id, label, field_key, field_type, validation, max_length, placeholder, is_required)
      values (v_item, 'Correo de contacto', 'contact_email', 'email', 'email', 100, 'tu@correo.com', false);
    end if;
  end loop;
end $$;
