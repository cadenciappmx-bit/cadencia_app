-- Deshacer un canje, en sellos y en cashback. Se revierte al final.
do $$
declare
  u1 uuid := gen_random_uuid(); n public.negocios; emp uuid; out jsonb := '{}'::jsonb;
  cli uuid; k uuid; r jsonb;
  n2 public.negocios; emp2 uuid; cli2 uuid; k2 uuid;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'desh@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- Negocio de sellos: 3 para el premio
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-desh', 'nombre', 'Café Deshacer', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":3,"reward":"1 café gratis","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  emp := public.guardar_personal(n.id, 'Caro', '1234');
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-desh', 'Luis Pérez', '6621110001', '05-14', true);
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select id into cli from public.clientes where negocio_id = n.id;
  execute 'reset role';
  update public.clientes set saldo = 3 where id = cli;  -- ya completó su tarjeta
  execute 'set local role authenticated';

  r := public.canjear(cli, null, emp, '1234');
  out := out || jsonb_build_object('1_canje', r->'ok', '2_que_decia', r->>'descripcion');
  execute 'reset role';
  select id into k from public.canjes where cliente_id = cli;
  out := out || jsonb_build_object('3_anoto_lo_consumido', (select puntos from public.canjes where id = k),
                                   '4_saldo_tras_canjear', (select saldo from public.clientes where id = cli));
  execute 'set local role authenticated';

  out := out || jsonb_build_object('5_pin_malo', public.deshacer_canje(k, emp, '0000')->>'motivo');
  out := out || jsonb_build_object('6_deshacer', public.deshacer_canje(k, emp, '1234'));
  execute 'reset role';
  out := out || jsonb_build_object('7_saldo_devuelto', (select saldo from public.clientes where id = cli),
    '8_queda_registrado', (select jsonb_build_object('por', deshecha_por, 'cuando', deshecha_en is not null) from public.canjes where id = k));
  execute 'set local role authenticated';
  out := out || jsonb_build_object('9_dos_veces', public.deshacer_canje(k, emp, '1234')->>'motivo');

  -- Fuera de la ventana de minutos
  execute 'reset role';
  update public.canjes set deshecha_en = null, deshecha_por = null, en = now() - interval '2 hours' where id = k;
  execute 'set local role authenticated';
  out := out || jsonb_build_object('10_tarde', public.deshacer_canje(k, emp, '1234')->>'motivo');

  -- Un vencimiento no se deshace desde el mostrador
  execute 'reset role';
  insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, tipo)
  values (n.id, cli, 'Vencieron 2', 2, 'vencimiento') returning id into k2;
  execute 'set local role authenticated';
  out := out || jsonb_build_object('11_vencimiento', public.deshacer_canje(k2, emp, '1234')->>'motivo');

  -- Cashback: devuelve pesos
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-desh2', 'nombre', 'Spa Deshacer', 'giro', 'spa', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"cashback","cashbackPct":10,"minSaldoUsoCentavos":1000,"goal":0,"reward":"","unidad":"peso","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  emp2 := public.guardar_personal(n2.id, 'Beto', '4321');
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-desh2', 'Mónica Ruiz', '6622220002', '01-01', true);
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select id into cli2 from public.clientes where negocio_id = n2.id;
  execute 'reset role';
  update public.clientes set saldo_centavos = 5000 where id = cli2;
  execute 'set local role authenticated';
  r := public.canjear(cli2, 3000, emp2, '4321');
  execute 'reset role';
  select id into k2 from public.canjes where cliente_id = cli2 and tipo = 'canje';
  out := out || jsonb_build_object('12_cashback_usado', r->>'descripcion',
    '13_saldo_tras_usar', (select saldo_centavos from public.clientes where id = cli2));
  execute 'set local role authenticated';
  out := out || jsonb_build_object('14_deshacer_cashback', public.deshacer_canje(k2, emp2, '4321')->'devuelto');
  execute 'reset role';
  out := out || jsonb_build_object('15_saldo_restituido', (select saldo_centavos from public.clientes where id = cli2));

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
