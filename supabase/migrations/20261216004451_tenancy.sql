-- Fase 1.1: productoras (tenants), dominios, miembros, invitaciones y auditoría.
-- Regla general: las tablas solo se leen por RLS; todo cambio sensible pasa por una
-- función que valida permisos y deja registro en audit_log.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$')
    check (slug not in ('www', 'app', 'admin', 'api', 'panel', 'login', 'auth', 'static', 'mail')),
  name text not null check (length(btrim(name)) between 1 and 80),
  status text not null default 'active' check (status in ('active', 'suspended')),
  -- Comisión de la plataforma en puntos base, sin IVA (400 = 4%). El IVA se suma al calcular.
  fee_bps integer not null default 400 check (fee_bps between 0 and 10000),
  -- absorb: la productora absorbe la comisión. pass_through: el comprador la paga como cargo por servicio.
  service_fee_mode text not null default 'absorb' check (service_fee_mode in ('absorb', 'pass_through')),
  logo_url text,
  primary_color text not null default '#111827' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger tenants_set_updated_at before update on public.tenants
  for each row execute function private.set_updated_at();

-- Dominios propios de una productora. Los subdominios se resuelven por slug y no se guardan aquí.
create table public.tenant_domains (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  hostname text not null unique check (hostname = lower(hostname) and hostname ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index tenant_domains_tenant_id_idx on public.tenant_domains (tenant_id);

create table public.tenant_members (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index tenant_members_user_id_idx on public.tenant_members (user_id);

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Una invitación se acepta sola cuando la persona inicia sesión con ese correo verificado.
create table public.tenant_invitations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null check (role in ('owner', 'admin', 'staff')),
  invited_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, email)
);
create index tenant_invitations_email_idx on public.tenant_invitations (email) where accepted_at is null;

create table public.audit_log (
  id bigint generated always as identity primary key,
  tenant_id uuid references public.tenants (id) on delete set null,
  actor_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_tenant_id_idx on public.audit_log (tenant_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Funciones de permisos (usadas por las políticas RLS)
-- ---------------------------------------------------------------------------

grant usage on schema private to authenticated;

create function private.is_platform_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins where user_id = (select auth.uid())
  );
$$;

-- Sin p_roles: cualquier miembro. Con p_roles: solo esos roles.
create function private.is_tenant_member(p_tenant_id uuid, p_roles text[] default null)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_members m
    where m.tenant_id = p_tenant_id
      and m.user_id = (select auth.uid())
      and (p_roles is null or m.role = any (p_roles))
  );
$$;

grant execute on function private.is_platform_admin() to authenticated;
grant execute on function private.is_tenant_member(uuid, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------

revoke all on public.tenants, public.tenant_domains, public.tenant_members,
  public.platform_admins, public.tenant_invitations, public.audit_log
  from anon, authenticated;

alter table public.tenants enable row level security;
alter table public.tenant_domains enable row level security;
alter table public.tenant_members enable row level security;
alter table public.platform_admins enable row level security;
alter table public.tenant_invitations enable row level security;
alter table public.audit_log enable row level security;

-- tenants: la ve su equipo y el superadmin. El equipo directivo solo edita la marca y el
-- modo de cargo por servicio; la comisión y el estado solo cambian por función de superadmin.
grant select on public.tenants to authenticated;
grant update (name, logo_url, primary_color, service_fee_mode) on public.tenants to authenticated;

create policy tenants_select on public.tenants for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(id));

create policy tenants_update on public.tenants for update to authenticated
  using (private.is_tenant_member(id, array['owner', 'admin']))
  with check (private.is_tenant_member(id, array['owner', 'admin']));

-- tenant_domains: lectura para el equipo; cambios solo el superadmin.
grant select, insert, delete on public.tenant_domains to authenticated;

create policy tenant_domains_select on public.tenant_domains for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id));
create policy tenant_domains_insert on public.tenant_domains for insert to authenticated
  with check ((select private.is_platform_admin()));
