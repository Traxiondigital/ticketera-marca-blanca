-- Fase 4.1: órdenes, comisión, precio vigente y reserva de stock.
-- Todo el dinero se calcula aquí, en CLP enteros. La aplicación solo muestra estos números.

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id),
  event_id uuid not null,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'expired', 'cancelled', 'refunded', 'partially_refunded')),
  source text not null default 'online' check (source in ('online', 'courtesy')),
  buyer_name text not null,
  buyer_email text not null,
  buyer_phone text not null default '',
  -- Suma de los ítems.
  subtotal integer not null check (subtotal >= 0),
  -- Cargo por servicio que paga el comprador (0 si la productora absorbe la comisión).
  service_fee integer not null check (service_fee >= 0),
  -- Lo que paga el comprador.
  total integer not null check (total >= 0),
  -- Comisión de la plataforma con IVA incluido: es el marketplace_fee de Mercado Pago.
  platform_fee integer not null check (platform_fee >= 0),
  -- Condiciones de la productora al momento de la compra.
  fee_bps integer not null,
  service_fee_mode text not null,
  -- Mientras una orden pendiente no vence, su stock está reservado.
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total = subtotal + service_fee),
  check (platform_fee <= total),
  unique (id, tenant_id),
  foreign key (event_id, tenant_id) references public.events (id, tenant_id)
);
create index orders_tenant_created_idx on public.orders (tenant_id, created_at desc);
create index orders_event_idx on public.orders (event_id);
create index orders_buyer_email_idx on public.orders (buyer_email);

create trigger orders_set_updated_at before update on public.orders
  for each row execute function private.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  tenant_id uuid not null,
  sellable_id uuid not null,
  price_tier_id uuid references public.price_tiers (id) on delete set null,
  -- Copia de los datos al momento de la compra: cambios posteriores no alteran la orden.
  name text not null,
  kind text not null,
  quantity integer not null check (quantity > 0),
  unit_price integer not null check (unit_price >= 0),
  units_per_purchase integer not null check (units_per_purchase >= 1),
  line_total integer not null,
  check (line_total = quantity * unit_price),
  foreign key (order_id, tenant_id) references public.orders (id, tenant_id) on delete cascade,
  foreign key (sellable_id, tenant_id) references public.sellables (id, tenant_id)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_sellable_idx on public.order_items (sellable_id);
create index order_items_tier_idx on public.order_items (price_tier_id) where price_tier_id is not null;

-- Solo lectura para el equipo; las órdenes se crean y cambian únicamente desde funciones.
revoke all on public.orders, public.order_items from anon, authenticated;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
grant select on public.orders, public.order_items to authenticated;

create policy orders_select_team on public.orders for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id));
create policy order_items_select_team on public.order_items for select to authenticated
  using ((select private.is_platform_admin()) or private.is_tenant_member(tenant_id));

-- ---------------------------------------------------------------------------
-- Comisión
-- ---------------------------------------------------------------------------

-- IVA en puntos base (19%).
create function private.iva_bps() returns integer language sql immutable set search_path = '' as $$ select 1900 $$;

-- Comisión de la plataforma con IVA, redondeada al peso (medio peso hacia arriba).
-- Debe dar lo mismo que computeOrderAmounts en src/lib/pricing.ts.
create function private.platform_fee(p_subtotal bigint, p_fee_bps integer)
returns integer
language sql immutable
set search_path = ''
as $$
  select round(p_subtotal::numeric * p_fee_bps * (10000 + private.iva_bps()) / 100000000)::integer;
$$;

-- ---------------------------------------------------------------------------
-- Stock y precio vigente
-- ---------------------------------------------------------------------------

