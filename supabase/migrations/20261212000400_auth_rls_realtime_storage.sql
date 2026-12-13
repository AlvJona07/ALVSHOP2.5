-- =====================================================================
-- ALV SHOP v2 · 0004 · Funciones de autorización, alta de usuarios,
-- RLS estricto, permisos explícitos, Realtime privado y Storage
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Funciones de autorización (SECURITY DEFINER + search_path fijo)
-- ---------------------------------------------------------------------
create or replace function public.effective_rank(
  p_rank public.customer_rank, p_base public.customer_rank, p_expires timestamptz)
returns public.customer_rank
language sql
stable
set search_path = public, pg_temp
as $$
  select case when p_expires is null or p_expires > now() then p_rank else p_base end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('admin_principal', 'admin_secundario')
      and not is_suspended
  );
$$;

create or replace function public.is_main_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin_principal' and not is_suspended
  );
$$;

-- Permisos delegables: dashboard, orders, wallet, users, catalog, stock, finance,
-- branding, coupons, support, feed, social, integrations, payment_links
create or replace function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and not is_suspended
      and (role = 'admin_principal'
           or (role = 'admin_secundario' and admin_permissions ? p_permission))
  );
$$;

create or replace function public.current_rank()
returns public.customer_rank
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select public.effective_rank(rank, base_rank, rank_expires_at)
       from public.profiles where id = auth.uid()),
    'cliente_g4'::public.customer_rank);
$$;

