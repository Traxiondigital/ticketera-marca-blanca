begin;
select plan(34);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'duena-a@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'dueno-b@test.cl', now());

-- A traspasa la comisión al comprador (4%); B la absorbe (3,5%).
insert into public.tenants (id, slug, name, fee_bps, service_fee_mode) values
  ('10000000-0000-0000-0000-00000000000a', 'productora-a', 'Productora A', 400, 'pass_through'),
  ('10000000-0000-0000-0000-00000000000b', 'productora-b', 'Productora B', 350, 'absorb');

insert into public.tenant_members (tenant_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'owner');

insert into public.events (id, tenant_id, slug, title, starts_at, ends_at, status) values
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'fiesta-a', 'Fiesta A', now() + interval '10 days', null, 'published'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'borrador-a', 'Borrador A', now() + interval '10 days', null, 'draft'),
  ('20000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'pasado-a', 'Pasado A', now() - interval '2 days', now() - interval '1 day', 'published'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'fiesta-b', 'Fiesta B', now() + interval '10 days', null, 'published');

insert into public.sellables (id, tenant_id, event_id, kind, name, price, stock, units_per_purchase, max_per_order, sort_order) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'ticket', 'General', 15000, 5, 1, 4, 0),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'table', 'Mesa VIP', 300000, 2, 8, 1, 1),
  ('30000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'ticket', 'Preventa', 20000, 100, 1, 10, 2),
  ('30000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a2', 'ticket', 'De borrador', 10000, 100, 1, 10, 0),
  ('30000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a3', 'ticket', 'De pasado', 10000, 100, 1, 10, 0),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-0000000000b1', 'ticket', 'General B', 10000, 100, 1, 10, 0);

-- «Preventa»: etapa 1 con cupo 3 a $12.000; etapa 2 vencida; etapa 3 futura.
insert into public.price_tiers (id, tenant_id, sellable_id, name, price, quota, starts_at, ends_at, sort_order) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a3', 'Etapa 1', 12000, 3, null, null, 0),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a3', 'Vencida', 1000, null, null, now() - interval '1 day', 1),
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a3', 'Futura', 2000, 10, now() + interval '1 day', null, 2);

-- ---------------------------------------------------------------------------
-- Comisión: 4% + IVA 19%, redondeada al peso (mismos casos que src/lib/pricing.test.ts)
-- ---------------------------------------------------------------------------
select is(private.platform_fee(15000, 400), 714, 'comisión de $15.000 al 4% + IVA = $714');
select is(private.platform_fee(10000, 400), 476, 'comisión de $10.000 al 4% + IVA = $476');
select is(private.platform_fee(12345, 350), 514, 'comisión de $12.345 al 3,5% + IVA = $514 (redondea hacia abajo)');
select is(private.platform_fee(1250, 400), 60, 'comisión de $1.250 al 4% + IVA = $59,5 → $60 (medio peso sube)');
select is(private.platform_fee(10, 400), 0, 'una comisión menor a medio peso es $0');
select is(private.platform_fee(1000000, 0), 0, 'con comisión 0% no se cobra nada');
select is(private.platform_fee(0, 400), 0, 'un subtotal de $0 no genera comisión');

-- ---------------------------------------------------------------------------
-- Oferta pública y reserva, como comprador anónimo
-- ---------------------------------------------------------------------------
set local role anon;

select is(public.get_event_offer('20000000-0000-0000-0000-0000000000a2'), null, 'un borrador no tiene oferta pública');
select is(
  (public.get_event_offer('20000000-0000-0000-0000-0000000000a1')->>'service_fee_bps')::int, 400,
  'la oferta informa el cargo por servicio cuando lo paga el comprador'
);
select is(
  (public.get_event_offer('20000000-0000-0000-0000-0000000000b1')->>'service_fee_bps')::int, 0,
  'la oferta no informa la comisión cuando la absorbe la productora'
);
select is(
  (select (i->>'unit_price')::int from jsonb_array_elements(public.get_event_offer('20000000-0000-0000-0000-0000000000a1')->'items') i
   where i->>'name' = 'Preventa'),
  12000, 'rige la primera etapa vigente con cupo (no la vencida ni la futura)'
);
select is(
  (public.get_event_offer('20000000-0000-0000-0000-0000000000a3')->>'sales_open')::boolean, false,
  'un evento terminado tiene la venta cerrada'
);
select throws_ok($$ select * from public.orders $$, '42501', null, 'anon no lee órdenes');

-- Compra con cargo por servicio: 2 General ($30.000) + 1 Mesa ($300.000) = $330.000; comisión 15.708
create temp table r1 on commit drop as
select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
  '[{"sellable_id":"30000000-0000-0000-0000-0000000000a1","quantity":2},{"sellable_id":"30000000-0000-0000-0000-0000000000a2","quantity":1}]',
  ' Ana Pérez ', 'ANA@Test.cl', '+56 9 1234 5678', 345708) as r;
grant select on r1 to anon;
reset role;
select results_eq(
  $$ select subtotal, service_fee, total, platform_fee, buyer_email, buyer_phone, status
     from public.orders where id = (select (r->>'order_id')::uuid from r1) $$,
  $$ values (330000, 15708, 345708, 15708, 'ana@test.cl', '+56912345678', 'pending') $$,
  'reserva con cargo por servicio: el comprador paga subtotal + comisión'
);
select is(
  (select count(*) from public.order_items where order_id = (select (r->>'order_id')::uuid from r1)), 2::bigint,
  'la orden guarda sus dos líneas'
);
set local role anon;

