-- La hora del negocio: que se pueda poner al darlo de alta, que se pueda
-- corregir, y que una zona inventada no pase (la fecha de "hoy" reventaría en
-- cada visita). Y que a un negocio en pausa no se le venzan los saldos.
do $$
declare
  u1 uuid := gen_random_uuid(); n public.negocios; n2 public.negocios; cli uuid; emp uuid;
  out jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'zona1@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1) El alta manda su zona
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-zona', 'nombre', 'Café Cancún', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'zona_horaria', 'America/Cancun',
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"1 café","unidad":"visita","vence":{"activo":true,"modo":"inactividad","dias":30}}'::jsonb,
    'reglas', '{"maxVisitasDia":1,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  out := out || jsonb_build_object('1_la_guardo', n.zona_horaria);

  -- 2) Una inventada no pasa: se queda con la del centro
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-zona2', 'nombre', 'Otro', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'zona_horaria', 'Marte/Olympus',
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"algo","unidad":"visita","vence":{"activo":true,"modo":"inactividad","dias":30}}'::jsonb,
    'reglas', '{"maxVisitasDia":1,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  out := out || jsonb_build_object('2_una_inventada', n2.zona_horaria);

  -- 3) Sin decir nada: la hora del centro, donde vive la mayor parte del país
  execute 'reset role';
  out := out || jsonb_build_object('3_por_omision',
    (select column_default like '%Mexico_City%' from information_schema.columns
      where table_schema='public' and table_name='negocios' and column_name='zona_horaria'));

  -- 4) Corregirla desde Ajustes
  execute 'set local role authenticated';
  update public.negocios set zona_horaria = 'America/Tijuana' where id = n.id;
  out := out || jsonb_build_object('4_corregida', (select zona_horaria from public.negocios where id = n.id));
  -- ...pero no a una que no existe
  update public.negocios set zona_horaria = 'Ninguna/Parte' where id = n.id;
  out := out || jsonb_build_object('5_no_se_puede_romper', (select zona_horaria from public.negocios where id = n.id));
  execute 'reset role';

  -- 5) A un negocio en pausa no se le vencen los saldos de sus clientes: no
  --    pueden volver aunque quieran, no hay quién les selle.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-zona', 'Lucía Beltrán', '5216621110001', '05-14', true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id = n.id;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  emp := public.guardar_personal(n.id, 'Caro', '2468');
  perform public.registrar_visita(cli, null, null, emp, '2468');
  execute 'reset role';

  update public.visitas set en = now() - interval '90 days' where cliente_id = cli;
  update public.clientes set inscrito_en = now() - interval '120 days' where id = cli;
  update public.negocios set activo = false where id = n.id;

  perform set_config('request.jwt.claims', '', true);
  perform public.aplicar_vencimientos(null);
  out := out || jsonb_build_object('6_en_pausa_no_vence', (select saldo from public.clientes where id = cli));

  -- Y al volver a abrir, sí
  update public.negocios set activo = true where id = n.id;
  perform public.aplicar_vencimientos(null);
  out := out || jsonb_build_object('7_al_reabrir_si', (select saldo from public.clientes where id = cli));

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