-- Auditoría centralizada (solo invocable desde otras funciones definer)
create or replace function private.log_audit(
  p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = public, private, pg_temp
as $$
  insert into private.audit_logs(actor_id, action, target_type, target_id, details)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------
-- 2. Alta automática de perfil + billetera al registrarse
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_meta     jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name     text;
  v_nick     text;
  v_age      smallint;
  v_country  text;
  v_cc       text;
  v_phone    text;
  v_is_guest boolean := coalesce(new.is_anonymous, false);
begin
  v_name := left(btrim(coalesce(v_meta->>'full_name', '')), 120);
  if char_length(v_name) < 2 then
    v_name := case when v_is_guest then 'Invitado' else 'Usuario' end;
  end if;

  v_nick := nullif(btrim(coalesce(v_meta->>'nickname', '')), '');
  if v_nick is not null and (v_nick !~ '^[A-Za-z0-9_.]{3,24}$'
      or exists (select 1 from public.profiles where nickname = v_nick::extensions.citext)) then
    v_nick := null;
  end if;

  begin
    v_age := nullif(v_meta->>'age', '')::smallint;
    if v_age is not null and (v_age < 10 or v_age > 120) then v_age := null; end if;
  exception when others then v_age := null;
  end;

  v_country := upper(nullif(btrim(coalesce(v_meta->>'country', '')), ''));
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then v_country := null; end if;

  v_cc := coalesce(v_meta->>'whatsapp_country_code', '');
  if v_cc !~ '^(\+[0-9]{1,4})?$' then v_cc := ''; end if;
  v_phone := regexp_replace(coalesce(v_meta->>'whatsapp_number', ''), '[^0-9]', '', 'g');
  v_phone := left(v_phone, 15);

  insert into public.profiles(id, full_name, email, whatsapp_country_code, whatsapp_number,
                              country, nickname, age, is_guest)
  values (new.id, v_name,
          coalesce(new.email, 'guest-' || new.id::text || '@guest.alvshop.invalid'),
          v_cc, v_phone, v_country, v_nick, v_age, v_is_guest);

  if not v_is_guest then
    insert into public.wallets(user_id) values (new.id);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Mantener email sincronizado
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- Protección de perfil (anti mass-assignment también a nivel de motor)
create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  -- Solo el rol de servicio o un admin pueden alterar campos protegidos
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if new.role is distinct from old.role
    or new.rank is distinct from old.rank
    or new.base_rank is distinct from old.base_rank
    or new.rank_expires_at is distinct from old.rank_expires_at
    or new.admin_permissions is distinct from old.admin_permissions
    or new.is_suspended is distinct from old.is_suspended
    or new.email is distinct from old.email then
      raise exception 'Operación no permitida';
    end if;
    if old.nickname is not null and new.nickname is distinct from old.nickname then
      raise exception 'El nickname ya fue definido y no puede cambiarse';
    end if;
    if old.is_guest and new.nickname is not null then
      raise exception 'Operación no permitida';
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- Vista pública segura (solo columnas no sensibles, sin invitados)
create or replace view public.public_profiles
with (security_barrier = true) as
  select p.id,
         p.nickname,
         coalesce(p.nickname::text, split_part(p.full_name, ' ', 1)) as display_name,
         p.avatar_url,
         p.country,
         p.bio,
         public.effective_rank(p.rank, p.base_rank, p.rank_expires_at) as rank,
         case when p.rank_expires_at is not null and p.rank_expires_at > now()
              then p.rank_expires_at end as rank_expires_at,
         p.role,
         p.created_at
    from public.profiles p
   where not p.is_guest and not p.is_suspended;

-- ---------------------------------------------------------------------
-- 3. Políticas RLS (sin USING (true) en tablas sensibles)
-- ---------------------------------------------------------------------

-- profiles
create policy profiles_select_own   on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_select_admin on public.profiles for select to authenticated using (public.is_admin());
create policy profiles_update_own   on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- wallets / movimientos / recargas (solo lectura propia; mutaciones vía RPC)
create policy wallets_select_own   on public.wallets for select to authenticated using (user_id = auth.uid());
create policy wallets_select_admin on public.wallets for select to authenticated
  using (public.has_admin_permission('wallet') or public.has_admin_permission('users'));

create policy wtx_select_own   on public.wallet_transactions for select to authenticated using (user_id = auth.uid());
create policy wtx_select_admin on public.wallet_transactions for select to authenticated
  using (public.has_admin_permission('wallet') or public.has_admin_permission('users'));

create policy topups_select_own   on public.wallet_topup_requests for select to authenticated using (user_id = auth.uid());
create policy topups_select_admin on public.wallet_topup_requests for select to authenticated
  using (public.has_admin_permission('wallet'));

-- Datos de configuración pública (no sensibles)
create policy currencies_public on public.currencies for select to anon, authenticated
  using (is_active or public.is_admin());
create policy payment_methods_public on public.payment_methods for select to anon, authenticated
  using (is_active or public.is_admin());
create policy branding_public on public.branding_settings for select to anon, authenticated using (id = 1);
create policy social_public on public.social_links for select to anon, authenticated
  using (is_active or public.is_admin());
create policy likes_packages_public on public.likes_packages for select to anon, authenticated
  using (is_active or public.is_admin());

-- Catálogo
create policy catalog_public on public.catalog_items for select to anon, authenticated
  using (is_active or public.has_admin_permission('catalog'));
-- Cada visitante solo ve la fila de precio de SU grado vigente (admins ven todas)
create policy catalog_prices_own_rank on public.catalog_prices for select to anon, authenticated
  using (rank = public.current_rank() or public.has_admin_permission('catalog'));
create policy catalog_fields_public on public.catalog_custom_fields for select to anon, authenticated
  using (exists (select 1 from public.catalog_items c where c.id = item_id
                 and (c.is_active or public.has_admin_permission('catalog'))));

-- Cupones: invisibles para clientes (anti-enumeración); canje vía RPC
create policy coupons_admin on public.coupons for select to authenticated
  using (public.has_admin_permission('coupons'));
create policy coupon_red_own on public.coupon_redemptions for select to authenticated
  using (user_id = auth.uid() or public.has_admin_permission('coupons'));

-- Pedidos
create policy orders_select_own   on public.orders for select to authenticated using (user_id = auth.uid());
create policy orders_select_admin on public.orders for select to authenticated
  using (public.has_admin_permission('orders'));

-- Historias
create policy stories_public on public.stories for select to anon, authenticated
  using (expires_at > now() or public.has_admin_permission('feed'));

-- Feed
create policy feed_select_public on public.feed_posts for select to anon, authenticated
  using (status = 'approved' or author_id = auth.uid() or public.has_admin_permission('feed'));
create policy feed_insert_own on public.feed_posts for insert to authenticated
  with check (author_id = auth.uid()
              and exists (select 1 from public.profiles p where p.id = auth.uid()
                          and p.nickname is not null and not p.is_guest and not p.is_suspended));
create policy feed_delete_own on public.feed_posts for delete to authenticated
  using (author_id = auth.uid() or public.has_admin_permission('feed'));

create policy likes_select on public.feed_likes for select to anon, authenticated
  using (exists (select 1 from public.feed_posts f where f.id = post_id and f.status = 'approved'));
create policy likes_insert_own on public.feed_likes for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.feed_posts f where f.id = post_id and f.status = 'approved')
              and exists (select 1 from public.profiles p where p.id = auth.uid() and not p.is_guest and not p.is_suspended));
