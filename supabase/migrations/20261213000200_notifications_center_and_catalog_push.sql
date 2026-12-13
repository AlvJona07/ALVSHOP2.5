-- =============================================================================
-- ALV SHOP v2.5 · Centro Global de Notificaciones Push + Vinculación por Catálogo
-- =============================================================================

-- 1. Configuración global de notificaciones (editable desde 5.15 Notificaciones)
create table if not exists public.notification_settings (
  id                     smallint primary key default 1 check (id = 1),
  push_enabled           boolean not null default true,
  prompt_users_enabled   boolean not null default true,
  events_config          jsonb not null default '{
    "order_created": {
      "enabled": true,
      "title": "Pedido Nuevo · {pedido}",
      "body": "Nueva orden {pedido} de {producto} pendiente por verificación."
    },
    "order_paid": {
      "enabled": true,
      "title": "Pago Confirmado · {pedido}",
      "body": "Tu pago de {producto} fue verificado y el pedido pasó a Procesando."
    },
    "order_completed": {
      "enabled": true,
      "title": "¡Pedido {pedido} Completado!",
      "body": "Tu compra de {producto} fue entregada exitosamente."
    },
    "order_rejected": {
      "enabled": true,
      "title": "Pedido {pedido} Rechazado",
      "body": "Tu pedido {pedido} fue rechazado. Revisa los detalles o contacta soporte."
    },
    "topup_created": {
      "enabled": true,
      "title": "Nueva Solicitud de Recarga",
      "body": "Un cliente envió un comprobante manual de recarga para verificación."
    },
    "topup_approved": {
      "enabled": true,
      "title": "Recarga de Saldo Acreditada",
      "body": "Tu recarga de saldo fue acreditada a tu billetera ALV SHOP."
    },
    "support_new_ticket": {
      "enabled": true,
      "title": "Nuevo Ticket de Soporte #{ticket}",
      "body": "Motivo: {motivo}"
    },
    "support_reply_user": {
      "enabled": true,
      "title": "Soporte ALV SHOP respondió",
      "body": "{mensaje}"
    },
    "support_reply_admin": {
      "enabled": true,
      "title": "Nuevo mensaje en Ticket #{ticket}",
      "body": "{mensaje}"
    },
    "feed_new_post": {
      "enabled": true,
      "title": "Nueva Publicación en Feed",
      "body": "Hay contenido pendiente en la cola de moderación."
    },
    "feed_like": {
      "enabled": true,
      "title": "Nuevo Me Gusta en Feed",
      "body": "Actividad social registrada en la comunidad."
    },
    "feed_comment": {
      "enabled": true,
      "title": "Nuevo Comentario en Feed",
      "body": "Nuevo comentario publicado en la comunidad."
    }
  }'::jsonb,
  updated_at             timestamptz not null default now()
);

insert into public.notification_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.notification_settings enable row level security;

drop policy if exists notif_settings_read on public.notification_settings;
create policy notif_settings_read
  on public.notification_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists notif_settings_admin_write on public.notification_settings;
create policy notif_settings_admin_write
  on public.notification_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.notification_settings to anon, authenticated;
grant insert, update on public.notification_settings to authenticated;

-- 2. Campos de notificación vinculada a cada producto / subproducto del catálogo
alter table public.catalog_items
  add column if not exists push_enabled boolean not null default true,
  add column if not exists push_trigger text not null default 'completed',
  add column if not exists push_title   text,
  add column if not exists push_body    text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'catalog_items_push_trigger_chk'
  ) then
    alter table public.catalog_items
      add constraint catalog_items_push_trigger_chk
      check (push_trigger in ('paid', 'completed', 'both'));
  end if;
end $$;

-- Pre-llenar valores por defecto en productos/subproductos vendibles existentes que aún no tengan texto
update public.catalog_items
   set push_title = coalesce(nullif(btrim(push_title), ''), '¡Tu compra de {producto} está lista!'),
       push_body  = coalesce(nullif(btrim(push_body), ''),  'Pedido {pedido}: {producto} fue procesado con éxito en ALV SHOP.')
 where has_children = false
   and level in ('product', 'subproduct')
   and (push_title is null or push_body is null);

-- 3. Historial de avisos masivos (Broadcasts) enviados desde el Panel Admin
create table if not exists public.push_broadcast_logs (
  id              uuid primary key default gen_random_uuid(),
  sent_by         uuid references public.profiles(id) on delete set null,
  audience        text not null default 'all',
  catalog_item_id uuid references public.catalog_items(id) on delete set null,
  title           text not null,
  body            text not null,
  url             text,
  total_devices   integer not null default 0,
  sent_count      integer not null default 0,
  failed_count    integer not null default 0,
  created_at      timestamptz not null default now()
);

alter table public.push_broadcast_logs enable row level security;

drop policy if exists push_broadcast_admin_all on public.push_broadcast_logs;
create policy push_broadcast_admin_all
  on public.push_broadcast_logs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert on public.push_broadcast_logs to authenticated;

-- 4. Permitir que invitados en soporte (sesión anónima autenticada) también puedan recibir notificaciones de respuesta
-- (La tabla push_subscriptions ya permite insert/select/delete para role authenticated donde user_id = auth.uid()).
