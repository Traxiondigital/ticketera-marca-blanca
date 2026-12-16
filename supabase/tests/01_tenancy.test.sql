begin;
select plan(38);

-- ---------------------------------------------------------------------------
-- Datos: dos productoras (A y B), cada una con su equipo, un superadmin y un extraño.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'duena-a@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'admin-a@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'staff-a@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'dueno-b@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000c1', 'super@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000d1', 'nueva@test.cl', now()),
  ('00000000-0000-0000-0000-0000000000d2', 'sin-verificar@test.cl', null);

insert into public.tenants (id, slug, name) values
  ('10000000-0000-0000-0000-00000000000a', 'productora-a', 'Productora A'),
  ('10000000-0000-0000-0000-00000000000b', 'productora-b', 'Productora B');

insert into public.tenant_members (tenant_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', 'admin'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a3', 'staff'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'owner');

insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000c1');

insert into public.tenant_domains (tenant_id, hostname, verified_at) values
  ('10000000-0000-0000-0000-00000000000b', 'entradas.productora-b.cl', now()),
  ('10000000-0000-0000-0000-00000000000a', 'pendiente.productora-a.cl', null);

-- ---------------------------------------------------------------------------
-- Estructura
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.tenants'::regclass, 'public.tenant_domains'::regclass,
     'public.tenant_members'::regclass, 'public.platform_admins'::regclass,
     'public.tenant_invitations'::regclass, 'public.audit_log'::regclass)),
  'todas las tablas tienen RLS activo'
);
select throws_ok(
  $$ insert into public.tenants (slug, name) values ('admin', 'Reservado') $$,
  '23514', null, 'no se puede usar un slug reservado'
);
select throws_ok(
  $$ insert into public.tenants (slug, name, fee_bps) values ('otra-mas', 'X', -1) $$,
  '23514', null, 'la comisión no puede ser negativa'
);

-- ---------------------------------------------------------------------------
-- Público anónimo
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.tenants $$, '42501', null, 'anon no lee la tabla tenants');
select is(
  (select name from public.resolve_tenant(p_slug => 'productora-a')),
  'Productora A', 'anon resuelve la marca por slug'
);
select is(
  (select slug from public.resolve_tenant(p_hostname => 'ENTRADAS.productora-b.cl')),
  'productora-b', 'anon resuelve la marca por dominio propio verificado'
);
select is_empty(
  $$ select * from public.resolve_tenant(p_hostname => 'pendiente.productora-a.cl') $$,
  'un dominio sin verificar no resuelve'
);
select throws_ok(
  $$ select public.admin_create_tenant('x-anon', 'X', 'x@test.cl') $$,
  '42501', null, 'anon no puede ejecutar funciones de superadmin'
);
reset role;

-- ---------------------------------------------------------------------------
-- Aislamiento: la dueña de A solo ve A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

select results_eq(
  $$ select slug from public.tenants order by slug $$,
  $$ values ('productora-a') $$,
  'la dueña de A solo ve su productora'
);
select is(
  (select count(*) from public.tenant_members), 3::bigint,
  'la dueña de A solo ve a su equipo'
);
select is_empty(
  $$ select * from public.tenant_domains where tenant_id = '10000000-0000-0000-0000-00000000000b' $$,
  'la dueña de A no ve dominios de B'
);
select is_empty($$ select * from public.platform_admins $$, 'la dueña de A no ve quién es superadmin');

