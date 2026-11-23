-- Varias recompensas en la misma tarjeta. Se revierte al final.
do $$
declare
  u1 uuid := gen_random_uuid(); n public.negocios; emp uuid; cli uuid; k uuid; r jsonb; out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'tramos@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- Tarjeta de 6 visitas, con premio a la 3 y a la 5
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-tramos', 'nombre', 'Café Tramos', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', jsonb_build_object('mecanica','sellos','goal',6,'reward','1 café gratis','unidad','visita',
                                  'premios', jsonb_build_array(jsonb_build_object('en',3,'que','20% de descuento'),
                                                               jsonb_build_object('en',5,'que','Un pan gratis')),
                                  'vence', jsonb_build_object('activo', false)),
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  emp := public.guardar_personal(n.id, 'Ana', '1234');
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-tramos', 'Lucía Beltrán', '5216621110001', '05-14', true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id = n.id;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);

  -- 1) Con 2 visitas todavía no alcanza el premio de la 3
  execute 'reset role';
  update public.clientes set saldo = 2 where id = cli;
  execute 'set local role authenticated';
  out := out || jsonb_build_object('1_aun_no', public.canjear(cli, null, emp, '1234', 3)->>'motivo');
  out := out || jsonb_build_object('2_premio_inventado', public.canjear(cli, null, emp, '1234', 4)->>'motivo');

  -- 2) Con 3, sí: y no le quita sellos
  execute 'reset role';
  update public.clientes set saldo = 3 where id = cli;
  execute 'set local role authenticated';
  r := public.canjear(cli, null, emp, '1234', 3);
  out := out || jsonb_build_object('3_se_entrega', r - 'saldo_centavos');
  execute 'reset role';
  out := out || jsonb_build_object('4_no_gasta_sellos', (select saldo from public.clientes where id = cli),
                                   '5_queda_marcado', (select premios_usados from public.clientes where id = cli));
  execute 'set local role authenticated';
  out := out || jsonb_build_object('6_no_dos_veces', public.canjear(cli, null, emp, '1234', 3)->>'motivo');

  -- 3) Todavía no puede cerrar la tarjeta
  out := out || jsonb_build_object('7_no_cierra_aun', public.canjear(cli, null, emp, '1234')->>'motivo');

  -- 4) Deshacer el premio de tramo lo devuelve a estar disponible
  execute 'reset role';
  select id into k from public.canjes where cliente_id = cli and tipo = 'tramo';
  execute 'set local role authenticated';
  out := out || jsonb_build_object('8_deshacer_tramo', public.deshacer_canje(k, emp, '1234')->'ok');
  execute 'reset role';
  out := out || jsonb_build_object('9_vuelve_a_estar', (select premios_usados from public.clientes where id = cli));
  execute 'set local role authenticated';
  out := out || jsonb_build_object('10_se_puede_otra_vez', public.canjear(cli, null, emp, '1234', 3)->'ok');

  -- 5) Al cerrar la tarjeta, los tramos se reinician
  execute 'reset role';
  update public.clientes set saldo = 6 where id = cli;
  execute 'set local role authenticated';
  perform public.canjear(cli, null, emp, '1234', 5);
  execute 'reset role';
  out := out || jsonb_build_object('11_dos_tramos_dados', (select premios_usados from public.clientes where id = cli));
  execute 'set local role authenticated';
  r := public.canjear(cli, null, emp, '1234');
  out := out || jsonb_build_object('12_cierra', r->>'descripcion');
  execute 'reset role';
  out := out || jsonb_build_object('13_saldo_tras_cerrar', (select saldo from public.clientes where id = cli),
                                   '14_tramos_reiniciados', (select premios_usados from public.clientes where id = cli));

  -- 6) Y si se deshace ese cierre, vuelven los tramos como estaban
  select id into k from public.canjes where cliente_id = cli and tipo = 'canje' and deshecha_en is null;
  execute 'set local role authenticated';
  out := out || jsonb_build_object('15_deshacer_cierre', public.deshacer_canje(k, emp, '1234')->'devuelto');
  execute 'reset role';
  out := out || jsonb_build_object('16_saldo_de_vuelta', (select saldo from public.clientes where id = cli),
                                   '17_tramos_de_vuelta', (select premios_usados from public.clientes where id = cli));

  -- 7) Un negocio sin premios de tramo sigue igual que siempre
  execute 'set local role authenticated';
  out := out || jsonb_build_object('18_tras_deshacer_sigue_dado', public.canjear(cli, null, emp, '1234', 3)->>'motivo');

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
