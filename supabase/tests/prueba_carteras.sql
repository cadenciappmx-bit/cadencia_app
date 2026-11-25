-- La red que atrapa las tarjetas que cambiaron sin que su cartera se entere.
-- Lo que de verdad se quiere probar es el caso que no cubre ningún otro
-- camino: el vencimiento de saldos, que corre de madrugada dentro de la base.
-- Todo se revierte al final.
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios; cli uuid; cli2 uuid; tok text; ser text;
  apa text := 'aparato-carteras-01'; llave text; emp uuid; out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'cart1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'cart2@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u2);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-cart', 'nombre', 'Café Cartera', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"1 café gratis","unidad":"visita","vence":{"activo":true,"modo":"inactividad","dias":30}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-cart2', 'nombre', 'Otro', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"algo","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Otro');
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  tok := public.unirse('prueba-cart', 'Lucía Beltrán', '5216621110001', '05-14', true)->>'token';
  perform public.unirse('prueba-cart2', 'Otro Cliente', '5216621110002', '05-14', true);
  execute 'reset role';
  select id, 'prueba-cart-' || codigo into cli, ser from public.clientes where negocio_id = n.id;
  select id into cli2 from public.clientes where negocio_id = n2.id;
  execute 'set local role anon';
  perform public.apple_registrar(tok, ser, apa, 'push-carteras-0001');
  execute 'reset role';

  select a.valor into llave from public.ajustes_privados a where a.clave = 'cron_clave';

  -- Punto de partida: nadie debe nada
  update public.clientes set carteras_en = now() where id in (cli, cli2);
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('1_al_principio_nada',
    (select count(*) from public.tarjetas_pendientes(llave) where slug like 'prueba-cart%'));

  -- 1) Sin la llave del reloj no contesta (y no es que conteste vacío)
  begin
    perform * from public.tarjetas_pendientes('no-es-la-llave');
    out := out || jsonb_build_object('2_sin_llave', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('2_sin_llave', 'sin permiso');
  end;
  out := out || jsonb_build_object('3_pases_sin_llave', (select count(*) from public.pases_del_cliente('no-es-la-llave', cli)));
  execute 'reset role';

  -- 2) El caso de verdad: el saldo se vence de madrugada, sin navegador
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  emp := public.guardar_personal(n.id, 'Caro', '2468');
  perform public.registrar_visita(cli, null, null, emp, '2468');
  execute 'reset role';
  update public.clientes set carteras_en = now() where id = cli;      -- el escáner ya avisó
  update public.visitas set en = now() - interval '90 days' where cliente_id = cli;
  update public.clientes set inscrito_en = now() - interval '120 days',
                             actualizado_en = now() - interval '90 days' where id = cli;
  update public.clientes set carteras_en = now() - interval '90 days' where id = cli;

  out := out || jsonb_build_object('4_antes_de_vencer', (select saldo from public.clientes where id = cli));
  -- Como lo corre pg_cron: sin nadie con sesión iniciada, y para todos.
  perform set_config('request.jwt.claims', '', true);
  perform public.aplicar_vencimientos(null);
  out := out || jsonb_build_object('5_se_vencio', (select saldo from public.clientes where id = cli));

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('6_la_red_lo_atrapa',
    (select count(*) from public.tarjetas_pendientes(llave) where cliente_id = cli));
  out := out || jsonb_build_object('7_con_lo_que_hace_falta',
    (select jsonb_build_object('slug', slug, 'saldo', saldo) from public.tarjetas_pendientes(llave) where cliente_id = cli));
  out := out || jsonb_build_object('8_a_quien_avisarle', (select count(*) from public.pases_del_cliente(llave, cli)));

  -- 3) Avisado no es atendido: sigue saliendo hasta que el iPhone baje el pase.
  --    (Antes esta revisión esperaba 0. Esa creencia —"ya le avisamos, ya
  --    está"— fue la que perdió un aviso el 25 de noviembre.)
  perform public.carteras_al_dia(cli, llave);
  out := out || jsonb_build_object('9_sigue_hasta_que_el_telefono_venga',
    (select count(*) from public.tarjetas_pendientes(llave) where cliente_id = cli));
  execute 'reset role';
  update public.pases_apple set bajado_en = now() where cliente_id = cli;
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('9b_y_cuando_vino_ya_no_sale',
    (select count(*) from public.tarjetas_pendientes(llave) where cliente_id = cli));
  execute 'reset role';

  -- 4) El dueño también puede marcarlo (es lo que hace el escáner), el vecino no
  update public.clientes set nombre = 'Lucía B.' where id = cli;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    perform public.carteras_al_dia(cli);
    out := out || jsonb_build_object('10_el_vecino_marca', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('10_el_vecino_marca', 'sin permiso');
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('11_su_dueno_marca', public.carteras_al_dia(cli));
  execute 'reset role';

  -- 5) Un negocio en pausa: sus tarjetas no se persiguen, y se sabe que es pausa
  --    y no que el pase sea de otro (un 401 lo mataría para siempre)
  update public.clientes set actualizado_en = now() where id = cli2;
  update public.negocios set activo = false where id = n2.id;
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object(
    '12_en_pausa_no_se_persigue', (select count(*) from public.tarjetas_pendientes(llave) where cliente_id = cli2),
    '13_se_sabe_que_es_pausa', public.negocio_en_pausa('prueba-cart2'),
    '14_y_el_que_sigue_vivo_no', public.negocio_en_pausa('prueba-cart'),
    '15_uno_que_no_existe', public.negocio_en_pausa('no-existe-este'));
  execute 'reset role';

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
