-- El alta con código y el tablero de la plataforma. Se revierte al final.
do $$
declare
  jefe uuid := gen_random_uuid(); ajeno uuid := gen_random_uuid(); nuevo uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios; cod text; r jsonb; out jsonb := '{}'::jsonb;
  datos jsonb := jsonb_build_object(
    'slug', 'prueba-plataforma', 'nombre', 'Local Nuevo', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"algo","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb);
begin
  insert into auth.users (id, aud, role, email) values
    (jefe, 'authenticated', 'authenticated', 'jefe@cadencia.test'),
    (ajeno, 'authenticated', 'authenticated', 'ajeno@cadencia.test'),
    (nuevo, 'authenticated', 'authenticated', 'nuevo@cadencia.test');
  insert into public.plataforma_admins (user_id) values (jefe);

  -- 1) Sin código no se abre un negocio
  perform set_config('request.jwt.claims', json_build_object('sub', nuevo, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.crear_negocio(datos, 'Quien sea');
    out := out || jsonb_build_object('1_sin_codigo', 'lo dejó pasar');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('1_sin_codigo', 'bloqueado');
  end;
  begin
    perform public.crear_negocio(datos, 'Quien sea', '000000');
    out := out || jsonb_build_object('2_codigo_inventado', 'lo dejó pasar');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('2_codigo_inventado', 'bloqueado');
  end;

  -- 2) Solo la plataforma genera códigos
  begin
    perform public.admin_nuevo_codigo('para quien sea');
    out := out || jsonb_build_object('3_cualquiera_genera', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('3_cualquiera_genera', 'sin permiso');
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', jefe, 'role', 'authenticated')::text, true);
  r := public.admin_nuevo_codigo('Café de prueba');
  cod := r->>'codigo';
  out := out || jsonb_build_object('4_codigo', jsonb_build_object('largo', length(cod), 'minutos', r->'minutos'));

  -- 3) Con el código sí, y el código se gasta
  perform set_config('request.jwt.claims', json_build_object('sub', nuevo, 'role', 'authenticated')::text, true);
  n := public.crear_negocio(datos, 'Dueño Nuevo', cod);
  out := out || jsonb_build_object('5_se_creo', n.slug, '6_activo_por_omision', n.activo);
  begin
    perform public.crear_negocio(datos || jsonb_build_object('slug', 'otro-mas'), 'Otro', cod);
    out := out || jsonb_build_object('7_se_reusa', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('7_se_reusa', 'bloqueado');
  end;

  -- 4) Un código vencido no sirve
  perform set_config('request.jwt.claims', json_build_object('sub', jefe, 'role', 'authenticated')::text, true);
  cod := public.admin_nuevo_codigo('viejo')->>'codigo';
  execute 'reset role';
  update public.codigos_alta set vence_en = now() - interval '1 minute' where codigo = cod;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', nuevo, 'role', 'authenticated')::text, true);
  begin
    perform public.crear_negocio(datos || jsonb_build_object('slug', 'tarde'), 'Tarde', cod);
    out := out || jsonb_build_object('8_vencido', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('8_vencido', 'bloqueado');
  end;

  -- 4b) Reclamar el código al empezar: lo aparta y da tiempo de terminar
  perform set_config('request.jwt.claims', json_build_object('sub', jefe, 'role', 'authenticated')::text, true);
  cod := public.admin_nuevo_codigo('para reclamar')->>'codigo';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('8b_reclamar_inventado', public.reclamar_codigo('999999')->>'motivo');
  out := out || jsonb_build_object('8c_reclamar', public.reclamar_codigo(cod)->'ok');
  execute 'reset role';
  out := out || jsonb_build_object('8d_le_dio_tiempo',
    (select vence_en > now() + interval '1 hour' from public.codigos_alta where codigo = cod));
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', nuevo, 'role', 'authenticated')::text, true);
  perform public.crear_negocio(datos || jsonb_build_object('slug', 'con-reclamo'), 'Reclamo', cod);
  execute 'reset role';
  out := out || jsonb_build_object('8e_sirve_despues', (select usado_en is not null from public.codigos_alta where codigo = cod));
  execute 'set local role authenticated';

  -- 5) El tablero: solo la plataforma lo ve
  begin
    perform public.admin_negocios();
    out := out || jsonb_build_object('9_ajeno_ve_el_tablero', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('9_ajeno_ve_el_tablero', 'sin permiso');
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', jefe, 'role', 'authenticated')::text, true);
  r := public.admin_negocios();
  out := out || jsonb_build_object('10_el_tablero_lo_lista',
    (select jsonb_build_object('nombre', x->>'nombre', 'clientes', x->'clientes', 'pagado', x->'pagado_este_mes', 'dueno', x->>'dueno')
       from jsonb_array_elements(r) x where x->>'slug' = 'prueba-plataforma'));

  -- 6) Cobro: precio, día y pago del mes
  out := out || jsonb_build_object('11_guardar', public.admin_guardar_negocio(n.id, jsonb_build_object('plan_centavos', 49900, 'cobro_dia', 5, 'notas', 'Piloto')));
  out := out || jsonb_build_object('12_pago', public.admin_pago(n.id, now()::date, 49900, 'transferencia', 'noviembre'));
  r := public.admin_negocios();
  out := out || jsonb_build_object('13_ya_aparece_pagado',
    (select jsonb_build_object('pagado', x->'pagado_este_mes', 'plan', x->'plan_centavos', 'dia', x->'cobro_dia', 'meses', x->'meses_pagados')
       from jsonb_array_elements(r) x where x->>'slug' = 'prueba-plataforma'));
  out := out || jsonb_build_object('14_historial', jsonb_array_length(public.admin_pagos(n.id)));

  -- 7) Desactivar: su página deja de existir para los clientes
  out := out || jsonb_build_object('15_pagina_viva', public.pagina_publica('prueba-plataforma') is not null);
  perform public.admin_guardar_negocio(n.id, jsonb_build_object('activo', false));
  out := out || jsonb_build_object('16_pagina_apagada', public.pagina_publica('prueba-plataforma') is null);
  perform public.admin_guardar_negocio(n.id, jsonb_build_object('activo', true));
  out := out || jsonb_build_object('17_vuelve', public.pagina_publica('prueba-plataforma') is not null);

  -- 8) Un dueño cualquiera no puede tocar el cobro ni desactivar a nadie
  perform set_config('request.jwt.claims', json_build_object('sub', nuevo, 'role', 'authenticated')::text, true);
  begin
    perform public.admin_guardar_negocio(n.id, jsonb_build_object('plan_centavos', 0));
    out := out || jsonb_build_object('18_dueno_cambia_su_precio', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('18_dueno_cambia_su_precio', 'sin permiso');
  end;
  execute 'reset role';
  out := out || jsonb_build_object('19_anon_genera_codigos', has_function_privilege('anon', 'public.admin_nuevo_codigo(text)', 'execute'),
                                   '20_anon_ve_codigos', has_table_privilege('anon', 'public.codigos_alta', 'select'));

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
