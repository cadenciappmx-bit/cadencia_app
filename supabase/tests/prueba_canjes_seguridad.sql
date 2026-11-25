-- Segunda prueba (se revierte al final): canjes, cashback, vencimientos,
-- código de verificación, tarjeta del cliente y aislamiento entre negocios.
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios; emp uuid; r jsonb; tok text; cli uuid; out jsonb := '{}'::jsonb; cnt int; v record;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'p1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'p2@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1), (u2);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object('slug','prueba-tienda','nombre','Tienda Prueba','giro','tienda','config','{"modoDemo":true}'::jsonb,
    'lealtad','{"mecanica":"cashback","cashbackPct":7.5,"minSaldoUsoCentavos":1000,"goal":1,"reward":"","unidad":"punto","vence":{"activo":true,"modo":"inactividad","dias":30,"avisoDias":10}}'::jsonb,
    'reglas','{"maxVisitasDia":3,"montoMinimo":0,"montoMaximo":0,"topeGananciaVisita":3000,"ticket":"no","ticketUnico":true,"deshacerMinutos":15}'::jsonb), 'Dueña');
  emp := public.guardar_personal(n.id, 'Beto', '4321');

  execute 'set local role anon';
  r := public.unirse('prueba-tienda', 'Mónica Ruiz', '6623334455', '12-01', true); tok := r->>'token';
  execute 'set local role authenticated';
  select id into cli from public.clientes where negocio_id = n.id;

  out := out || jsonb_build_object('1_cashback_300', public.registrar_visita(cli, 300, null, emp, '4321') - 'visita_id');
  out := out || jsonb_build_object('2_tope_1000', (public.registrar_visita(cli, 1000, null, emp, '4321') - 'visita_id'));
  out := out || jsonb_build_object('3_usar_10', public.canjear(cli, 1000, emp, '4321'));

  -- Vencimiento: simular que la última visita fue hace 40 días
  execute 'reset role';
  update public.visitas set en = now() - interval '40 days' where cliente_id = cli;
  update public.clientes set inscrito_en = now() - interval '41 days' where id = cli;
  select * into v from public.cadencia_vencimiento(cli);
  out := out || jsonb_build_object('4_vencido_detectado', v.vencido, '5_aplicados', public.aplicar_vencimientos(n.id));
  out := out || jsonb_build_object('6_saldo_tras_vencer', (select saldo_centavos from public.clientes where id = cli),
                                   '7_registro', (select descripcion from public.canjes where cliente_id = cli and tipo = 'vencimiento'));

  -- Código de verificación y tarjeta (como anónimo).
  --
  -- Nadie de fuera puede pedir un código: ese era el agujero —escribir el
  -- número de un cliente y leer su código en la propia pantalla—. Los códigos
  -- ahora solo los crea el personal con su PIN, y con uno de esos sí se entra.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    perform public.pedir_codigo('prueba-tienda', '662 333 4455');
    out := out || '{"8_pedir_codigo_desde_fuera":"SE PUDO (MAL)"}';
  exception when insufficient_privilege then
    out := out || '{"8_pedir_codigo_desde_fuera":"cerrado"}';
  end;
  out := out || jsonb_build_object('10_codigo_malo', public.verificar_codigo('prueba-tienda', '6623334455', '000000')->'motivo');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.entregar_codigo(cli, emp, '4321');
  execute 'reset role';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.verificar_codigo('prueba-tienda', '6623334455', r->>'codigo');
  out := out || jsonb_build_object('11_codigo_del_personal', r ? 'token', '12_tarjeta', public.mi_tarjeta(r->>'token')->'cliente');
  out := out || jsonb_build_object('13_token_falso', public.mi_tarjeta('abc'));
  out := out || jsonb_build_object('14_opinion_mala', public.opinar('prueba-tienda', 2, 'Tardaron', tok), '15_opinion_buena', public.opinar('prueba-tienda', 5, null, tok));

  -- Aislamiento: el dueño 2 no ve nada del negocio 1
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  select count(*) into cnt from public.clientes where negocio_id = n.id;
  out := out || jsonb_build_object('16_otro_dueno_ve_clientes', cnt);
  select count(*) into cnt from public.negocios where id = n.id;
  out := out || jsonb_build_object('17_otro_dueno_ve_negocio', cnt);
  begin perform public.registrar_visita(cli, 100, null, emp, '4321'); out := out || '{"18_otro_dueno_registra":"SI (MAL)"}';
  exception when others then out := out || jsonb_build_object('18_otro_dueno_registra', sqlerrm); end;
  begin select count(*) into cnt from public.personal; out := out || jsonb_build_object('19_ve_personal', cnt);
  exception when others then out := out || jsonb_build_object('19_ve_personal', sqlerrm); end;
  begin perform pin_hash from public.personal limit 1; out := out || '{"20_lee_pin_hash":"SI (MAL)"}';
  exception when others then out := out || jsonb_build_object('20_lee_pin_hash', sqlerrm); end;

  raise exception 'RESULTADO %', out::text;
end $$;