-- Compra en productora que absorbe: 3 × $10.000; comisión 3,5% + IVA = 1.250 (1.249,5 sube)
create temp table r2 on commit drop as
select public.reserve_order('20000000-0000-0000-0000-0000000000b1',
  '[{"sellable_id":"30000000-0000-0000-0000-0000000000b1","quantity":3}]', 'Beto', 'beto@test.cl', '912345678') as r;
grant select on r2 to anon;
reset role;
select results_eq(
  $$ select subtotal, service_fee, total, platform_fee from public.orders where id = (select (r->>'order_id')::uuid from r2) $$,
  $$ values (30000, 0, 30000, 1250) $$,
  'reserva absorbiendo la comisión: el comprador paga solo el subtotal'
);
set local role anon;

-- Stock: General tenía 5, quedan 3
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a1","quantity":4}]', 'Caro', 'caro@test.cl', '912345678') $$,
  'TK001', 'Solo quedan 3 de «General».', 'no se vende más de lo que queda'
);
select lives_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a1","quantity":3}]', 'Caro', 'caro@test.cl', '912345678') $$,
  'se pueden reservar las últimas 3'
);
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a1","quantity":1}]', 'Dani', 'dani@test.cl', '912345678') $$,
  'TK001', '«General» se agotó.', 'agotado: no se sobrevende'
);
select is(
  (select (i->>'max_quantity')::int from jsonb_array_elements(public.get_event_offer('20000000-0000-0000-0000-0000000000a1')->'items') i
   where i->>'name' = 'General'),
  0, 'la oferta muestra el ítem como agotado'
);

-- Una reserva vencida libera su stock
reset role;
update public.orders set expires_at = now() - interval '1 minute' where buyer_email = 'caro@test.cl';
set local role anon;
select lives_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a1","quantity":3}]', 'Dani', 'dani@test.cl', '912345678') $$,
  'una reserva vencida libera su stock'
);

-- Etapas: cupo 3 a $12.000. Compra de 2 y luego de 2 (queda 1 → aún rige); después vuelve el precio normal.
select is(
  (public.reserve_order('20000000-0000-0000-0000-0000000000a1',
    '[{"sellable_id":"30000000-0000-0000-0000-0000000000a3","quantity":2}]', 'Eli', 'eli@test.cl', '912345678')->>'total')::int,
  24000 + 1142, 'primera compra a precio de etapa'
);
select is(
  (public.reserve_order('20000000-0000-0000-0000-0000000000a1',
    '[{"sellable_id":"30000000-0000-0000-0000-0000000000a3","quantity":2}]', 'Eli', 'eli@test.cl', '912345678')->>'total')::int,
  24000 + 1142, 'mientras quede cupo, la compra completa va a precio de etapa'
);
select is(
  (public.reserve_order('20000000-0000-0000-0000-0000000000a1',
    '[{"sellable_id":"30000000-0000-0000-0000-0000000000a3","quantity":1}]', 'Eli', 'eli@test.cl', '912345678')->>'total')::int,
  20000 + 952, 'agotado el cupo de la etapa, vuelve el precio normal'
);

-- Validaciones
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a3","quantity":1}]', 'Fede', 'fede@test.cl', '912345678', 1) $$,
  'TK002', null, 'si el total esperado no coincide, no se crea la orden'
);
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a3","quantity":11}]', 'Fede', 'fede@test.cl', '912345678') $$,
  'TK003', null, 'respeta el máximo por compra'
);
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000b1","quantity":1}]', 'Fede', 'fede@test.cl', '912345678') $$,
  'TK003', null, 'no se compra un ítem de otro evento'
);
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a3","quantity":1},{"sellable_id":"30000000-0000-0000-0000-0000000000a3","quantity":1}]',
     'Fede', 'fede@test.cl', '912345678') $$,
  'TK003', null, 'no se aceptan líneas repetidas'
);
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a1',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a3","quantity":1}]', 'Fede', 'no-es-correo', '912345678') $$,
  'TK003', null, 'exige un correo válido'
);
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a2',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a4","quantity":1}]', 'Fede', 'fede@test.cl', '912345678') $$,
  'TK004', null, 'no se compra en un evento sin publicar'
);
select throws_ok(
  $$ select public.reserve_order('20000000-0000-0000-0000-0000000000a3',
     '[{"sellable_id":"30000000-0000-0000-0000-0000000000a5","quantity":1}]', 'Fede', 'fede@test.cl', '912345678') $$,
  'TK004', null, 'no se compra en un evento terminado'
);
select is(
  (select public.get_order_summary((r->>'order_id')::uuid)->>'total' from r1), '345708',
  'quien tiene el enlace de la orden ve su resumen'
);
reset role;

-- Aislamiento: cada productora ve solo sus órdenes
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select results_eq(
  $$ select buyer_email from public.orders $$,
  $$ values ('beto@test.cl') $$,
  'el dueño de B ve solo las órdenes de B'
);
select throws_ok(
  $$ update public.orders set status = 'paid' $$,
  '42501', null, 'nadie marca una orden como pagada a mano'
);

reset role;
select * from finish();
rollback;
