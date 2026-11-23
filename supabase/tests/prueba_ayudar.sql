-- Prueba de las dos ayudas del mostrador: entregar el código y cambiar el
-- número. Corre dentro de una transacción que se revierte.
do $$
declare
  u1 uuid := gen_random_uuid(); n public.negocios; emp uuid; out jsonb := '{}'::jsonb;
  cli uuid; otro uuid; r jsonb; cod text; tok text;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'ayuda@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-ayuda', 'nombre', 'Clínica Prueba', 'giro', 'clinica', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"Sesión gratis","unidad":"consulta","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":1,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":true,"deshacerMinutos":15}'::jsonb), 'Uziel');
  emp := public.guardar_personal(n.id, 'Caro', '1234');

  -- Dos clientes, para probar el choque de números
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-ayuda', 'Cruz Soto', '6621110001', '03-10', true);
  perform public.unirse('prueba-ayuda', 'Ana Ruiz', '6622220002', '07-22', true);

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select id into cli from public.clientes where negocio_id = n.id and telefono = '526621110001';
  select id into otro from public.clientes where negocio_id = n.id and telefono = '526622220002';

  -- 1) El código solo sale con el PIN bueno
  out := out || jsonb_build_object('1_pin_malo', public.entregar_codigo(cli, emp, '0000')->>'motivo');
  r := public.entregar_codigo(cli, emp, '1234'); cod := r->>'codigo';
  out := out || jsonb_build_object('2_entrega', jsonb_build_object(
    'ok', r->'ok', 'seis_digitos', cod ~ '^[0-9]{6}$', 'atendio', r->>'atendio', 'termina_en', r->>'telefono_final'));
  -- En la base solo queda el hash, nunca el código (la tabla ni se puede leer
  -- desde la app: esto corre como el servidor solo para comprobarlo)
  execute 'reset role';
  out := out || jsonb_build_object('3_en_la_base_solo_hash',
    (select codigo_hash <> cod from public.codigos_verificacion where negocio_id = n.id and telefono = '526621110001'));
  execute 'set local role authenticated';

  -- 2) El cliente entra con ese código desde el otro teléfono
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.verificar_codigo('prueba-ayuda', '6621110001', cod); tok := r->>'token';
  out := out || jsonb_build_object('4_cliente_entra', r->'ok', '5_ve_su_tarjeta',
    (public.mi_tarjeta(tok)->'cliente'->>'nombre'));
  -- y nadie puede pedir códigos sin ser del negocio
  begin perform public.entregar_codigo(cli, emp, '1234'); out := out || '{"6_anon_entrega":"SI (MAL)"}';
  exception when others then out := out || jsonb_build_object('6_anon_entrega', 'bloqueado'); end;

  -- 3) Cambiar el número
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('7_corto', public.cambiar_telefono(cli, '66211', emp, '1234')->>'motivo');
  out := out || jsonb_build_object('8_ocupado', public.cambiar_telefono(cli, '6622220002', emp, '1234')->>'motivo');
  out := out || jsonb_build_object('9_pin_malo', public.cambiar_telefono(cli, '6623330003', emp, '9999')->>'motivo');
  out := out || jsonb_build_object('10_cambio', public.cambiar_telefono(cli, '662 333 0003', emp, '1234'));
  out := out || jsonb_build_object('11_quedo', (select jsonb_build_object(
      'telefono', telefono, 'anterior', telefono_anterior, 'por', telefono_cambiado_por)
    from public.clientes where id = cli));
  -- la sesión vieja ya no sirve
  out := out || jsonb_build_object('12_sesion_vieja', public.mi_tarjeta(tok) is null);
  -- y con el número nuevo puede volver a entrar
  cod := public.entregar_codigo(cli, emp, '1234')->>'codigo';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('13_entra_con_el_nuevo', public.verificar_codigo('prueba-ayuda', '6623330003', cod)->'ok');

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
