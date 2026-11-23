-- Avisos por la cartera: quién puede mandarlos, el freno de frecuencia y que
-- el pase de Apple se entere. Todo se revierte al final.
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios; cli uuid; tok text; ser text;
  apa text := 'aparato-de-avisos-01'; antes timestamptz; r jsonb; v_id uuid; out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'aviso1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'aviso2@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1), (u2);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-aviso', 'nombre', 'Café Aviso', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"1 café gratis","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-aviso2', 'nombre', 'Otro Local', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"algo","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Otro');

  -- Un cliente con su pase guardado
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  tok := public.unirse('prueba-aviso', 'Lucía Beltrán', '5216621110001', '05-14', true)->>'token';
  execute 'reset role';
  select id, 'prueba-aviso-' || codigo into cli, ser from public.clientes where negocio_id = n.id;
  execute 'set local role anon';
  perform public.apple_registrar(tok, ser, apa, 'push-de-prueba-0001');

  -- 1) Nadie manda avisos sin ser del negocio
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    perform public.enviar_aviso(n.id, 'Promo del Buen Fin: 3x2 todo el fin de semana', 7);
    out := out || jsonb_build_object('1_otro_dueno', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('1_otro_dueno', 'sin permiso');
  end;

  -- 2) El dueño sí, y queda escrito en el negocio
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('2_texto_corto', public.enviar_aviso(n.id, 'ya', 7)->>'motivo');
  out := out || jsonb_build_object('3_texto_largo', public.enviar_aviso(n.id, repeat('x', 200), 7)->>'motivo');

  execute 'reset role';
  antes := (select actualizado_en from public.clientes where id = cli) - interval '1 second';
  execute 'set local role authenticated';
  r := public.enviar_aviso(n.id, 'Buen Fin: 3x2 en todos los cafés', 7);
  v_id := (r->>'id')::uuid;
  out := out || jsonb_build_object('4_enviado', r->'ok');
  execute 'reset role';
  out := out || jsonb_build_object(
    '5_guardado_en_el_negocio', (select config->'aviso'->>'texto' from public.negocios where id = n.id),
    '6_queda_registro', (select jsonb_build_object('texto', texto, 'por', enviado_por is not null) from public.avisos where id = v_id));

  -- 3) El freno: uno al día
  execute 'set local role authenticated';
  out := out || jsonb_build_object('7_otro_enseguida', public.enviar_aviso(n.id, 'Otra promo distinta', 7)->>'motivo');

  -- 4) El pase de Apple se entera aunque el saldo no haya cambiado
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object(
    '8_el_pase_cambio', (public.apple_tarjeta(tok, ser)->>'actualizado_en')::timestamptz > antes,
    '9_el_iphone_lo_pide', public.apple_seriales(apa, antes)->'seriales');

  -- 5) Lo que contestaron las carteras
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('10_anotar', public.anotar_aviso(v_id, '200', 3)->'ok');
  execute 'reset role';
  out := out || jsonb_build_object('11_quedo_anotado', (select jsonb_build_object('google', google, 'apple', apple) from public.avisos where id = v_id));

  -- 6) El tope del mes: se envejecen los de hoy para que el freno diario no
  --    tape al mensual, que es lo que se quiere probar.
  insert into public.avisos (negocio_id, texto, hasta, enviado_en)
  select n.id, 'viejo ' || i, now() + interval '1 day', now() - make_interval(days => i)
    from generate_series(1, 5) i;
  update public.avisos set enviado_en = now() - interval '2 days' where negocio_id = n.id and enviado_en > now() - interval '20 hours';
  execute 'set local role authenticated';
  out := out || jsonb_build_object('12_tope_del_mes', public.enviar_aviso(n.id, 'Una más, a ver', 7)->>'motivo');

  -- 7) Quién puede leer la tabla
  out := out || jsonb_build_object('13_su_dueno_ve', (select count(*) from public.avisos));
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('14_el_otro_dueno_ve', (select count(*) from public.avisos));
  execute 'reset role';
  out := out || jsonb_build_object('15_anon_no_manda', has_function_privilege('anon', 'public.enviar_aviso(uuid, text, int)', 'execute'));

  -- 8) Quitar el aviso de las tarjetas
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('26_quitar', public.quitar_aviso(n.id) - 'texto');
  execute 'reset role';
  out := out || jsonb_build_object(
    '27_ya_no_esta_vigente', (select (config->'aviso'->>'hasta')::timestamptz <= now() from public.negocios where id = n.id),
    '28_pero_la_fecha_es_de_ahora', (select (config->'aviso'->>'enviado')::timestamptz >= now() - interval '5 seconds' from public.negocios where id = n.id),
    '29_el_pase_se_entera', (public.apple_tarjeta(tok, ser)->>'actualizado_en')::timestamptz >= now() - interval '5 seconds');

  -- Y otro dueño no puede quitar el de un negocio ajeno
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    perform public.quitar_aviso(n.id);
    out := out || jsonb_build_object('30_otro_dueno_quita', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('30_otro_dueno_quita', 'sin permiso');
  end;

  execute 'reset role';

  -- 9) Borrar un aviso de la lista del dueño
  --    El que quedó vigente se quita de las tarjetas además de esconderse.
  insert into public.avisos (negocio_id, texto, hasta) values (n.id, 'uno que sigue vivo', now() + interval '3 days') returning id into v_id;
  update public.negocios set config = jsonb_set(config, '{aviso}', jsonb_build_object(
      'texto', 'uno que sigue vivo', 'hasta', now() + interval '3 days', 'enviado', now()))
   where id = n.id;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('31_borrar_vigente', public.borrar_aviso(v_id) - 'negocio');
  execute 'reset role';
  out := out || jsonb_build_object(
    '32_ya_no_sale_en_la_lista', (select oculto is not null from public.avisos where id = v_id),
    '33_y_salio_de_las_tarjetas', (select hasta <= now() from public.avisos where id = v_id));

  -- Uno viejo del historial que ya no es el que traen las tarjetas: solo se
  -- esconde, y la promo que esté puesta hoy no se toca.
  insert into public.avisos (negocio_id, texto, hasta, enviado_en)
  values (n.id, 'uno viejo del historial', now() - interval '1 day', now() - interval '8 days') returning id into v_id;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('34_borrar_uno_viejo', public.borrar_aviso(v_id)->'quitado');
  execute 'reset role';

  -- Pero el que sí está puesto se limpia aunque ya se haya vencido: en el
  -- teléfono del cliente sigue escrito hasta que le avisemos.
  insert into public.avisos (negocio_id, texto, hasta, enviado_en)
  values (n.id, 'vencido pero pegado', now() - interval '1 day', now() - interval '8 days') returning id into v_id;
  update public.negocios set config = jsonb_set(config, '{aviso}', jsonb_build_object(
      'texto', 'vencido pero pegado', 'hasta', now() - interval '1 day', 'enviado', now() - interval '8 days'))
   where id = n.id;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('34b_vencido_pero_puesto', public.borrar_aviso(v_id)->'quitado');
  execute 'reset role';
  out := out || jsonb_build_object('34c_la_fecha_se_movio',
    (select (config->'aviso'->>'enviado')::timestamptz >= now() - interval '5 seconds' from public.negocios where id = n.id));

  -- Sigue contando para el tope del mes: borrar no regala avisos
  out := out || jsonb_build_object('35_el_tope_lo_sigue_contando',
    (select count(*) from public.avisos where negocio_id = n.id and enviado_en > now() - interval '30 days'));

  -- Y el negocio de al lado no puede borrar lo que no es suyo
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    perform public.borrar_aviso(v_id);
    out := out || jsonb_build_object('36_otro_dueno_borra', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('36_otro_dueno_borra', 'sin permiso');
  end;
  execute 'reset role';
  out := out || jsonb_build_object('37_uno_que_no_existe', public.borrar_aviso(gen_random_uuid())->>'motivo');

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