create policy likes_delete_own on public.feed_likes for delete to authenticated using (user_id = auth.uid());

create policy comments_select on public.feed_comments for select to anon, authenticated
  using (exists (select 1 from public.feed_posts f where f.id = post_id
                 and (f.status = 'approved' or public.has_admin_permission('feed'))));
create policy comments_insert_own on public.feed_comments for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.feed_posts f where f.id = post_id and f.status = 'approved')
              and exists (select 1 from public.profiles p where p.id = auth.uid()
                          and p.nickname is not null and not p.is_guest and not p.is_suspended));
create policy comments_delete on public.feed_comments for delete to authenticated
  using (user_id = auth.uid() or public.has_admin_permission('feed'));

-- Soporte
create policy tickets_select on public.support_tickets for select to authenticated
  using (user_id = auth.uid() or public.has_admin_permission('support'));
create policy messages_select on public.support_messages for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id
                 and (t.user_id = auth.uid() or public.has_admin_permission('support'))));

-- Push / notificaciones
create policy push_select_own on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_insert_own on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy push_delete_own on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
create policy notif_select_own on public.notifications for select to authenticated using (user_id = auth.uid());

-- Administración pura
create policy integrations_admin on public.external_integrations for select to authenticated
  using (public.has_admin_permission('integrations'));
create policy payment_links_admin on public.payment_links_pool for select to authenticated
  using (public.has_admin_permission('payment_links'));

-- ---------------------------------------------------------------------
-- 4. Permisos explícitos (todo revocado, luego se otorga lo mínimo)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.currencies, public.payment_methods, public.branding_settings, public.social_links,
                public.catalog_items, public.catalog_prices, public.catalog_custom_fields,
                public.likes_packages, public.stories, public.feed_posts, public.feed_likes,
                public.feed_comments, public.public_profiles
  to anon, authenticated;

grant select on public.profiles, public.wallets, public.wallet_transactions, public.wallet_topup_requests,
                public.coupons, public.coupon_redemptions, public.orders, public.support_tickets,
                public.support_messages, public.push_subscriptions, public.notifications,
                public.external_integrations, public.payment_links_pool
  to authenticated;

-- Única mutación directa de perfil: columnas no sensibles
grant update (nickname, country, age, bio) on public.profiles to authenticated;

-- Interacciones sociales directas (validadas por RLS + triggers)
grant insert (author_id, image_url, caption) on public.feed_posts to authenticated;
grant delete on public.feed_posts to authenticated;
grant insert (post_id, user_id) on public.feed_likes to authenticated;
grant delete on public.feed_likes to authenticated;
grant insert (post_id, user_id, body) on public.feed_comments to authenticated;
grant delete on public.feed_comments to authenticated;
grant insert (user_id, endpoint, p256dh, auth, user_agent) on public.push_subscriptions to authenticated;
grant delete on public.push_subscriptions to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------
-- 5. Triggers sociales (estado forzado y contadores)
-- ---------------------------------------------------------------------
create or replace function public.feed_posts_before_insert()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.kind := 'user_post';
    new.status := 'pending';
    new.order_id := null;
    new.likes_count := 0;
    new.comments_count := 0;
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end;
$$;
create trigger trg_feed_before_insert before insert on public.feed_posts
  for each row execute function public.feed_posts_before_insert();

create or replace function public.feed_counters()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_table_name = 'feed_likes' then
    if tg_op = 'INSERT' then
      update public.feed_posts set likes_count = likes_count + 1 where id = new.post_id;
    else
      update public.feed_posts set likes_count = greatest(likes_count - 1, 0) where id = old.post_id;
    end if;
  else
    if tg_op = 'INSERT' then
      update public.feed_posts set comments_count = comments_count + 1 where id = new.post_id;
    else
      update public.feed_posts set comments_count = greatest(comments_count - 1, 0) where id = old.post_id;
    end if;
  end if;
  return null;
end;
$$;
create trigger trg_likes_counter after insert or delete on public.feed_likes
  for each row execute function public.feed_counters();
create trigger trg_comments_counter after insert or delete on public.feed_comments
  for each row execute function public.feed_counters();

