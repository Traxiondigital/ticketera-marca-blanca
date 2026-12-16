-- Migración base: piezas compartidas por todas las tablas que vendrán después.

-- Esquema para funciones internas. No se expone por la API: solo lo usa el servidor
-- y las políticas RLS.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Las funciones nuevas no quedan ejecutables por cualquiera: cada permiso se da a propósito.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- Mantiene `updated_at` al día. Se conecta como trigger en cada tabla que tenga esa columna.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
