-- Que el panel pueda leer lo que lee.
--
-- Esta prueba existe por un error que tiró el inicio de sesión de todos los
-- dueños: `personal` no da permiso sobre la tabla sino sobre columnas sueltas
-- —a propósito, para que `pin_hash` no se pueda leer nunca—, le agregué
-- `sucursal_id` sin darle permiso, y en cuanto la app la pidió, Postgres negó
-- la tabla entera.
--
-- Aquí se leen exactamente las mismas columnas que pide `loadOwnerData`. Si
-- mañana alguien agrega una columna y olvida el permiso, esto truena aquí y
-- no en la cara del dueño.
do $$
declare
  u uuid := gen_random_uuid(); n public.negocios; v_n int; out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u, 'authenticated', 'authenticated', 'perm@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object('slug','perm-uno','nombre','Café Permisos','giro','cafeteria',
    'config','{}'::jsonb,'lealtad','{"mecanica":"sellos","goal":6,"reward":"café","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');

  -- Las mismas consultas del panel, una por una.
  select count(*) into v_n from (select * from public.negocios) t;
  out := out || jsonb_build_object('1_negocios', 'se lee');
  select count(*) into v_n from (select id, negocio_id, nombre, activo, sucursal_id from public.personal) t;
  out := out || jsonb_build_object('2_personal', 'se lee');
  select count(*) into v_n from (select * from public.clientes) t;
  out := out || jsonb_build_object('3_clientes', 'se lee');
  select count(*) into v_n from (select * from public.visitas) t;
  out := out || jsonb_build_object('4_visitas', 'se lee');
  select count(*) into v_n from (select * from public.canjes) t;
  out := out || jsonb_build_object('5_canjes', 'se lee');
  select count(*) into v_n from (select * from public.paquetes_cliente) t;
  out := out || jsonb_build_object('6_paquetes', 'se lee');
  select count(*) into v_n from (select * from public.opiniones) t;
  out := out || jsonb_build_object('7_opiniones', 'se lee');
  select count(*) into v_n from (select * from public.contactos) t;
  out := out || jsonb_build_object('8_contactos', 'se lee');
  select count(*) into v_n from (select * from public.toques) t;
  out := out || jsonb_build_object('9_toques', 'se lee');
  select count(*) into v_n from (select * from public.sucursales) t;
  out := out || jsonb_build_object('10_sucursales', 'se lee');
  select count(*) into v_n from (select negocio_id, rol, sucursal_id from public.miembros) t;
  out := out || jsonb_build_object('11_miembros', 'se lee');
  select count(*) into v_n from (select * from public.cobros) t;
  out := out || jsonb_build_object('12_cobros', 'se lee');

  -- Y lo que no se debe poder leer, sigue sin poderse.
  begin
    select count(*) into v_n from (select pin_hash from public.personal) t;
    out := out || jsonb_build_object('13_el_pin', 'SE LEE, MAL');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('13_el_pin', 'sigue escondido');
  end;
  begin
    select count(*) into v_n from (select intentos_fallidos from public.personal) t;
    out := out || jsonb_build_object('14_los_intentos', 'SE LEEN, MAL');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('14_los_intentos', 'siguen escondidos');
  end;
  execute 'reset role';

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