create policy tenant_domains_delete on public.tenant_domains for delete to authenticated
  using ((select private.is_platform_admin()));

-- tenant_members: lectura para el equipo; altas solo al aceptar una invitación (función).
grant select, delete on public.tenant_members to authenticated;

create policy tenant_members_select on public.tenant_members for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id));
-- Solo el dueño quita miembros, y nunca a otro dueño ni a sí mismo.
create policy tenant_members_delete on public.tenant_members for delete to authenticated
  using (
    role <> 'owner'
    and private.is_tenant_member(tenant_id, array['owner'])
  );

-- platform_admins: cada quien solo ve su propia fila. Se administran por SQL, no por la app.
grant select on public.platform_admins to authenticated;
create policy platform_admins_select on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- tenant_invitations: las ve y anula el equipo directivo; se crean por función.
grant select, delete on public.tenant_invitations to authenticated;

create policy tenant_invitations_select on public.tenant_invitations for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id, array['owner', 'admin']));
create policy tenant_invitations_delete on public.tenant_invitations for delete to authenticated
  using (
    accepted_at is null
    and ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id, array['owner', 'admin']))
  );

-- audit_log: solo lectura; se escribe únicamente desde funciones.
grant select on public.audit_log to authenticated;
create policy audit_log_select on public.audit_log for select to authenticated
  using (
    (select private.is_platform_admin())
    or (tenant_id is not null and private.is_tenant_member(tenant_id, array['owner', 'admin']))
  );

-- ---------------------------------------------------------------------------
-- Funciones públicas (RPC)
-- ---------------------------------------------------------------------------

-- Datos de marca de una productora activa, por slug (subdominio) o por dominio propio.
-- Es lo único de una productora que ve el público: no expone comisión ni configuración.
create function public.resolve_tenant(p_slug text default null, p_hostname text default null)
returns table (id uuid, slug text, name text, logo_url text, primary_color text)
language sql stable security definer
set search_path = ''
as $$
  select t.id, t.slug, t.name, t.logo_url, t.primary_color
  from public.tenants t
  where t.status = 'active'
    and (
      (p_slug is not null and t.slug = lower(p_slug))
      or (
        p_hostname is not null
        and exists (
          select 1 from public.tenant_domains d
          where d.tenant_id = t.id
            and d.hostname = lower(p_hostname)
            and d.verified_at is not null
        )
      )
    )
  limit 1;
$$;
grant execute on function public.resolve_tenant(text, text) to anon, authenticated;