-- ---------------------------------------------------------------------
-- 6. Realtime: canales privados autorizados (topic con UUID v4)
--    orders:user:<uuid> · wallet:user:<uuid> · notifications:user:<uuid>
--    support:ticket:<uuid> · admin:<area>
-- ---------------------------------------------------------------------
create or replace function public.can_access_topic(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_parts text[] := string_to_array(p_topic, ':');
begin
  if auth.uid() is null or array_length(v_parts, 1) is null then
    return false;
  end if;
  if v_parts[1] in ('orders', 'wallet', 'notifications') and v_parts[2] = 'user'
     and array_length(v_parts, 1) = 3 then
    return v_parts[3] = auth.uid()::text;
  end if;
  if v_parts[1] = 'support' and v_parts[2] = 'ticket' and array_length(v_parts, 1) = 3 then
    return exists (select 1 from public.support_tickets t
                    where t.id::text = v_parts[3]
                      and (t.user_id = auth.uid() or public.has_admin_permission('support')));
  end if;
  if v_parts[1] = 'admin' and array_length(v_parts, 1) = 2 then
    return public.has_admin_permission(v_parts[2]);
  end if;
  return false;
end;
$$;

create policy rt_private_read on realtime.messages for select to authenticated
  using (public.can_access_topic(realtime.topic()));
create policy rt_private_write on realtime.messages for insert to authenticated
  with check (public.can_access_topic(realtime.topic()) and realtime.topic() like 'support:ticket:%');

-- Emisor mínimo (solo IDs y estados, nunca datos sensibles)
create or replace function private.rt_emit(p_topic text, p_event text, p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform realtime.send(p_payload, p_event, p_topic, true);
exception when others then
  raise notice 'realtime.send falló: %', sqlerrm;
end;
$$;

create or replace function private.rt_orders()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.rt_emit('orders:user:' || new.user_id, 'order_changed',
                          jsonb_build_object('id', new.id, 'status', new.status));
  perform private.rt_emit('admin:orders', 'order_changed',
                          jsonb_build_object('id', new.id, 'status', new.status));
  return null;
end;
$$;
create trigger trg_rt_orders after insert or update of status on public.orders
  for each row execute function private.rt_orders();

create or replace function private.rt_wallet()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.rt_emit('wallet:user:' || new.user_id, 'wallet_changed',
                          jsonb_build_object('updated_at', now()));
  return null;
end;
$$;
create trigger trg_rt_wallet after update of balance on public.wallets
  for each row execute function private.rt_wallet();

create or replace function private.rt_topups()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.rt_emit('admin:wallet', 'topup_changed',
                          jsonb_build_object('id', new.id, 'status', new.status));
  perform private.rt_emit('wallet:user:' || new.user_id, 'topup_changed',
                          jsonb_build_object('id', new.id, 'status', new.status));
  return null;
end;
$$;
create trigger trg_rt_topups after insert or update of status on public.wallet_topup_requests
  for each row execute function private.rt_topups();

create or replace function private.rt_support()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.rt_emit('support:ticket:' || new.ticket_id, 'message',
                          jsonb_build_object('id', new.id, 'ticket_id', new.ticket_id));
  perform private.rt_emit('admin:support', 'message',
                          jsonb_build_object('ticket_id', new.ticket_id));
  return null;
end;
$$;
create trigger trg_rt_support after insert on public.support_messages
  for each row execute function private.rt_support();

create or replace function private.rt_notifications()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.rt_emit('notifications:user:' || new.user_id, 'notification',
                          jsonb_build_object('id', new.id));
  return null;
end;
$$;
create trigger trg_rt_notifications after insert on public.notifications
  for each row execute function private.rt_notifications();

create or replace function private.rt_feed()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.rt_emit('admin:feed', 'post_changed',
                          jsonb_build_object('id', new.id, 'status', new.status));
  return null;
end;
$$;
create trigger trg_rt_feed after insert or update of status on public.feed_posts
  for each row execute function private.rt_feed();

-- ---------------------------------------------------------------------
-- 7. Storage: bucket público (recursos aprobados) y privado (comprobantes)
--    Sin políticas de escritura para clientes: toda subida pasa por el
--    servidor (magic bytes + sharp + DOMPurify) con service_role.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('public-assets', 'public-assets', true, 5242880,
   array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
  ('private-receipts', 'private-receipts', false, 5242880,
   array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
