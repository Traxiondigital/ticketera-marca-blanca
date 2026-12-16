begin;
select plan(21);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'duena-a@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'staff-a@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'dueno-b@test.cl', now());

insert into public.tenants (id, slug, name, status) values
  ('10000000-0000-0000-0000-00000000000a', 'productora-a', 'Productora A', 'active'),
  ('10000000-0000-0000-0000-00000000000b', 'productora-b', 'Productora B', 'active'),
  ('10000000-0000-0000-0000-00000000000c', 'productora-c', 'Suspendida', 'suspended');

insert into public.tenant_members (tenant_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a3', 'staff'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'owner');

insert into public.events (id, tenant_id, slug, title, starts_at, status) values
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'fiesta-publicada', 'Fiesta publicada', now() + interval '10 days', 'published'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'fiesta-borrador', 'Fiesta borrador', now() + interval '20 days', 'draft'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'evento-b', 'Borrador de B', now() + interval '5 days', 'draft'),
  ('20000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000c', 'evento-c', 'Publicado de suspendida', now() + interval '5 days', 'published');

-- Restricciones
select throws_ok(
  $$ insert into public.events (tenant_id, slug, title, starts_at)
     values ('10000000-0000-0000-0000-00000000000a', 'fiesta-publicada', 'Repetida', now()) $$,
  '23505', null, 'el slug no se repite dentro de una productora'
);
select lives_ok(
  $$ insert into public.events (tenant_id, slug, title, starts_at)
     values ('10000000-0000-0000-0000-00000000000b', 'fiesta-publicada', 'Mismo slug en B', now()) $$,
  'dos productoras pueden usar el mismo slug'
);
select throws_ok(
  $$ insert into public.events (tenant_id, slug, title, starts_at, ends_at)
     values ('10000000-0000-0000-0000-00000000000a', 'al-reves', 'X', now(), now() - interval '1 hour') $$,
  '23514', null, 'el término no puede ser anterior al inicio'
);

-- Público anónimo
set local role anon;
select results_eq(
  $$ select title from public.events where tenant_id::text like '10000000-%' order by title $$,
  $$ values ('Fiesta publicada') $$,
  'anon solo ve eventos publicados de productoras activas'
);
select throws_ok(
  $$ insert into public.events (tenant_id, slug, title, starts_at)
     values ('10000000-0000-0000-0000-00000000000a', 'anon', 'Anon', now()) $$,
  '42501', null, 'anon no crea eventos'
);
reset role;

-- Dueña de A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is(
  (select count(*) from public.events where tenant_id = '10000000-0000-0000-0000-00000000000a'), 2::bigint,
  'la dueña de A ve sus borradores y publicados'
);
select is_empty(
  $$ select * from public.events where tenant_id = '10000000-0000-0000-0000-00000000000b' $$,
  'la dueña de A no ve borradores de B'
);
select lives_ok(
  $$ insert into public.events (tenant_id, slug, title, starts_at)
     values ('10000000-0000-0000-0000-00000000000a', 'nueva', 'Nueva', now() + interval '1 day') $$,
  'la dueña de A crea eventos en A'
);
select throws_ok(
  $$ insert into public.events (tenant_id, slug, title, starts_at)
     values ('10000000-0000-0000-0000-00000000000b', 'intrusa', 'Intrusa', now()) $$,
  '42501', null, 'la dueña de A no crea eventos en B'
);
update public.events set title = 'Hackeado' where id = '20000000-0000-0000-0000-0000000000b1';
select throws_ok(
  $$ update public.events set tenant_id = '10000000-0000-0000-0000-00000000000b'
     where id = '20000000-0000-0000-0000-0000000000a2' $$,
  '42501', null, 'no se puede mover un evento a otra productora'
);
delete from public.events where id = '20000000-0000-0000-0000-0000000000a1';
select is(
  (select count(*) from public.events where id = '20000000-0000-0000-0000-0000000000a1'), 1::bigint,
  'un evento publicado no se puede borrar'
);
delete from public.events where slug = 'nueva' and tenant_id = '10000000-0000-0000-0000-00000000000a';
select is_empty(
  $$ select * from public.events where slug = 'nueva' and tenant_id = '10000000-0000-0000-0000-00000000000a' $$,
  'un borrador sí se puede borrar'
);

-- Flyers: solo dentro de la carpeta de su productora
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('flyers', '10000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a1/flyer.jpg') $$,
  'la dueña de A sube un flyer a su carpeta'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('flyers', '10000000-0000-0000-0000-00000000000b/x/flyer.jpg') $$,
  '42501', null, 'la dueña de A no sube flyers a la carpeta de B'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('flyers', 'suelto.jpg') $$,
  '42501', null, 'no se suben flyers fuera de una carpeta de productora'
);

-- Staff de A: solo lectura
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
select is(
  (select count(*) from public.events where tenant_id = '10000000-0000-0000-0000-00000000000a'), 2::bigint,
  'el staff ve los eventos de su productora'
);
select throws_ok(
  $$ insert into public.events (tenant_id, slug, title, starts_at)
     values ('10000000-0000-0000-0000-00000000000a', 'staff', 'Staff', now()) $$,
  '42501', null, 'el staff no crea eventos'
);
update public.events set title = 'Cambiado por staff' where id = '20000000-0000-0000-0000-0000000000a2';
select is(
  (select title from public.events where id = '20000000-0000-0000-0000-0000000000a2'),
  'Fiesta borrador', 'el staff no edita eventos'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('flyers', '10000000-0000-0000-0000-00000000000a/x/staff.jpg') $$,
  '42501', null, 'el staff no sube flyers'
);

-- Dueño de B: su borrador quedó intacto y ve el evento publicado de A como público
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is(
  (select title from public.events where id = '20000000-0000-0000-0000-0000000000b1'),
  'Borrador de B', 'el borrador de B no fue alterado desde A'
);
select results_eq(
  $$ select title from public.events where tenant_id = '10000000-0000-0000-0000-00000000000a' $$,
  $$ values ('Fiesta publicada') $$,
  'el dueño de B ve de A solo lo publicado'
);

reset role;
select * from finish();
rollback;
