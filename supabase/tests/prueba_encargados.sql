-- Cuentas de encargado: que vea lo suyo, que no pueda tocar lo del negocio, y
-- que lo que no ve tampoco lo pueda avisar. Todo se revierte al final.
do $$
declare
  duenio uuid := gen_random_uuid(); geren uuid := gen_random_uuid(); fuera uuid := gen_random_uuid();
  n public.negocios; centro public.sucursales; norte public.sucursales;
  caro uuid; luis uuid; lucia uuid; mario uuid; inv public.invitaciones;
  r jsonb; out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values
    (duenio, 'authenticated', 'authenticated', 'dueno@cadencia.test'),
    (geren,  'authenticated', 'authenticated', 'caro@cadencia.test'),
    (fuera,  'authenticated', 'authenticated', 'nadie@cadencia.test');
  insert into public.plataforma_admins (user_id) values (duenio);
  perform set_config('request.jwt.claims', json_build_object('sub', duenio, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object('slug','enc-cafe','nombre','Café Encargados','giro','cafeteria',
    'config','{}'::jsonb,'lealtad','{"mecanica":"sellos","goal":6,"reward":"1 café","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  centro := public.guardar_sucursal(n.id, null, 'Centro', null, null, null);
  norte  := public.guardar_sucursal(n.id, null, 'Norte', null, null, null);
  caro := public.guardar_personal(n.id, 'Caro', '2468');
  luis := public.guardar_personal(n.id, 'Luis', '1357');
  perform public.asignar_personal(n.id, caro, centro.id);
  perform public.asignar_personal(n.id, luis, norte.id);

  -- 1) El dueño invita a Caro como encargada de Centro
  inv := public.crear_invitacion(n.id, 'caro@cadencia.test', centro.id);
  out := out || jsonb_build_object('1_codigo_de_6', length(inv.codigo), '2_dura_48h', inv.vence_en > now() + interval '47 hours');
  execute 'reset role';

  -- Dos clientes, uno de cada sucursal
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('enc-cafe', 'Lucía Beltrán', '5216621110001', '05-14', true);
  perform public.unirse('enc-cafe', 'Mario Ruiz', '5216621110002', '06-20', true);
  execute 'reset role';
  select id into lucia from public.clientes where negocio_id = n.id and nombre like 'Lucía%';
  select id into mario from public.clientes where negocio_id = n.id and nombre like 'Mario%';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', duenio, 'role', 'authenticated')::text, true);
  perform public.registrar_visita(lucia, null, null, caro, '2468');   -- Lucía queda de Centro
  perform public.registrar_visita(mario, null, null, luis, '1357');   -- Mario queda de Norte
  execute 'reset role';

  -- 2) Un desconocido no puede usar el código... bueno, sí: el código ES la
  --    llave. Lo que no puede es usarlo dos veces ni después de vencido.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', geren, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('3_acepta', public.aceptar_invitacion(inv.codigo)->'ok');
  out := out || jsonb_build_object('4_dos_veces_no', public.aceptar_invitacion(inv.codigo)->>'motivo');
  execute 'reset role';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', fuera, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('5_inventado', public.aceptar_invitacion('ZZZZZZ')->>'motivo');
  execute 'reset role';

  -- 3) Lo que ve Caro: lo de Centro y nada más
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', geren, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object(
    '6_clientes_que_ve', (select string_agg(nombre, ', ' order by nombre) from public.clientes),
    '7_visitas_que_ve', (select count(*) from public.visitas),
    '8_personal_que_ve', (select string_agg(nombre, ', ' order by nombre) from public.personal),
    '9_el_cobro_no_lo_ve', (select count(*) from public.pagos));

  -- 4) Puede atender: sellar, canjear, deshacer
  out := out || jsonb_build_object('10_puede_sellar', public.registrar_visita(lucia, null, null, caro, '2468')->'ok');

  -- 5) No puede tocar el negocio
  begin
    perform public.cambiar_programa(n.id, '{"mecanica":"sellos","goal":2,"reward":"gratis total","unidad":"visita","vence":{"activo":false}}'::jsonb, 'mantener', 150);
    out := out || jsonb_build_object('11_cambia_el_programa', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('11_cambia_el_programa', 'sin permiso');
  end;
  begin
    perform public.enviar_aviso(n.id, 'Promo para todos los locales', 7);
    out := out || jsonb_build_object('12_promo_general', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('12_promo_general', 'sin permiso');
  end;
  begin
    perform public.guardar_sucursal(n.id, null, 'Sucursal pirata', null, null, null);
    out := out || jsonb_build_object('13_abre_sucursal', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('13_abre_sucursal', 'sin permiso');
  end;
  begin
    perform public.crear_invitacion(n.id, 'amigo@cadencia.test', null);
    out := out || jsonb_build_object('14_invita_a_otro', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('14_invita_a_otro', 'sin permiso');
  end;

  -- 6) Y no le puede avisar a los de la otra sucursal, aunque se sepa el id
  r := public.enviar_aviso_personal(n.id, array[lucia, mario], 'Te esperamos', 7, 'otro');
  out := out || jsonb_build_object('15_avisa_solo_a_los_suyos', jsonb_array_length(r->'enviados'));
  execute 'reset role';
  out := out || jsonb_build_object(
    '16_a_la_suya_si', (select aviso->>'texto' from public.clientes where id = lucia),
    '17_al_de_norte_no', (select aviso is null from public.clientes where id = mario));

  -- 7) El dueño sigue viendo todo
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', duenio, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object(
    '18_el_dueno_ve_todo', (select count(*) from public.clientes),
    '19_y_los_accesos', (select string_agg(rol, ', ' order by rol) from public.accesos_del_negocio(n.id)));

  -- 8) Quitarle el acceso a Caro se puede; quedarse sin dueño no
  out := out || jsonb_build_object(
    '20_no_al_ultimo_dueno', public.quitar_acceso(n.id, duenio)->>'motivo',
    '21_al_encargado_si', public.quitar_acceso(n.id, geren)->'ok');
  execute 'reset role';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', geren, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('22_ya_no_ve_nada', (select count(*) from public.clientes));
  execute 'reset role';

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