select results_eq(
  $$ select email, role from public.list_tenant_members('10000000-0000-0000-0000-00000000000a') order by email $$,
  $$ values ('admin-a@test.cl', 'admin'), ('duena-a@test.cl', 'owner'), ('staff-a@test.cl', 'staff') $$,
  'la dueña de A lista a su equipo con correos'
);
select throws_ok(
  $$ select * from public.list_tenant_members('10000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'la dueña de A no puede listar el equipo de B'
);

-- Edita su marca, pero no la de B ni su propia comisión.
update public.tenants set primary_color = '#ff0066' where slug = 'productora-a';
select is(
  (select primary_color from public.tenants where slug = 'productora-a'),
  '#ff0066', 'la dueña de A edita la marca de A'
);
update public.tenants set name = 'Hackeada' where id = '10000000-0000-0000-0000-00000000000b';
select throws_ok(
  $$ update public.tenants set fee_bps = 0 where slug = 'productora-a' $$,
  '42501', null, 'la dueña de A no puede cambiar su comisión'
);
select throws_ok(
  $$ select public.admin_set_tenant_fee('10000000-0000-0000-0000-00000000000a', 0) $$,
  '42501', null, 'la dueña de A no puede usar la función de comisión'
);
select throws_ok(
  $$ insert into public.tenant_members (tenant_id, user_id, role)
     values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000a1', 'owner') $$,
  '42501', null, 'nadie se agrega a sí mismo a otra productora'
);

-- Invitaciones
select lives_ok(
  $$ select public.invite_member('10000000-0000-0000-0000-00000000000a', 'Nueva@Test.cl', 'staff') $$,
  'la dueña de A invita staff'
);
select throws_ok(
  $$ select public.invite_member('10000000-0000-0000-0000-00000000000a', 'otra@test.cl', 'owner') $$,
  '42501', null, 'la dueña no puede invitar a otro dueño'
);
select throws_ok(
  $$ select public.invite_member('10000000-0000-0000-0000-00000000000b', 'nueva@test.cl', 'staff') $$,
  '42501', null, 'la dueña de A no invita gente a B'
);
select throws_ok(
  $$ select public.invite_member('10000000-0000-0000-0000-00000000000a', 'staff-a@test.cl', 'admin') $$,
  '23505', null, 'no se invita a quien ya es del equipo'
);
select lives_ok(
  $$ select public.invite_member('10000000-0000-0000-0000-00000000000a', 'sin-verificar@test.cl', 'staff') $$,
  'se puede invitar un correo aún sin verificar'
);

-- Admin de A: solo invita staff
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select throws_ok(
  $$ select public.invite_member('10000000-0000-0000-0000-00000000000a', 'otro-admin@test.cl', 'admin') $$,
  '42501', null, 'un admin no puede invitar a otro admin'
);

-- Staff de A: ve la productora pero no la edita ni ve invitaciones
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
update public.tenants set name = 'Cambiada por staff' where slug = 'productora-a';
select is(
  (select name from public.tenants where slug = 'productora-a'),
  'Productora A', 'el staff no puede editar la productora'
);
select is_empty($$ select * from public.tenant_invitations $$, 'el staff no ve invitaciones');
delete from public.tenant_members where user_id = '00000000-0000-0000-0000-0000000000a2';
select is(
  (select count(*) from public.tenant_members where tenant_id = '10000000-0000-0000-0000-00000000000a'),
  3::bigint, 'el staff no puede quitar a otros miembros'
);

-- Dueño de B: no ve nada de A, y su productora sigue intacta
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select results_eq(
  $$ select name from public.tenants $$,
  $$ values ('Productora B') $$,
  'el dueño de B solo ve B, y su nombre no fue alterado desde A'
);
select is_empty($$ select * from public.tenant_invitations $$, 'el dueño de B no ve invitaciones de A');
select is_empty($$ select * from public.audit_log $$, 'el dueño de B no ve la auditoría de A');

-- Persona invitada: al entrar, su invitación se convierte en membresía
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
select is_empty($$ select * from public.tenants $$, 'antes de aceptar no ve ninguna productora');
select is(public.accept_pending_invitations(), 1, 'acepta su invitación pendiente');
select results_eq(
  $$ select t.slug, m.role from public.tenants t join public.tenant_members m on m.tenant_id = t.id
     where m.user_id = '00000000-0000-0000-0000-0000000000d1' $$,
  $$ values ('productora-a', 'staff') $$,
  'queda como staff de A'
);
select is(public.accept_pending_invitations(), 0, 'aceptar de nuevo no duplica nada');

-- Correo sin verificar: la invitación no se acepta
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}', true);
select is(public.accept_pending_invitations(), 0, 'un correo sin verificar no acepta invitaciones');

-- Superadmin
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is(
  (select count(*) from public.tenants where slug like 'productora-%'), 2::bigint,
  'el superadmin ve todas las productoras'
);
select lives_ok(
  $$ select public.admin_set_tenant_fee('10000000-0000-0000-0000-00000000000a', 350) $$,
  'el superadmin cambia la comisión'
);
select results_eq(
  $$ select (details->>'old_fee_bps')::int, (details->>'new_fee_bps')::int
     from public.audit_log where action = 'tenant.fee_changed' $$,
  $$ values (400, 350) $$,
  'el cambio de comisión queda auditado con el valor anterior y el nuevo'
);

reset role;
select * from finish();
rollback;
