begin;
select plan(5);

select has_schema('private');

select ok(
  not has_schema_privilege('anon', 'private', 'usage'),
  'anon no puede usar el esquema private'
);
select ok(
  not has_schema_privilege('authenticated', 'private', 'usage'),
  'authenticated no puede usar el esquema private'
);

select has_function('private', 'set_updated_at', 'existe private.set_updated_at()');

-- El trigger actualiza la fecha al modificar una fila.
create temp table t (id int primary key, note text, updated_at timestamptz not null default '2000-01-01');
create trigger t_set_updated_at before update on t
  for each row execute function private.set_updated_at();
insert into t (id, note) values (1, 'a');
update t set note = 'b' where id = 1;

select ok(
  (select updated_at > '2000-01-01' from t where id = 1),
  'set_updated_at actualiza updated_at al modificar'
);

select * from finish();
rollback;
