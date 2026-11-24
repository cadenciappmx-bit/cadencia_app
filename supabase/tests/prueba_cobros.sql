-- Facturación: que los cobros se creen solos mes con mes, que no se dupliquen
-- al correr dos veces, que saldar y perdonar hagan lo suyo, y que "¿quién me
-- debe y desde cuándo?" se conteste sin cuentas a mano.
do $$
declare
  admin uuid := gen_random_uuid(); ajeno uuid := gen_random_uuid();
  n public.negocios; m public.negocios; out jsonb := '{}'::jsonb; fila jsonb; v_n int;
begin
  insert into auth.users (id, aud, role, email) values (admin, 'authenticated', 'authenticated', 'cob1@cadencia.test'),
                                                       (ajeno, 'authenticated', 'authenticated', 'cob2@cadencia.test');
  insert into public.plataforma_admins (user_id) values (admin);
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object('slug','cob-uno','nombre','Café Cobro','giro','cafeteria',
    'config','{}'::jsonb,'lealtad','{"mecanica":"sellos","goal":6,"reward":"café","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  m := public.crear_negocio(jsonb_build_object('slug','cob-dos','nombre','Sin Precio','giro','cafeteria',
    'config','{}'::jsonb,'lealtad','{"mecanica":"sellos","goal":6,"reward":"algo","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  execute 'reset role';

  -- Arrancó hace tres meses, a 500 pesos, con cobro el día 5
  update public.negocios set plan_centavos = 50000, cobro_dia = 5,
         arranque = (date_trunc('month', now()) - interval '3 months')::date + 19
   where id = n.id;

  -- 1) Los cobros se crean solos: el mes del arranque y los siguientes
  select public.cadencia_generar_cobros() into v_n;
  out := out || jsonb_build_object(
    '1_cobros_creados', (select count(*) from public.cobros where negocio_id = n.id),
    '2_el_primero_es_del_mes_que_arranco', (select min(periodo) = date_trunc('month', now() - interval '3 months')::date from public.cobros where negocio_id = n.id),
    '3_el_primer_mes_va_completo', (select monto_centavos from public.cobros where negocio_id = n.id order by periodo limit 1),
    '4_vence_el_dia_5', (select extract(day from min(vence_en))::int from public.cobros where negocio_id = n.id));

  -- 2) Correrla otra vez no cobra dos veces
  perform public.cadencia_generar_cobros();
  out := out || jsonb_build_object('5_no_se_duplican', (select count(*) from public.cobros where negocio_id = n.id));

  -- 3) Sin precio no hay cobro: un negocio en pruebas no debe nada
  out := out || jsonb_build_object('6_sin_precio_no_debe', (select count(*) from public.cobros where negocio_id = m.id));

  -- 4) Lo que debe, en pesos, meses y desde cuándo
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  select x into fila from jsonb_array_elements(public.admin_negocios()) x where x->>'slug' = 'cob-uno';
  out := out || jsonb_build_object(
    '7_debe', fila->'debe_centavos',
    '8_meses_debiendo', fila->'meses_debiendo',
    '9_esta_vencido', fila->'vencido');

  -- 5) Paga dos meses
  perform public.admin_pago(n.id, (date_trunc('month', now()) - interval '3 months')::date, 50000, 'transferencia', null, null);
  perform public.admin_pago(n.id, (date_trunc('month', now()) - interval '2 months')::date, 50000, 'transferencia', null, null);
  select x into fila from jsonb_array_elements(public.admin_negocios()) x where x->>'slug' = 'cob-uno';
  out := out || jsonb_build_object('10_ya_solo_debe', fila->'debe_centavos', '11_meses', fila->'meses_debiendo');

  -- 6) Un mes se perdona: deja de deberse y queda escrito por qué
  perform public.admin_perdonar(n.id, (date_trunc('month', now()) - interval '1 month')::date, 'Estuvo cerrado por remodelación');
  select x into fila from jsonb_array_elements(public.admin_negocios()) x where x->>'slug' = 'cob-uno';
  out := out || jsonb_build_object(
    '12_tras_perdonar', fila->'debe_centavos',
    '13_queda_la_razon', (select nota from public.cobros where negocio_id = n.id and estado = 'perdonado'));

  -- 7) Deshacer un pago mal registrado
  perform public.admin_borrar_pago(n.id, (date_trunc('month', now()) - interval '3 months')::date);
  select x into fila from jsonb_array_elements(public.admin_negocios()) x where x->>'slug' = 'cob-uno';
  out := out || jsonb_build_object('14_vuelve_a_deber', fila->'debe_centavos');

  -- 8) El estado de cuenta completo
  out := out || jsonb_build_object('15_estado_de_cuenta', jsonb_array_length(public.admin_cobros(n.id)));
  execute 'reset role';

  -- 9) Un negocio en pausa deja de acumular cobros nuevos
  update public.negocios set activo = false where id = n.id;
  update public.cobros set estado = 'pagado', pagado_en = now() where negocio_id = n.id and estado = 'por_cobrar';
  perform public.cadencia_generar_cobros((now() + interval '2 months')::date);
  out := out || jsonb_build_object('16_en_pausa_no_acumula', (select count(*) from public.cobros where negocio_id = n.id and estado = 'por_cobrar'));

  -- 10) Y esto no lo ve cualquiera
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', ajeno, 'role', 'authenticated')::text, true);
  begin
    perform public.admin_negocios();
    out := out || jsonb_build_object('17_un_ajeno', 'lo dejó');
  exception when insufficient_privilege then
    out := out || jsonb_build_object('17_un_ajeno', 'sin permiso');
  end;
  out := out || jsonb_build_object('18_ni_lee_la_tabla', (select count(*) from public.cobros));
  execute 'reset role';

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
