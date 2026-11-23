-- La limpieza de la hora: que un aviso vencido sí se vaya a apagar, que solo
-- lo pueda pedir quien trae la llave del reloj, y que lo que ya se quitó a
-- mano no vuelva a pasar por aquí. Todo se revierte al final.
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios; tok text; ser text;
  apa text := 'aparato-vencidos-01'; llave text; out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'venc1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'venc2@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u2);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-venc', 'nombre', 'Café Vencido', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"1 café gratis","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-venc2', 'nombre', 'Otro Vencido', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"algo","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Otro');
  execute 'reset role';

  -- Un cliente con su pase guardado, para ver a quién habría que avisarle
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  tok := public.unirse('prueba-venc', 'Lucía Beltrán', '5216621110001', '05-14', true)->>'token';
  execute 'reset role';
  select 'prueba-venc-' || codigo into ser from public.clientes where negocio_id = n.id;
  execute 'set local role anon';
  perform public.apple_registrar(tok, ser, apa, 'push-vencidos-0001');
  execute 'reset role';

  select a.valor into llave from public.ajustes_privados a where a.clave = 'cron_clave';

  -- 1) Una promo que ya se venció: nadie la apagó, sigue escrita en el negocio
  update public.negocios
     set config = jsonb_set(config, '{aviso}', jsonb_build_object(
           'texto', 'Buen Fin: 20% de descuento', 'hasta', now() - interval '2 days', 'enviado', now() - interval '9 days'))
   where id = n.id;

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('1_sale_en_la_lista',
    (select count(*) from public.avisos_vencidos(llave) where slug = 'prueba-venc'));

  -- 2) Sin la llave buena, la lista viene vacía y no se puede tocar nada
  out := out || jsonb_build_object('2_con_llave_mala', (select count(*) from public.avisos_vencidos('no-es-la-llave')));
  begin
    perform public.limpiar_aviso_vencido('no-es-la-llave', n.id);
    out := out || jsonb_build_object('3_limpiar_sin_llave', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('3_limpiar_sin_llave', 'sin permiso');
  end;
  out := out || jsonb_build_object('4_pases_sin_llave', (select count(*) from public.avisos_pases('no-es-la-llave', n.id)));

  -- 3) A quién hay que avisarle: los pases de ese negocio, no los de al lado
  out := out || jsonb_build_object(
    '5_a_quien_avisar', (select count(*) from public.avisos_pases(llave, n.id)),
    '6_del_vecino', (select count(*) from public.avisos_pases(llave, n2.id)));

  -- 4) Apagarlo: la fecha se mueve a ahora (si no, el iPhone diría "nada nuevo")
  out := out || jsonb_build_object('7_apagar', public.limpiar_aviso_vencido(llave, n.id)->'ok');
  execute 'reset role';
  out := out || jsonb_build_object(
    '8_la_fecha_es_de_ahora', (select (config->'aviso'->>'enviado')::timestamptz >= now() - interval '5 seconds' from public.negocios where id = n.id),
    '9_el_pase_se_entera', (public.apple_tarjeta(tok, ser)->>'actualizado_en')::timestamptz >= now() - interval '5 seconds',
    '10_y_la_promo_ya_no_vale', (select (config->'aviso'->>'hasta')::timestamptz <= now() from public.negocios where id = n.id));

  -- 5) Y ya no vuelve a salir en la lista: no se le avisa dos veces
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('11_ya_no_sale', (select count(*) from public.avisos_vencidos(llave) where slug = 'prueba-venc'));
  execute 'reset role';

  -- 6) Lo que el dueño quita a mano ya avisó a las carteras en ese momento, así
  --    que tampoco tiene que pasar por la limpieza de la hora
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.enviar_aviso(n.id, 'Martes de 3x2 en cortes', 7);
  perform public.quitar_aviso(n.id);
  execute 'reset role';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('12_quitado_a_mano_no_sale', (select count(*) from public.avisos_vencidos(llave) where slug = 'prueba-venc'));

  -- 7) Un aviso vigente no se apaga antes de su hora
  execute 'reset role';
  update public.negocios
     set config = jsonb_set(config, '{aviso}', jsonb_build_object(
           'texto', 'Esta semana, 20%', 'hasta', now() + interval '3 days', 'enviado', now()))
   where id = n.id;
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('13_vigente_no_se_toca', (select count(*) from public.avisos_vencidos(llave) where slug = 'prueba-venc'));

  -- 8) La llave no se le enseña a nadie
  begin
    out := out || jsonb_build_object('14_anon_lee_la_llave', (select count(*) from public.ajustes_privados));
  exception when insufficient_privilege then
    out := out || jsonb_build_object('14_anon_lee_la_llave', 'sin permiso');
  end;
  execute 'reset role';

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
