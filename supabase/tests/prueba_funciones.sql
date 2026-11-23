-- Prueba de punta a punta. Todo corre en una transacción que se revierte al final
-- (el "raise exception" devuelve el resultado y deshace los cambios).
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; emp uuid; r jsonb; tok text; cli uuid; vis uuid; out jsonb := '{}'::jsonb; k jsonb; cnt int;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'prueba1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'prueba2@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1), (u2);
  -- Dueño 1
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-cafe', 'nombre', 'Café Prueba', 'giro', 'cafeteria', 'config', '{"modoDemo": true}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":3,"reward":"1 café","unidad":"sello","vence":{"activo":false,"modo":"inactividad","dias":45,"avisoDias":15}}'::jsonb,
    'reglas', '{"maxVisitasDia":1,"montoMinimo":50,"montoMaximo":2000,"ticket":"opcional","ticketUnico":true,"deshacerMinutos":15}'::jsonb), 'Uziel');
  emp := public.guardar_personal(n.id, 'Ana', '1234');
  out := out || jsonb_build_object('1_negocio', n.slug);

  -- Cliente anónimo se une
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.unirse('prueba-cafe', 'Luis Pérez', '662 111 2233', '05-14', true); tok := r->>'token';
  out := out || jsonb_build_object('2_unirse_ok', r->'ok', '3_repetido', public.unirse('prueba-cafe', 'Otro', '6621112233', '01-01', true));
  begin perform count(*) from public.clientes; out := out || '{"4_anon_lee_clientes":"SI (MAL)"}';
  exception when others then out := out || jsonb_build_object('4_anon_lee_clientes', 'bloqueado: ' || sqlerrm); end;

  -- Personal registra visitas con reglas
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select id into cli from public.clientes where negocio_id = n.id;
  out := out || jsonb_build_object('4b_cliente_visible', cli is not null);
  out := out || jsonb_build_object('5_pin_malo', public.registrar_visita(cli, 80, null, emp, '9999')->'motivo');
  out := out || jsonb_build_object('6_monto_bajo', public.registrar_visita(cli, 30, null, emp, '1234')->'motivo');
  r := public.registrar_visita(cli, 80, 'T-1', emp, '1234'); vis := (r->>'visita_id')::uuid;
  out := out || jsonb_build_object('7_visita', r - 'visita_id', '8_segunda_hoy', public.registrar_visita(cli, 90, 'T-2', emp, '1234')->'motivo');
  out := out || jsonb_build_object('9_deshacer', public.deshacer_visita(vis, emp, '1234'));
  out := out || jsonb_build_object('10_ticket_repetido_tras_deshacer', public.registrar_visita(cli, 80, 't-1', emp, '1234')->'ok');
  update public.clientes set saldo = 3 where id = cli; -- debe fallar: escritura directa bloqueada
exception
  when insufficient_privilege then
    out := out || jsonb_build_object('11_update_directo', 'bloqueado: ' || sqlerrm);
    -- seguimos con canje y RLS
    perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
    raise exception 'RESULTADO %', out::text;
end $$;