-- Una orden ocupa stock si está pagada, o pendiente y aún no vence.
create function private.order_holds_stock(p_status text, p_expires_at timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select p_status in ('paid', 'partially_refunded')
    or (p_status = 'pending' and p_expires_at > now());
$$;

create function private.sold_units(p_sellable_id uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(i.quantity), 0)::integer
  from public.order_items i
  join public.orders o on o.id = i.order_id
  where i.sellable_id = p_sellable_id and private.order_holds_stock(o.status, o.expires_at);
$$;

create function private.tier_sold_units(p_tier_id uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(i.quantity), 0)::integer
  from public.order_items i
  join public.orders o on o.id = i.order_id
  where i.price_tier_id = p_tier_id and private.order_holds_stock(o.status, o.expires_at);
$$;

-- Precio vigente: la primera etapa (por orden) dentro de su ventana y con cupo; si no, el normal.
-- Una etapa rige mientras le quede al menos una unidad, así que su cupo puede excederse
-- como máximo por una compra. A cambio, el precio mostrado es siempre el precio cobrado.
create function private.current_price(p_sellable_id uuid, out unit_price integer, out tier_id uuid, out tier_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  select t.price, t.id, t.name into unit_price, tier_id, tier_name
  from public.price_tiers t
  where t.sellable_id = p_sellable_id
    and (t.starts_at is null or t.starts_at <= now())
    and (t.ends_at is null or t.ends_at > now())
    and (t.quota is null or private.tier_sold_units(t.id) < t.quota)
  order by t.sort_order, t.created_at
  limit 1;

  if not found then
    select s.price, null::uuid, null::text into unit_price, tier_id, tier_name
    from public.sellables s where s.id = p_sellable_id;
  end if;
end;
$$;

-- La venta cierra al terminar el evento; si no tiene término, 6 horas después del inicio.
create function private.event_sales_open(p_event_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id and now() < coalesce(e.ends_at, e.starts_at + interval '6 hours')
  );
$$;

revoke execute on function private.sold_units(uuid), private.tier_sold_units(uuid),
  private.current_price(uuid), private.event_sales_open(uuid),
  private.platform_fee(bigint, integer), private.iva_bps(),
  private.order_holds_stock(text, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Oferta pública de un evento: qué se vende, a qué precio y cuánto se puede comprar.
-- ---------------------------------------------------------------------------
create function public.get_event_offer(p_event_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_fee_bps integer;
  v_mode text;
  v_items jsonb;
begin
  select t.fee_bps, t.service_fee_mode into v_fee_bps, v_mode
  from public.events e
  join public.tenants t on t.id = e.tenant_id
  where e.id = p_event_id and e.status = 'published' and t.status = 'active';
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(row_data order by sort_order, created_at), '[]'::jsonb) into v_items
  from (
    select s.sort_order, s.created_at,
      jsonb_build_object(
        'sellable_id', s.id,
        'kind', s.kind,
        'name', s.name,
        'description', s.description,
        'units_per_purchase', s.units_per_purchase,
        'regular_price', s.price,
        'unit_price', p.unit_price,
        'tier_name', p.tier_name,
        -- Cuánto puede comprar una persona ahora; 0 = agotado.
        'max_quantity', greatest(0, least(s.max_per_order, s.stock - private.sold_units(s.id)))
      ) as row_data
    from public.sellables s
    cross join lateral private.current_price(s.id) p
    where s.event_id = p_event_id and s.is_active
  ) rows;

  return jsonb_build_object(
    'sales_open', private.event_sales_open(p_event_id),
    -- Solo se informa la comisión cuando la paga el comprador como cargo por servicio.
    'service_fee_bps', case when v_mode = 'pass_through' then v_fee_bps else 0 end,
    'iva_bps', private.iva_bps(),
    'items', v_items
  );
end;
$$;
grant execute on function public.get_event_offer(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reserva: crea una orden pendiente y aparta su stock por 15 minutos.
-- Errores propios: TK001 sin stock, TK002 cambió el precio, TK003 datos inválidos, TK004 venta cerrada.
-- ---------------------------------------------------------------------------
create function public.reserve_order(
  p_event_id uuid,
  p_items jsonb,
  p_buyer_name text,
  p_buyer_email text,
  p_buyer_phone text,
  p_expected_total integer default null
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_buyer_name, ''));
  v_email text := lower(btrim(coalesce(p_buyer_email, '')));
  v_phone text := regexp_replace(coalesce(p_buyer_phone, ''), '[^0-9+]', '', 'g');
  v_tenant_id uuid;
  v_fee_bps integer;
  v_mode text;
  v_ids uuid[];
  v_line record;
  v_sellable public.sellables;
  v_price record;
  v_available integer;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_platform_fee integer;
  v_service_fee integer;
  v_total bigint;
  v_order_id uuid := gen_random_uuid();
  v_expires_at timestamptz := now() + interval '15 minutes';
begin
  if length(v_name) not between 2 and 120 then
    raise exception 'Ingresa tu nombre.' using errcode = 'TK003';
  end if;
  if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Ingresa un correo válido.' using errcode = 'TK003';
  end if;
  if v_phone !~ '^\+?[0-9]{8,15}$' then
    raise exception 'Ingresa un teléfono válido.' using errcode = 'TK003';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'Elige al menos una entrada.' using errcode = 'TK003';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where jsonb_typeof(e) <> 'object'
      or coalesce(e->>'sellable_id', '') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      or coalesce(e->>'quantity', '') !~ '^[0-9]{1,3}$'
  ) then
    raise exception 'La selección no es válida.' using errcode = 'TK003';
  end if;

  select e.tenant_id, t.fee_bps, t.service_fee_mode into v_tenant_id, v_fee_bps, v_mode
  from public.events e
  join public.tenants t on t.id = e.tenant_id
  where e.id = p_event_id and e.status = 'published' and t.status = 'active';
  if not found then
    raise exception 'Este evento no está disponible.' using errcode = 'TK004';
  end if;
  if not private.event_sales_open(p_event_id) then
    raise exception 'La venta de este evento ya cerró.' using errcode = 'TK004';
  end if;

  select array_agg((e->>'sellable_id')::uuid) into v_ids from jsonb_array_elements(p_items) e;
  if (select count(distinct id) from unnest(v_ids) id) <> array_length(v_ids, 1) then
    raise exception 'La selección no es válida.' using errcode = 'TK003';
  end if;

  -- Bloquea los ítems, siempre en el mismo orden, para que dos compras simultáneas
  -- del mismo ítem se atiendan una después de la otra y no se sobrevenda.
  perform 1 from public.sellables s where s.id = any (v_ids) order by s.id for update;

  for v_line in
    select (e->>'sellable_id')::uuid as sellable_id, (e->>'quantity')::integer as quantity
    from jsonb_array_elements(p_items) e
    order by 1
  loop
    select * into v_sellable from public.sellables s
    where s.id = v_line.sellable_id and s.event_id = p_event_id and s.is_active;
    if not found then
      raise exception 'Una de las entradas elegidas ya no está disponible.' using errcode = 'TK003';
    end if;
    if v_line.quantity < 1 or v_line.quantity > v_sellable.max_per_order then
      raise exception 'Puedes comprar hasta % de «%» por compra.', v_sellable.max_per_order, v_sellable.name
        using errcode = 'TK003';
    end if;

    v_available := v_sellable.stock - private.sold_units(v_sellable.id);
    if v_available <= 0 then
      raise exception '«%» se agotó.', v_sellable.name using errcode = 'TK001';
    elsif v_available < v_line.quantity then
      raise exception 'Solo quedan % de «%».', v_available, v_sellable.name using errcode = 'TK001';
    end if;

    select * into v_price from private.current_price(v_sellable.id);
    v_lines := v_lines || jsonb_build_object(
      'sellable_id', v_sellable.id, 'price_tier_id', v_price.tier_id, 'name', v_sellable.name,
      'kind', v_sellable.kind, 'quantity', v_line.quantity, 'unit_price', v_price.unit_price,
      'units_per_purchase', v_sellable.units_per_purchase);
    v_subtotal := v_subtotal + v_line.quantity::bigint * v_price.unit_price;
  end loop;

  v_platform_fee := private.platform_fee(v_subtotal, v_fee_bps);
  v_service_fee := case when v_mode = 'pass_through' then v_platform_fee else 0 end;
  v_total := v_subtotal + v_service_fee;

  if v_total <= 0 or v_total > 2000000000 then
    raise exception 'El monto de la compra no es válido.' using errcode = 'TK003';
  end if;
  if p_expected_total is not null and p_expected_total <> v_total then
    raise exception 'Los precios cambiaron mientras comprabas. Revisa el total e inténtalo de nuevo.'
      using errcode = 'TK002';
  end if;

  insert into public.orders (id, tenant_id, event_id, buyer_name, buyer_email, buyer_phone,
    subtotal, service_fee, total, platform_fee, fee_bps, service_fee_mode, expires_at)
  values (v_order_id, v_tenant_id, p_event_id, v_name, v_email, v_phone,
    v_subtotal, v_service_fee, v_total, v_platform_fee, v_fee_bps, v_mode, v_expires_at);

  insert into public.order_items (order_id, tenant_id, sellable_id, price_tier_id, name, kind,
    quantity, unit_price, units_per_purchase, line_total)
  select v_order_id, v_tenant_id, l.sellable_id, l.price_tier_id, l.name, l.kind,
    l.quantity, l.unit_price, l.units_per_purchase, l.quantity * l.unit_price
  from jsonb_to_recordset(v_lines) as l (
    sellable_id uuid, price_tier_id uuid, name text, kind text,
    quantity integer, unit_price integer, units_per_purchase integer);

  return jsonb_build_object('order_id', v_order_id, 'total', v_total, 'expires_at', v_expires_at);
end;
$$;
grant execute on function public.reserve_order(uuid, jsonb, text, text, text, integer) to anon, authenticated;

-- Resumen de una orden para quien tiene su enlace (el id es aleatorio e imposible de adivinar).
create function public.get_order_summary(p_order_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'order_id', o.id,
    'status', case when o.status = 'pending' and o.expires_at <= now() then 'expired' else o.status end,
    'buyer_name', o.buyer_name,
    'buyer_email', o.buyer_email,
    'subtotal', o.subtotal,
    'service_fee', o.service_fee,
    'total', o.total,
    'expires_at', o.expires_at,
    'event', jsonb_build_object('title', e.title, 'slug', e.slug, 'starts_at', e.starts_at, 'venue_name', e.venue_name),
    'tenant_id', o.tenant_id,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', i.name, 'kind', i.kind, 'quantity', i.quantity, 'unit_price', i.unit_price,
        'units_per_purchase', i.units_per_purchase, 'line_total', i.line_total) order by i.name), '[]'::jsonb)
      from public.order_items i where i.order_id = o.id
    )
  )
  from public.orders o
  join public.events e on e.id = o.event_id
  where o.id = p_order_id;
$$;
grant execute on function public.get_order_summary(uuid) to anon, authenticated;
