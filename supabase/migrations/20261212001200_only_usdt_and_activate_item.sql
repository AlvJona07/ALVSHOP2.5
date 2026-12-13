-- =====================================================================
-- ALV SHOP v2 · 0012 · Dejar únicamente USDT como moneda configurada
-- y activar visibilidad del producto configurado en el catálogo
-- =====================================================================

-- 1. Asegurar que USDT exista y esté activa como moneda base (1:1)
insert into public.currencies(code, name, symbol, rate_to_usd, decimals, is_active, sort_order)
values ('USDT', 'Tether (USDT)', '$', 1, 2, true, 0)
on conflict (code) do update
  set is_active = true,
      rate_to_usd = 1,
      decimals = 2,
      symbol = '$',
      sort_order = 0;

-- 2. Reasignar cualquier referencia previa hacia USDT antes de limpiar otras monedas
update public.payment_methods set currency_code = 'USDT' where currency_code <> 'USDT';
update public.orders set currency_code = 'USDT' where currency_code <> 'USDT';
update public.wallet_topup_requests set currency_code = 'USDT' where currency_code <> 'USDT';
update public.payment_links_pool set currency_code = 'USDT' where currency_code <> 'USDT';

-- 3. Eliminar las demás monedas pre-cargadas (solo aparecerán nuevas cuando el Admin las cree en 5.7 Monedas)
delete from public.currencies where code <> 'USDT';

-- 4. Hacer visible al público el subproducto configurado ("Recarga 100+10")
update public.catalog_items
   set is_active = true
 where id = '5e490f2e-9531-45e0-8dfb-8d4476a55c7d';
