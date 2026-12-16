begin;
select plan(18);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'duena-a@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'staff-a@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'dueno-b@test.cl', now());

insert into public.tenants (id, slug, name) values
  ('10000000-0000-0000-0000-00000000000a', 'productora-a', 'Productora A'),
  ('10000000-0000-0000-0000-00000000000b', 'productora-b', 'Productora B');

insert into public.tenant_members (tenant_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a3', 'staff'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'owner');

insert into public.events (id, tenant_id, slug, title, starts_at, status) values
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'publicado', 'Publicado', now() + interval '10 days', 'published'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'borrador', 'Borrador', now() + interval '20 days', 'draft'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'evento-b', 'Evento B', now() + interval '5 days', 'draft');

insert into public.sellables (id, tenant_id, event_id, kind, name, price, stock, units_per_purchase, is_active) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'ticket', 'General', 15000, 500, 1, true),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'table', 'Mesa VIP', 300000, 10, 8, true),
  ('30000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'ticket', 'Oculta', 5000, 10, 1, false),
  ('30000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a2', 'ticket', 'De borrador', 10000, 100, 1, true),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-0000000000b1', 'ticket', 'General B', 8000, 100, 1, true);

insert into public.price_tiers (tenant_id, sellable_id, name, price, quota) values
  ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a1', 'Preventa 1', 10000, 100),
  ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a4', 'Preventa borrador', 7000, 50);

-- Restricciones
select throws_ok(
  $$ insert into public.sellables (tenant_id, event_id, kind, name, price, stock, units_per_purchase)
     values ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'ticket', 'Doble', 1000, 10, 2) $$,
  '23514', null, 'una entrada siempre entrega un solo acceso'
);
select throws_ok(
  $$ insert into public.sellables (tenant_id, event_id, kind, name, price, stock)
     values ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'ticket', 'Negativa', -1, 10) $$,
  '23514', null, 'el precio no puede ser negativo'
);
select throws_ok(
  $$ insert into public.sellables (tenant_id, event_id, kind, name, price, stock)
     values ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000b1', 'ticket', 'Cruzada', 1000, 10) $$,
  '23503', null, 'un ítem no puede apuntar a un evento de otra productora'
);
select throws_ok(
  $$ insert into public.price_tiers (tenant_id, sellable_id, name, price, quota)
     values ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000b1', 'Cruzada', 1000, 10) $$,
  '23503', null, 'una etapa no puede apuntar a un ítem de otra productora'
);
select throws_ok(
  $$ insert into public.price_tiers (tenant_id, sellable_id, name, price)
     values ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a1', 'Sin límite', 1000) $$,
  '23514', null, 'una etapa necesita fecha de término o cupo'
);

-- Público anónimo
set local role anon;
select results_eq(
  $$ select name from public.sellables order by name $$,
  $$ values ('General'), ('Mesa VIP') $$,
  'anon ve solo ítems activos de eventos publicados'
);
select results_eq(
  $$ select name from public.price_tiers $$,
  $$ values ('Preventa 1') $$,
  'anon ve solo etapas de ítems públicos'
);
select throws_ok(
  $$ update public.sellables set price = 1 where name = 'General' $$,
  '42501', null, 'anon no modifica precios'
);
reset role;

-- Dueña de A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is(
  (select count(*) from public.sellables where tenant_id = '10000000-0000-0000-0000-00000000000a'), 4::bigint,
  'la dueña de A ve todos sus ítems, incluidos ocultos y de borradores'
);
select is_empty(
  $$ select * from public.sellables where tenant_id = '10000000-0000-0000-0000-00000000000b' $$,
  'la dueña de A no ve ítems de B'
);
select lives_ok(
  $$ update public.sellables set price = 18000 where id = '30000000-0000-0000-0000-0000000000a1' $$,
  'la dueña de A cambia sus precios'
);
update public.sellables set price = 1 where id = '30000000-0000-0000-0000-0000000000b1';
select throws_ok(
  $$ insert into public.sellables (tenant_id, event_id, kind, name, price, stock)
     values ('10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-0000000000b1', 'ticket', 'Intrusa', 1, 1) $$,
  '42501', null, 'la dueña de A no crea ítems en B'
);
select lives_ok(
  $$ insert into public.price_tiers (tenant_id, sellable_id, name, price, ends_at)
     values ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a2', 'Lanzamiento', 250000, now() + interval '3 days') $$,
  'la dueña de A crea etapas de preventa'
);

-- Staff de A: solo lectura
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
select is(
  (select count(*) from public.sellables where tenant_id = '10000000-0000-0000-0000-00000000000a'), 4::bigint,
  'el staff ve los ítems de su productora'
);
update public.sellables set price = 1 where id = '30000000-0000-0000-0000-0000000000a1';
select is(
  (select price from public.sellables where id = '30000000-0000-0000-0000-0000000000a1'),
  18000, 'el staff no cambia precios'
);
select throws_ok(
  $$ insert into public.price_tiers (tenant_id, sellable_id, name, price, quota)
     values ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a1', 'Staff', 1, 1) $$,
  '42501', null, 'el staff no crea etapas'
);

-- Dueño de B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is(
  (select price from public.sellables where id = '30000000-0000-0000-0000-0000000000b1'),
  8000, 'el precio de B no fue alterado desde A'
);
select results_eq(
  $$ select name from public.sellables where tenant_id = '10000000-0000-0000-0000-00000000000a' order by name $$,
  $$ values ('General'), ('Mesa VIP') $$,
  'el dueño de B ve de A solo lo público'
);

reset role;
select * from finish();
rollback;