-- Superadmin: crea una productora e invita a su dueño.
create function public.admin_create_tenant(
  p_slug text,
  p_name text,
  p_owner_email text,
  p_fee_bps integer default 400
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_tenant_id uuid;
begin
  if not private.is_platform_admin() then
    raise exception 'Solo el superadmin puede crear productoras' using errcode = '42501';
  end if;

  insert into public.tenants (slug, name, fee_bps)
  values (lower(btrim(p_slug)), btrim(p_name), p_fee_bps)
  returning id into v_tenant_id;

  insert into public.tenant_invitations (tenant_id, email, role, invited_by)
  values (v_tenant_id, lower(btrim(p_owner_email)), 'owner', auth.uid());

  insert into public.audit_log (tenant_id, actor_user_id, action, details)
  values (v_tenant_id, auth.uid(), 'tenant.created',
    jsonb_build_object('slug', lower(btrim(p_slug)), 'fee_bps', p_fee_bps, 'owner_email', lower(btrim(p_owner_email))));

  return v_tenant_id;
end;
$$;
grant execute on function public.admin_create_tenant(text, text, text, integer) to authenticated;

-- Superadmin: cambia la comisión de una productora. Queda auditado con el valor anterior.
create function public.admin_set_tenant_fee(p_tenant_id uuid, p_fee_bps integer)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old integer;
begin
  if not private.is_platform_admin() then
    raise exception 'Solo el superadmin puede cambiar la comisión' using errcode = '42501';
  end if;

  select fee_bps into v_old from public.tenants where id = p_tenant_id for update;
  if not found then
    raise exception 'Productora no encontrada' using errcode = 'P0002';
  end if;

  update public.tenants set fee_bps = p_fee_bps where id = p_tenant_id;

  insert into public.audit_log (tenant_id, actor_user_id, action, details)
  values (p_tenant_id, auth.uid(), 'tenant.fee_changed',
    jsonb_build_object('old_fee_bps', v_old, 'new_fee_bps', p_fee_bps));
end;
$$;
grant execute on function public.admin_set_tenant_fee(uuid, integer) to authenticated;

-- Superadmin: activa o suspende una productora.
create function public.admin_set_tenant_status(p_tenant_id uuid, p_status text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Solo el superadmin puede cambiar el estado' using errcode = '42501';
  end if;

  update public.tenants set status = p_status where id = p_tenant_id;
  if not found then
    raise exception 'Productora no encontrada' using errcode = 'P0002';
  end if;

  insert into public.audit_log (tenant_id, actor_user_id, action, details)
  values (p_tenant_id, auth.uid(), 'tenant.status_changed', jsonb_build_object('status', p_status));
end;
$$;
grant execute on function public.admin_set_tenant_status(uuid, text) to authenticated;

-- Invita a una persona al equipo. El dueño invita cualquier rol menos dueño;
-- el admin solo invita staff. Invitar dueños queda para el superadmin.
create function public.invite_member(p_tenant_id uuid, p_email text, p_role text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_id uuid;
  v_allowed boolean;
begin
  v_allowed := private.is_platform_admin()
    or (p_role in ('admin', 'staff') and private.is_tenant_member(p_tenant_id, array['owner']))
    or (p_role = 'staff' and private.is_tenant_member(p_tenant_id, array['admin']));

  if not v_allowed then
    raise exception 'No tienes permiso para invitar con ese rol' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.tenant_members m
    join auth.users u on u.id = m.user_id
    where m.tenant_id = p_tenant_id and lower(u.email) = v_email
  ) then
    raise exception 'Esa persona ya es parte del equipo' using errcode = '23505';
  end if;

  insert into public.tenant_invitations (tenant_id, email, role, invited_by)
  values (p_tenant_id, v_email, p_role, auth.uid())
  on conflict (tenant_id, email) do update
    set role = excluded.role, invited_by = excluded.invited_by, accepted_at = null, created_at = now()
  returning id into v_id;

  insert into public.audit_log (tenant_id, actor_user_id, action, details)
  values (p_tenant_id, auth.uid(), 'member.invited', jsonb_build_object('email', v_email, 'role', p_role));

  return v_id;
end;
$$;
grant execute on function public.invite_member(uuid, text, text) to authenticated;

-- Convierte en membresías las invitaciones pendientes del correo verificado de quien llama.
-- Se ejecuta después de cada inicio de sesión. Devuelve cuántas se aceptaron.
create function public.accept_pending_invitations()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_count integer;
begin
  if v_user_id is null then
    return 0;
  end if;

  select lower(u.email) into v_email
  from auth.users u
  where u.id = v_user_id and u.email_confirmed_at is not null;

  if v_email is null then
    return 0;
  end if;

  with accepted as (
    update public.tenant_invitations i
    set accepted_at = now()
    where i.email = v_email and i.accepted_at is null
    returning i.tenant_id, i.role
  ), inserted as (
    insert into public.tenant_members (tenant_id, user_id, role)
    select a.tenant_id, v_user_id, a.role from accepted a
    on conflict (tenant_id, user_id) do nothing
    returning tenant_id, role
  ), logged as (
    insert into public.audit_log (tenant_id, actor_user_id, action, details)
    select tenant_id, v_user_id, 'member.joined', jsonb_build_object('role', role) from inserted
    returning 1
  )
  select count(*) into v_count from logged;

  return v_count;
end;
$$;
grant execute on function public.accept_pending_invitations() to authenticated;
