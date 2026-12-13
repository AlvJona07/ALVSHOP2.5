-- =====================================================================
-- ALV SHOP v2 · 0011 · Reparar ciclo y blindar contra ciclos en catálogo
-- =====================================================================

-- 1. Reparar nodo "Free Fire" para restaurar: Gaming -> Free Fire -> Free fire 100+10 -> Pin...
update public.catalog_items
   set parent_id = (select id from public.catalog_items where level = 'category' and parent_id is null limit 1),
       level = 'subcategory',
       has_children = true
 where id = 'be66693c-9cdc-44c9-89e2-cb42d607f14a';

-- 2. Blindar el trigger para impedir ciclos y evitar quitar has_children si tiene hijos
create or replace function public.catalog_check_parent_level()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_parent_level public.catalog_level;
  v_parent_container boolean;
  v_cursor uuid;
  v_hops int := 0;
begin
  if tg_op = 'UPDATE' and old.has_children and not new.has_children then
    if exists (select 1 from public.catalog_items where parent_id = new.id) then
      raise exception 'No puedes desmarcar subnivel en un elemento que ya contiene hijos';
    end if;
  end if;

  if new.parent_id is null then
    return new;
  end if;

  if new.id is not null and new.parent_id = new.id then
    raise exception 'Un elemento no puede ser padre de sí mismo';
  end if;

  -- Detectar cualquier ciclo hacia ancestros
  v_cursor := new.parent_id;
  while v_cursor is not null loop
    v_hops := v_hops + 1;
    if (new.id is not null and v_cursor = new.id) or v_hops > 8 then
      raise exception 'Ubicación inválida: no puedes mover una carpeta dentro de uno de sus propios subniveles';
    end if;
    select parent_id into v_cursor from public.catalog_items where id = v_cursor;
  end loop;

  select level, has_children into v_parent_level, v_parent_container
    from public.catalog_items where id = new.parent_id;
  if not v_parent_container then
    raise exception 'El elemento padre no está marcado como contenedor de subnivel';
  end if;
  if (v_parent_level = 'category'    and new.level <> 'subcategory')
  or (v_parent_level = 'subcategory' and new.level <> 'product')
  or (v_parent_level = 'product'     and new.level <> 'subproduct')
  or (v_parent_level = 'subproduct') then
    raise exception 'Nivel de catálogo inválido para el padre seleccionado';
  end if;
  return new;
end;
$$;
