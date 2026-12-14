-- =============================================================================
-- ALV SHOP v2.5 · Fix admin_set_user_role (incluye permiso 'notifications' y
-- permite a admins con permiso 'users' asignar rol admin_secundario)
-- =============================================================================

create or replace function public.admin_set_user_role(
  p_user_id uuid,
  p_role public.user_role,
  p_permissions jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_admin    uuid := private.require_user();
  v_is_main  boolean := public.is_main_admin();
  v_can_user boolean := public.has_admin_permission('users');
  v_allowed  text[] := array[
    'dashboard','orders','wallet','users','catalog','stock','finance',
    'branding','coupons','support','feed','social','integrations',
    'payment_links','notifications'
  ];
  v_perm     text;
begin
  if not v_is_main and not v_can_user then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  -- Solo un Admin Principal puede asignar o quitar el rol de Admin Principal
  if not v_is_main and (
    p_role = 'admin_principal'
    or (select role from public.profiles where id = p_user_id) = 'admin_principal'
  ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_user_id = v_admin then
    raise exception 'CANNOT_CHANGE_OWN_ROLE';
  end if;

  if jsonb_typeof(coalesce(p_permissions, '[]'::jsonb)) <> 'array' then
    raise exception 'INVALID_PERMISSIONS';
  end if;

  for v_perm in select jsonb_array_elements_text(coalesce(p_permissions, '[]'::jsonb)) loop
    if not (v_perm = any(v_allowed)) then
      raise exception 'INVALID_PERMISSIONS';
    end if;
  end loop;

  update public.profiles
     set role = p_role,
         admin_permissions = case
           when p_role = 'admin_secundario' then coalesce(p_permissions, '[]'::jsonb)
           else '[]'::jsonb
         end,
         mfa_required = p_role <> 'user'
   where id = p_user_id and not is_guest;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  perform private.log_audit(
    'role_change',
    'user',
    p_user_id::text,
    jsonb_build_object('role', p_role, 'permissions', coalesce(p_permissions, '[]'::jsonb))
  );

  return jsonb_build_object('user_id', p_user_id, 'role', p_role);
end;
$$;
