-- El pase de Apple Wallet: registro del iPhone, qué cambió y quién puede verlo.
-- Todo se revierte al final.
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios; emp uuid;
  cli uuid; cli2 uuid; tok text; tok2 text; ser text; ser2 text;
  apa text := 'aparato-de-lucia-0001'; apa2 text := 'aparato-de-otro-0002';
  antes timestamptz; r jsonb; out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'apple1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'apple2@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1), (u2);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-apple', 'nombre', 'Café Apple', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":5,"reward":"1 café gratis","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  emp := public.guardar_personal(n.id, 'Ana', '1234');

  -- Un segundo negocio con otro dueño, para probar el aislamiento.
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-apple2', 'nombre', 'Spa Apple', 'giro', 'spa', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":5,"reward":"1 masaje","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Otro');

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  tok  := public.unirse('prueba-apple',  'Lucía Beltrán', '5216621110001', '05-14', true)->>'token';
  tok2 := public.unirse('prueba-apple2', 'Mario Soto',    '5216622220002', '03-20', true)->>'token';
  execute 'reset role';
  select id, 'prueba-apple-'  || codigo into cli,  ser  from public.clientes where negocio_id = n.id;
  select id, 'prueba-apple2-' || codigo into cli2, ser2 from public.clientes where negocio_id = n2.id;

  -- 1) Nadie registra un pase sin el token de esa tarjeta
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('1_sin_token', public.apple_registrar('x', ser, apa, 'push-de-lucia-01')->>'motivo');
  out := out || jsonb_build_object('2_serial_de_otro', public.apple_registrar(tok, ser2, apa, 'push-de-lucia-01')->>'motivo');
  out := out || jsonb_build_object('3_aparato_raro', public.apple_registrar(tok, ser, 'no', 'push-de-lucia-01')->>'motivo');
  out := out || jsonb_build_object('4_aviso_raro', public.apple_registrar(tok, ser, apa, 'corto')->>'motivo');

  -- 2) El iPhone registra su pase
  r := public.apple_registrar(tok, ser, apa, 'push-de-lucia-01');
  out := out || jsonb_build_object('5_registro', r);
  r := public.apple_registrar(tok, ser, apa, 'push-de-lucia-02');
  out := out || jsonb_build_object('6_otra_vez_no_es_nuevo', r->'nuevo');
  execute 'reset role';
  out := out || jsonb_build_object('7_guardado', (select jsonb_build_object('push', push_token, 'cliente', cliente_id = cli, 'negocio', negocio_id = n.id)
                                                    from public.pases_apple where dispositivo = apa and ser = ser));

  -- 3) Qué pases cambiaron
  execute 'set local role anon';
  out := out || jsonb_build_object('8_lista_todo', public.apple_seriales(apa, null)->'seriales');
  out := out || jsonb_build_object('9_nada_nuevo', public.apple_seriales(apa, now())->'seriales');

  -- Dentro de una transacción `now()` no avanza, así que la tarjeta se envejece
  -- a mano para que la visita de abajo sí quede "después".
  execute 'reset role';
  antes := now() - interval '30 minutes';
  update public.clientes set actualizado_en = now() - interval '1 hour' where id = cli;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.registrar_visita(cli, null, null, emp, '1234');
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('10_tras_la_visita', public.apple_seriales(apa, antes)->'seriales');
  out := out || jsonb_build_object('11_la_tarjeta', public.apple_tarjeta(tok, ser) - 'id' - 'negocio_id' - 'actualizado_en' - 'codigo');
  out := out || jsonb_build_object('12_tarjeta_de_otro', public.apple_tarjeta(tok, ser2));

  -- 4) Cada aparato ve solo lo suyo
  perform public.apple_registrar(tok2, ser2, apa2, 'push-de-mario-01');
  out := out || jsonb_build_object('13_otro_aparato', public.apple_seriales(apa2, null)->'seriales',
                                   '14_el_mio_sigue_solo', public.apple_seriales(apa, null)->'seriales');

  -- 5) Quién puede leer la tabla: cada dueño, solo lo de su negocio
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('15_su_dueno_ve', (select count(*) from public.pases_apple));
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('16_el_otro_dueno_ve', (select count(*) from public.pases_apple));
  execute 'reset role';
  out := out || jsonb_build_object('17_anon_puede_leer_la_tabla', has_table_privilege('anon', 'public.pases_apple', 'select'),
                                   '18_el_dueno_puede_escribir', has_table_privilege('authenticated', 'public.pases_apple', 'insert'));

  -- 6) Borrar el pase
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('19_borrar_sin_token', public.apple_borrar('x', ser, apa)->>'motivo');
  out := out || jsonb_build_object('20_borrar', public.apple_borrar(tok, ser, apa)->'ok');
  execute 'reset role';
  out := out || jsonb_build_object('21_ya_no_esta', not exists (select 1 from public.pases_apple where dispositivo = apa));

  -- 6b) El negocio limpia los registros que Apple ya no reconoce
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.apple_registrar(tok, ser, apa, 'push-de-lucia-03');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    perform public.apple_depurar(cli, array[apa]);
    out := out || jsonb_build_object('22_otro_dueno_depura', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('22_otro_dueno_depura', 'sin permiso');
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('23_su_dueno_depura', public.apple_depurar(cli, array[apa])->'borrados');
  execute 'reset role';

  -- 7) La marca de cambio solo se mueve con lo que ve el pase
  update public.clientes set actualizado_en = now() - interval '1 hour' where id = cli;
  update public.clientes set telefono = '5216621119999' where id = cli;
  out := out || jsonb_build_object('24_el_telefono_no_mueve_el_pase',
    (select actualizado_en from public.clientes where id = cli) = now() - interval '1 hour');
  update public.clientes set nombre = 'Lucía B.' where id = cli;
  out := out || jsonb_build_object('25_el_nombre_si', (select actualizado_en from public.clientes where id = cli) = now());

  -- 8) Cerrar sesión en el navegador no mata el pase de la cartera
  --    (era un hueco de verdad: el iPhone recibía 401 para siempre y la
  --     tarjeta se quedaba congelada en lo que decía ese día)
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.apple_registrar(tok, ser, apa, 'push-de-lucia-04');
  perform public.apple_tarjeta(tok, ser);
  execute 'reset role';
  out := out || jsonb_build_object('26_el_pase_guardo_su_llave',
    (select count(*) from public.pases_token where cliente_id = cli));

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.salir(tok);
  execute 'reset role';
  out := out || jsonb_build_object(
    '27_la_sesion_se_fue', (select count(*) from public.sesiones_cliente where cliente_id = cli),
    '28_pero_el_pase_sigue', public.apple_tarjeta(tok, ser) is not null,
    '29_y_el_iphone_lo_ve', public.apple_seriales(apa)->'seriales');

  -- 9) Cambiarle el teléfono sí lo tumba: esa tarjeta ya no es de quien la trae
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  emp := public.guardar_personal(n.id, 'Caro', '2468');
  out := out || jsonb_build_object('29b_cambio', public.cambiar_telefono(cli, '5216621118888', emp, '2468')->'ok');
  execute 'reset role';
  out := out || jsonb_build_object(
    '30_la_llave_se_fue', (select count(*) from public.pases_token where cliente_id = cli),
    '31_y_el_pase_ya_no_sirve', public.apple_tarjeta(tok, ser) is null,
    '32_ni_el_registro', (select count(*) from public.pases_apple where cliente_id = cli));

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
