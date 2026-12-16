-- Fase 3.1: eventos y flyers.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 1 and 80),
  title text not null check (length(btrim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 5000),
  venue_name text not null default '' check (length(venue_name) <= 120),
  venue_address text not null default '' check (length(venue_address) <= 200),
  -- Siempre en UTC; la interfaz muestra y recibe hora de Chile (America/Santiago).
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at is null or ends_at > starts_at),
  -- Ruta del flyer dentro del bucket "flyers": <tenant_id>/<event_id>/<archivo>.
  flyer_path text,
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, slug),
  -- Permite que otras tablas referencien (id, tenant_id) y así nunca crucen productoras.
  unique (id, tenant_id)
);
create index events_tenant_starts_idx on public.events (tenant_id, starts_at);

create trigger events_set_updated_at before update on public.events
  for each row execute function private.set_updated_at();

-- ¿La productora está activa? Lo usan las políticas de lectura pública.
grant usage on schema private to anon;

create function private.is_tenant_active(p_tenant_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.tenants where id = p_tenant_id and status = 'active');
$$;
grant execute on function private.is_tenant_active(uuid) to anon, authenticated;

revoke all on public.events from anon, authenticated;
alter table public.events enable row level security;

grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;

-- Público: solo eventos publicados de productoras activas.
create policy events_select_public on public.events for select to anon, authenticated
  using (status = 'published' and private.is_tenant_active(tenant_id));

-- Equipo: todos los eventos de su productora (y el superadmin, todos).
create policy events_select_team on public.events for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id));

-- Solo dueño y administrador crean y editan. El staff es de solo lectura.
create policy events_insert on public.events for insert to authenticated
  with check (private.is_tenant_member(tenant_id, array['owner', 'admin']));
create policy events_update on public.events for update to authenticated
  using (private.is_tenant_member(tenant_id, array['owner', 'admin']))
  with check (private.is_tenant_member(tenant_id, array['owner', 'admin']));
-- Solo se borran borradores: un evento publicado se cancela, no desaparece.
create policy events_delete on public.events for delete to authenticated
  using (status = 'draft' and private.is_tenant_member(tenant_id, array['owner', 'admin']));

-- ---------------------------------------------------------------------------
-- Flyers en Storage: bucket público de solo imágenes, máximo 4 MB.
-- La primera carpeta de la ruta es el id de la productora, y de ahí salen los permisos.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('flyers', 'flyers', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create function private.can_manage_flyer(p_object_name text)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_folder text := split_part(p_object_name, '/', 1);
begin
  if v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return private.is_tenant_member(v_folder::uuid, array['owner', 'admin']);
end;
$$;
grant execute on function private.can_manage_flyer(text) to authenticated;

create policy flyers_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'flyers' and private.can_manage_flyer(name));
create policy flyers_update on storage.objects for update to authenticated
  using (bucket_id = 'flyers' and private.can_manage_flyer(name))
  with check (bucket_id = 'flyers' and private.can_manage_flyer(name));
create policy flyers_delete on storage.objects for delete to authenticated
  using (bucket_id = 'flyers' and private.can_manage_flyer(name));
create policy flyers_select on storage.objects for select to authenticated
  using (bucket_id = 'flyers' and private.can_manage_flyer(name));
