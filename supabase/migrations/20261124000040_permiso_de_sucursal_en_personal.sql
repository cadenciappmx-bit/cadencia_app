-- Reparar el inicio de sesión: "permission denied for table personal".
--
-- `personal` no da permiso de lectura sobre la tabla, sino sobre columnas
-- concretas, y es a propósito: así `pin_hash` no se puede leer nunca, ni
-- aunque una regla de fila lo permitiera. Al agregarle `sucursal_id` no le di
-- permiso, y en cuanto la app la pidió, Postgres negó la tabla entera.
--
-- La lección, para la próxima columna: en esta tabla, agregar una columna son
-- dos pasos. El primero sin el segundo tira el panel de todos los dueños.

grant select (sucursal_id) on public.personal to authenticated;
