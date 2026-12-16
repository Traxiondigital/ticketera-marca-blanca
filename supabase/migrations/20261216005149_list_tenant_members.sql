-- Lista el equipo de una productora con su correo. Los correos viven en auth.users,
-- que no es legible por la API, así que se exponen solo a quien es parte del equipo.
create function public.list_tenant_members(p_tenant_id uuid)
returns table (user_id uuid, email text, role text, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not (private.is_platform_admin() or private.is_tenant_member(p_tenant_id)) then
    raise exception 'No tienes acceso a esta productora' using errcode = '42501';
  end if;

  return query
    select m.user_id, u.email::text, m.role, m.created_at
    from public.tenant_members m
    join auth.users u on u.id = m.user_id
    where m.tenant_id = p_tenant_id
    order by m.created_at;
end;
$$;
grant execute on function public.list_tenant_members(uuid) to authenticated;
