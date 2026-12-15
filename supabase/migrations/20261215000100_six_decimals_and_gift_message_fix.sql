-- =============================================================================
-- ALV SHOP v2.5 · Soporte hasta 6 decimales en precios + preservación de mensaje_regalo
-- =============================================================================

-- 1. Ampliar precisión de precios y costos a 6 decimales (numeric(14,6))
alter table public.catalog_prices
  alter column price_usd type numeric(14,6);

alter table private.catalog_item_costs
  alter column cost_usd type numeric(14,6);

-- Actualizar helper private.item_price_for_rank para devolver numeric(14,6)
create or replace function private.item_price_for_rank(p_item uuid, p_rank public.customer_rank)
returns numeric(14,6)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select price_usd from public.catalog_prices
   where item_id = p_item and rank = p_rank
   limit 1;
$$;

-- 2. Preservar mensaje_regalo en private.validate_custom_fields aunque no sea campo obligatorio del catálogo
create or replace function private.validate_custom_fields(p_item uuid, p_values jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  f        record;
  v_value  text;
  v_gift   text;
  v_result jsonb := '{}'::jsonb;
begin
  if p_values is null or jsonb_typeof(p_values) <> 'object' then
    p_values := '{}'::jsonb;
  end if;
  for f in select * from public.catalog_custom_fields where item_id = p_item order by sort_order loop
    v_value := btrim(coalesce(p_values->>f.field_key, ''));
    if v_value = '' then
      if f.is_required then
        raise exception 'FIELD_REQUIRED:%', f.label;
      end if;
      continue;
    end if;
    if v_value ~ '[[:cntrl:]]' then
      raise exception 'FIELD_INVALID:%', f.label;
    end if;
    if char_length(v_value) > f.max_length then
      raise exception 'FIELD_TOO_LONG:%', f.label;
    end if;
    if (f.validation = 'numbers'      and v_value !~ '^[0-9]+$')
    or (f.validation = 'letters'      and v_value !~ '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]+$')
    or (f.validation = 'alphanumeric' and v_value !~ '^[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ ]+$')
    or (f.validation = 'email'        and v_value !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
      raise exception 'FIELD_INVALID:%', f.label;
    end if;
    v_result := v_result || jsonb_build_object(f.field_key, v_value);
  end loop;

  -- Preserva mensaje_regalo opcional (para Pases, Cajas y Fragmentos) sin alterar validaciones existentes
  v_gift := btrim(coalesce(p_values->>'mensaje_regalo', ''));
  if v_gift <> '' then
    v_gift := left(regexp_replace(v_gift, '[[:cntrl:]]', ' ', 'g'), 90);
    v_result := v_result || jsonb_build_object('mensaje_regalo', v_gift);
  end if;

  return v_result;
end;
$$;

-- 3. Asegurar que branding_settings tenga un mensaje de regalo propio de ALV SHOP si estaba vacío
update public.branding_settings
   set default_gift_message = 'Gracias por tu compra en ALV SHOP'
 where id = 1
   and coalesce(btrim(default_gift_message), '') = '';
