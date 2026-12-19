-- Sistema de Avisos Flotantes, Mantenimiento por Categoría y Modal de Canal de WhatsApp
CREATE TABLE IF NOT EXISTS public.store_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'maintenance' CHECK (kind IN ('maintenance', 'whatsapp_channel')),
  target_scope text NOT NULL DEFAULT 'home',
  target_label text NOT NULL DEFAULT 'Inicio',
  is_active boolean NOT NULL DEFAULT false,
  pause_purchases boolean NOT NULL DEFAULT false,
  title text NOT NULL,
  subtitle text,
  message text NOT NULL,
  active_services_note text,
  cta_primary_text text NOT NULL DEFAULT 'ENTENDIDO / SEGUIR EN LA TIENDA',
  cta_primary_url text,
  cta_secondary_text text,
  whatsapp_url text,
  icon_type text NOT NULL DEFAULT 'warning' CHECK (icon_type IN ('warning', 'diamond', 'gift', 'flame', 'whatsapp')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_store_announcements_active
  ON public.store_announcements (is_active, kind, target_scope);

ALTER TABLE public.store_announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active announcements" ON public.store_announcements;
CREATE POLICY "Public read active announcements"
  ON public.store_announcements
  FOR SELECT
  USING (is_active = true);

-- Plantillas iniciales listas para activar con 1 clic (todas inactivas por defecto)
INSERT INTO public.store_announcements (
  kind, target_scope, target_label, is_active, pause_purchases,
  title, subtitle, message, active_services_note,
  cta_primary_text, cta_primary_url, cta_secondary_text, icon_type, sort_order
)
SELECT
  'whatsapp_channel', 'home', 'Página Principal (Bienvenida Canal WhatsApp)', false, false,
  '¡ÚNETE A NUESTRO CANAL DE WHATSAPP! 📢',
  NULL,
  'Entérate antes que nadie de ofertas relámpago, reposición de stock, avisos de mantenimiento y sorteos exclusivos de AlvShop. ¡La comunidad más activa! ⚡',
  NULL,
  'UNIRME AL CANAL DE WHATSAPP →',
  '',
  'Seguir en la tienda / Ver productos',
  'whatsapp',
  0
WHERE NOT EXISTS (
  SELECT 1 FROM public.store_announcements WHERE kind = 'whatsapp_channel'
);

INSERT INTO public.store_announcements (
  kind, target_scope, target_label, is_active, pause_purchases,
  title, subtitle, message, active_services_note,
  cta_primary_text, icon_type, sort_order
)
SELECT
  'maintenance', 'ff_gifts', 'Free Fire > Pases, Cajas y Fragmentos', false, true,
  'AVISO: PASES, CAJAS Y FRAGMENTOS',
  'Servicio Temporalmente Suspendido',
  'Debido a mantenimiento del proveedor, los pases, cajas, regalos y fragmentos por ID no tienen stock por el momento. Estamos trabajando para reanudarlos pronto. 🛠️',
  '💎 Diamantes y Likes siguen activos con normalidad.',
  'ENTENDIDO / SEGUIR NAVEGANDO',
  'gift',
  1
WHERE NOT EXISTS (
  SELECT 1 FROM public.store_announcements WHERE kind = 'maintenance' AND target_scope = 'ff_gifts'
);

INSERT INTO public.store_announcements (
  kind, target_scope, target_label, is_active, pause_purchases,
  title, subtitle, message, active_services_note,
  cta_primary_text, icon_type, sort_order
)
SELECT
  'maintenance', 'likes', 'Likes Free Fire > Todos los paquetes', false, true,
  'AVISO: LIKES FREE FIRE',
  'Mantenimiento de Servidor de Likes',
  'El proveedor de Likes para Free Fire está realizando un mantenimiento técnico en el servidor. Los pedidos de Likes están suspendidos hasta nuevo aviso. 🛠️',
  '💎 Diamantes, Pases y Cajas funcionan al 100%.',
  'ENTENDIDO / SEGUIR EN LA TIENDA',
  'flame',
  2
WHERE NOT EXISTS (
  SELECT 1 FROM public.store_announcements WHERE kind = 'maintenance' AND target_scope = 'likes'
);

INSERT INTO public.store_announcements (
  kind, target_scope, target_label, is_active, pause_purchases,
  title, subtitle, message, active_services_note,
  cta_primary_text, icon_type, sort_order
)
SELECT
  'maintenance', 'diamonds', 'Free Fire > Diamantes por ID', false, true,
  'MANTENIMIENTO: DIAMANTES',
  'Recarga de Diamantes por ID en Pausa',
  'El proveedor de diamantes por ID se encuentra en mantenimiento temporal. Las recargas por ID no están disponibles en este momento. Volvemos pronto. 🛠️',
  '⭐ Cajas, Pases, Likes y Roblox siguen funcionando con normalidad.',
  'ENTENDIDO / VER OTROS PRODUCTOS',
  'diamond',
  3
WHERE NOT EXISTS (
  SELECT 1 FROM public.store_announcements WHERE kind = 'maintenance' AND target_scope = 'diamonds'
);
