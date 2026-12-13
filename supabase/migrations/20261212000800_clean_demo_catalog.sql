-- =====================================================================
-- ALV SHOP v2 · 0008 · Limpieza del catálogo y stock de ejemplo
-- Deja el catálogo, categorías y lotes de stock vacíos para ser
-- configurados directamente desde el Panel Administrativo.
-- =====================================================================

delete from public.catalog_custom_fields;
delete from public.catalog_prices;
delete from public.catalog_items;
delete from private.stock_streaming_items;
delete from private.stock_batches;
