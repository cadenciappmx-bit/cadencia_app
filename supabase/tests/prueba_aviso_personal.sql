-- Avisarle a una persona y no a la lista entera: el permiso, el freno por
-- persona (una vez por semana), que el pase de esa persona se entere y que la
-- tarjeta del de al lado no se mueva. Todo se revierte al final.
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios; cli uuid; cli2 uuid; ajeno uuid;
  tok text; ser text; tok2 text; ser2 text; apa text := 'aparato-personal-01';
  antes timestamptz; r jsonb; llave text; out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'pers1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'pers2@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u2);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-pers', 'nombre', 'Café Personal', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"1 café gratis","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-pers2', 'nombre', 'Otro', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"algo","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Otro');
  execute 'reset role';

  -- Dos clientes del mismo local, con su pase, y uno de la competencia
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  tok := public.unirse('prueba-pers', 'Lucía Beltrán', '5216621110001', '05-14', true)->>'token';
  tok2 := public.unirse('prueba-pers', 'Mario Ruiz', '5216621110002', '06-20', true)->>'token';
  perform public.unirse('prueba-pers2', 'Ajeno', '5216621110003', '07-01', true);
  execute 'reset role';
  select id, 'prueba-pers-' || codigo into cli, ser from public.clientes where negocio_id = n.id and nombre like 'Lucía%';
  select id, 'prueba-pers-' || codigo into cli2, ser2 from public.clientes where negocio_id = n.id and nombre like 'Mario%';
  select id into ajeno from public.clientes where negocio_id = n2.id;
  execute 'set local role anon';
  perform public.apple_registrar(tok, ser, apa, 'push-personal-0001');
  execute 'reset role';

  -- 1) El de al lado no puede avisarle a mis clientes
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    perform public.enviar_aviso_personal(n.id, array[cli], 'Te falta 1 sello', 7, 'cerca-premio');
    out := out || jsonb_build_object('1_el_vecino', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('1_el_vecino', 'sin permiso');
  end;

  -- 2) Su dueño sí, y solo a quien dijo
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  antes := (select actualizado_en from public.clientes where id = cli);
  r := public.enviar_aviso_personal(n.id, array[cli], 'Te falta 1 sello para tu café', 7, 'cerca-premio');
  execute 'reset role';
  out := out || jsonb_build_object(
    '2_avisados', jsonb_array_length(r->'enviados'),
    '3_lo_trae_su_tarjeta', (select aviso->>'texto' from public.clientes where id = cli),
    '4_la_del_otro_no', (select aviso is null from public.clientes where id = cli2),
    '5_el_pase_se_entera', (public.apple_tarjeta(tok, ser)->>'actualizado_en')::timestamptz >= now() - interval '5 seconds',
    '6_queda_registro', (select jsonb_build_object('texto', texto, 'motivo', motivo, 'por', enviado_por is not null)
                           from public.avisos_personales where cliente_id = cli));

  -- 3) Una vez por semana y por persona
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  r := public.enviar_aviso_personal(n.id, array[cli, cli2], 'Otra vez', 7, 'otro');
  execute 'reset role';
  out := out || jsonb_build_object(
    '7_el_que_ya_fue_espera', jsonb_array_length(r->'esperando'),
    '8_el_otro_si_recibe', jsonb_array_length(r->'enviados'),
    '9_y_al_primero_no_le_cambio', (select aviso->>'texto' from public.clientes where id = cli));

  -- 4) Un cliente que no es suyo se ignora sin tirar el envío
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  r := public.enviar_aviso_personal(n.id, array[ajeno], 'Hola', 7, 'otro');
  out := out || jsonb_build_object('10_el_ajeno_se_ignora', jsonb_array_length(r->'enviados'));

  -- 5) Textos imposibles
  out := out || jsonb_build_object(
    '11_corto', public.enviar_aviso_personal(n.id, array[cli], 'ab', 7, null)->>'motivo',
    '12_sin_nadie', public.enviar_aviso_personal(n.id, array[]::uuid[], 'Hola a todos', 7, null)->>'motivo');
  execute 'reset role';

  -- 6) La promo del negocio sigue siendo otra cosa: su freno no se gasta
  out := out || jsonb_build_object('13_la_promo_general_no_se_gasto',
    (select puede from public.cadencia_espera_aviso(n.id)));

  -- 7) Al vencerse, la red de la hora lo recoge para ir a apagarlo
  update public.clientes
     set aviso = jsonb_build_object('texto', 'ya pasó', 'hasta', now() - interval '1 day', 'enviado', now() - interval '8 days'),
         carteras_en = now() + interval '1 minute'
   where id = cli;
  select a.valor into llave from public.ajustes_privados a where a.clave = 'cron_clave';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('14_la_red_lo_recoge',
    (select count(*) from public.tarjetas_pendientes(llave) where cliente_id = cli));
  perform public.carteras_al_dia(cli, llave);
  -- Marcarla no la cierra: esta clienta tiene un iPhone registrado que todavía
  -- no ha bajado el pase sin la promo, y hasta que lo baje la red le insiste.
  -- (Antes esta revisión esperaba 0, de cuando "ya le avisamos" se tomaba por
  -- "ya vino". Ese fue justo el aviso que se perdió el 25 de noviembre.)
  out := out || jsonb_build_object('15_sigue_hasta_que_el_telefono_venga',
    (select count(*) from public.tarjetas_pendientes(llave) where cliente_id = cli));
  execute 'reset role';
  update public.pases_apple set bajado_en = now() where cliente_id = cli;
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('16_y_cuando_vino_ya_no_sale',
    (select count(*) from public.tarjetas_pendientes(llave) where cliente_id = cli));
  execute 'reset role';

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
