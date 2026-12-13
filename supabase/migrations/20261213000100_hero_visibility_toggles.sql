-- =====================================================================
-- 14. Opcionales en Branding para mostrar/ocultar insignia superior
--     y los 3 distintivos informativos del Hero (desactivados por defecto)
-- =====================================================================

alter table public.branding_settings
  add column if not exists show_hero_badge boolean not null default false,
  add column if not exists show_hero_highlights boolean not null default false;

update public.branding_settings
   set show_hero_badge = false,
       show_hero_highlights = false
 where id = 1;
