-- =====================================================================
-- ALV SHOP v2 · 0009 · Eliminar todo rastro de Bolívares (VES)
-- =====================================================================

delete from public.payment_methods where currency_code = 'VES';
delete from public.currencies where code = 'VES';
