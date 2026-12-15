-- =============================================================================
-- ALV SHOP v2.5 · Ajustes A, B, C y D
-- - Mensaje de regalo configurable (Admin + Revendedores)
-- - Diseño de Likes (Filas / Columnas) + grupos en likes_packages
-- - Etiquetas/cápsulas personalizables en catalog_items (chip_style)
-- =============================================================================

alter table public.branding_settings
  add column if not exists default_gift_message        text default '',
  add column if not exists allow_reseller_gift_message boolean not null default true,
  add column if not exists likes_layout                text not null default 'grid';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'branding_settings_likes_layout_chk'
  ) then
    alter table public.branding_settings
      add constraint branding_settings_likes_layout_chk
      check (likes_layout in ('grid', 'row'));
  end if;
end $$;

alter table public.profiles
  add column if not exists default_gift_message text;

alter table public.likes_packages
  add column if not exists category_group text not null default 'Likes Básicos',
  add column if not exists subtitle       text;

alter table public.catalog_items
  add column if not exists chip_style jsonb not null default '{}'::jsonb;
