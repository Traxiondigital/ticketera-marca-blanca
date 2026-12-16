-- Datos de ejemplo SOLO para desarrollo local (se cargan con `npm run db:reset`).
-- Nunca se aplican en producción.

-- Superadmin local: entra en /login con este correo; el enlace llega a Mailpit (http://127.0.0.1:54324).
insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000aaaa', 'authenticated', 'authenticated',
  'superadmin@local.test', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');

insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
values ('00000000-0000-0000-0000-00000000aaaa', '00000000-0000-0000-0000-00000000aaaa',
  '{"sub":"00000000-0000-0000-0000-00000000aaaa","email":"superadmin@local.test","email_verified":true}', 'email', now(), now());

insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-00000000aaaa');

-- Productora de ejemplo: http://demo.localhost:3000
insert into public.tenants (slug, name, primary_color) values ('demo', 'Productora Demo', '#7c3aed');
insert into public.tenant_invitations (tenant_id, email, role)
select id, 'duena@local.test', 'owner' from public.tenants where slug = 'demo';
