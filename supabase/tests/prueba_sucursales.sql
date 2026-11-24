-- Sucursales: que cada visita sepa dónde pasó, que la regla de "solo a los
-- suyos" se respete cuando el dueño la elige, y que sin regla cualquiera
-- atienda a cualquiera (que es como nacen todos los negocios).
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; centro public.sucursales; norte public.sucursales;
  caro uuid; luis uuid; lucia uuid; mario uuid; out jsonb := '{}'::jsonb; r jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'suc1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'suc2@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u2);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object('slug','suc-cafe','nombre','Café Dos Locales','giro','cafeteria',
    'config','{}'::jsonb,'lealtad','{"mecanica":"sellos","goal":6,"reward":"1 café","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');

  -- 1) El dueño abre dos sucursales; el vecino no puede tocarlas
  centro := public.guardar_sucursal(n.id, null, 'Centro', 'Av. Serdán 120', 29.07, -110.95);
  norte  := public.guardar_sucursal(n.id, null, 'Norte', 'Blvd. Morelos 45', 29.12, -110.97);
  out := out || jsonb_build_object('1_abrio_dos', (select count(*) from public.sucursales where negocio_id = n.id));
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    perform public.guardar_sucursal(n.id, null, 'Pirata', null, null, null);
    out := out || jsonb_build_object('2_el_vecino_abre', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('2_el_vecino_abre', 'sin permiso');
  end;

  -- 2) Cada quien a su local
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  caro := public.guardar_personal(n.id, 'Caro', '2468');
  luis := public.guardar_personal(n.id, 'Luis', '1357');
  out := out || jsonb_build_object(
    '3_asignar', public.asignar_personal(n.id, caro, centro.id) and public.asignar_personal(n.id, luis, norte.id),
    '4_no_vale_una_ajena', (select count(*) from public.sucursales where id = centro.id));
  execute 'reset role';

  -- 3) Dos clientes
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('suc-cafe', 'Lucía Beltrán', '5216621110001', '05-14', true);
  perform public.unirse('suc-cafe', 'Mario Ruiz', '5216621110002', '06-20', true);
  execute 'reset role';
  select id into lucia from public.clientes where negocio_id = n.id and nombre like 'Lucía%';
  select id into mario from public.clientes where negocio_id = n.id and nombre like 'Mario%';

  -- 4) Caro (Centro) sella a Lucía: la visita queda fechada en Centro y Lucía
  --    queda como atendida por primera vez ahí
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.registrar_visita(lucia, null, null, caro, '2468');
  execute 'reset role';
  out := out || jsonb_build_object(
    '5_la_visita_sabe_donde', (select s.nombre from public.visitas v join public.sucursales s on s.id = v.sucursal_id where v.cliente_id = lucia),
    '6_y_el_cliente_tambien', (select s.nombre from public.clientes c join public.sucursales s on s.id = c.sucursal_id where c.id = lucia));

  -- 5) Sin regla puesta, Luis (Norte) también le puede sellar a Lucía
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  r := public.registrar_visita(lucia, null, null, luis, '1357');
  out := out || jsonb_build_object('7_cualquiera_atiende', r->'ok');

  -- 6) Con la regla "solo a los suyos", ya no
  execute 'reset role';
  update public.negocios set config = jsonb_set(coalesce(config,'{}'::jsonb), '{sucursal}', '{"sellar":"propias"}'::jsonb) where id = n.id;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  r := public.registrar_visita(lucia, null, null, luis, '1357');
  out := out || jsonb_build_object('8_con_regla_no', r->>'motivo');
  -- ...pero en su propia sucursal sí, y a alguien que nadie ha atendido también
  r := public.registrar_visita(mario, null, null, luis, '1357');
  out := out || jsonb_build_object(
    '9_al_nuevo_si', r->'ok',
    '10_y_queda_de_norte', (select s.nombre from public.clientes c join public.sucursales s on s.id = c.sucursal_id where c.id = mario));
  execute 'reset role';

  -- 7) El canje dice qué sucursal regaló el premio
  update public.clientes set saldo = 6 where id = mario;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.canjear(mario, null, luis, '1357', null);
  execute 'reset role';
  out := out || jsonb_build_object('11_quien_regalo',
    (select s.nombre from public.canjes k join public.sucursales s on s.id = k.sucursal_id where k.cliente_id = mario and k.tipo is distinct from 'vencimiento'));

  -- 8) Cerrar una sucursal no borra su historia
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('12_cerrar', public.cerrar_sucursal(n.id, norte.id));
  execute 'reset role';
  out := out || jsonb_build_object(
    '13_sigue_su_historia', (select count(*) from public.visitas where sucursal_id = norte.id),
    '14_ya_no_esta_activa', (select not activa from public.sucursales where id = norte.id));

  -- 9) El stand de cada sucursal: de dónde vino quien se inscribe
  out := out || jsonb_build_object('15_claves',
    (select jsonb_object_agg(nombre, clave) from public.sucursales where negocio_id = n.id));

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('suc-cafe', 'Sofía Nueva', '5216621110003', '07-01', true, 'centro');
  perform public.unirse('suc-cafe', 'Pedro Suelto', '5216621110004', '07-02', true, null);
  perform public.unirse('suc-cafe', 'Ana Inventada', '5216621110005', '07-03', true, 'no-existe-esta');
  execute 'reset role';
  out := out || jsonb_build_object(
    '16_vino_de_centro', (select s.nombre from public.clientes c join public.sucursales s on s.id = c.sucursal_id where c.nombre like 'Sofía%'),
    '17_sin_stand_sin_local', (select sucursal_id is null from public.clientes where nombre like 'Pedro%'),
    '18_clave_inventada_no_inventa', (select sucursal_id is null from public.clientes where nombre like 'Ana%'));

  -- Y el stand de un negocio ajeno tampoco cuela
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('19_la_pagina_trae_las_claves',
    (select jsonb_array_length(public.pagina_publica('suc-cafe')->'sucursales')));
  execute 'reset role';

  -- 10) Renombrar no cambia la clave: los carteles ya están impresos
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.guardar_sucursal(n.id, centro.id, 'Centro Histórico', null, null, null);
  execute 'reset role';
  out := out || jsonb_build_object('20_la_clave_no_se_mueve', (select clave from public.sucursales where id = centro.id));

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
