-- Fase 3.2: ítems vendibles (entradas y mesas) y etapas de preventa.
-- "sellable" es genérico a propósito: el motor de venta no depende de que sea un evento.

create table public.sellables (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  -- Opcional para poder vender, más adelante, cosas que no sean de un evento.
  event_id uuid,
  kind text not null check (kind in ('ticket', 'table')),
  name text not null check (length(btrim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 500),
  -- Precio normal en CLP enteros. Las etapas de preventa pueden reemplazarlo por un tiempo.
  price integer not null check (price >= 0),
  -- Unidades totales a la venta (entradas o mesas).
  stock integer not null check (stock >= 0),
  -- Accesos (códigos QR) que entrega cada unidad: 1 para una entrada, la capacidad para una mesa.
  units_per_purchase integer not null default 1 check (units_per_purchase between 1 and 50),
  max_per_order integer not null default 10 check (max_per_order between 1 and 50),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'table' or units_per_purchase = 1),
  unique (id, tenant_id),
  -- El evento debe ser de la misma productora.
  foreign key (event_id, tenant_id) references public.events (id, tenant_id) on delete cascade
);
create index sellables_event_idx on public.sellables (event_id, sort_order);
create index sellables_tenant_idx on public.sellables (tenant_id);

create trigger sellables_set_updated_at before update on public.sellables
  for each row execute function private.set_updated_at();

-- Etapas de preventa. Regla de precio (la aplica el checkout en la Fase 4): rige la primera
-- etapa, por sort_order, que esté dentro de su ventana y tenga cupo; si no hay, el precio normal.
create table public.price_tiers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  sellable_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  price integer not null check (price >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  -- Unidades que se venden a este precio; null = sin tope (solo limita la ventana de fechas).
  quota integer check (quota is null or quota > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (starts_at is null or ends_at is null or ends_at > starts_at),
  check (ends_at is not null or quota is not null),
  foreign key (sellable_id, tenant_id) references public.sellables (id, tenant_id) on delete cascade
);
create index price_tiers_sellable_idx on public.price_tiers (sellable_id, sort_order);
create index price_tiers_tenant_idx on public.price_tiers (tenant_id);

-- Visibilidad pública: depende de que el evento esté publicado y la productora activa.
create function private.is_event_public(p_event_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    join public.tenants t on t.id = e.tenant_id
    where e.id = p_event_id and e.status = 'published' and t.status = 'active'
  );
$$;

create function private.is_sellable_public(p_sellable_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sellables s
    where s.id = p_sellable_id and s.is_active and private.is_event_public(s.event_id)
  );
$$;

grant execute on function private.is_event_public(uuid) to anon, authenticated;
grant execute on function private.is_sellable_public(uuid) to anon, authenticated;

revoke all on public.sellables, public.price_tiers from anon, authenticated;
alter table public.sellables enable row level security;
alter table public.price_tiers enable row level security;

grant select on public.sellables, public.price_tiers to anon, authenticated;
grant insert, update, delete on public.sellables, public.price_tiers to authenticated;

create policy sellables_select_public on public.sellables for select to anon, authenticated
  using (is_active and private.is_event_public(event_id));
create policy sellables_select_team on public.sellables for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id));
create policy sellables_insert on public.sellables for insert to authenticated
  with check (private.is_tenant_member(tenant_id, array['owner', 'admin']));
create policy sellables_update on public.sellables for update to authenticated
  using (private.is_tenant_member(tenant_id, array['owner', 'admin']))
  with check (private.is_tenant_member(tenant_id, array['owner', 'admin']));
create policy sellables_delete on public.sellables for delete to authenticated
  using (private.is_tenant_member(tenant_id, array['owner', 'admin']));

create policy price_tiers_select_public on public.price_tiers for select to anon, authenticated
  using (private.is_sellable_public(sellable_id));
create policy price_tiers_select_team on public.price_tiers for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id));
create policy price_tiers_insert on public.price_tiers for insert to authenticated
  with check (private.is_tenant_member(tenant_id, array['owner', 'admin']));
create policy price_tiers_update on public.price_tiers for update to authenticated
  using (private.is_tenant_member(tenant_id, array['owner', 'admin']))
  with check (private.is_tenant_member(tenant_id, array['owner', 'admin']));
create policy price_tiers_delete on public.price_tiers for delete to authenticated
  using (private.is_tenant_member(tenant_id, array['owner', 'admin']));
