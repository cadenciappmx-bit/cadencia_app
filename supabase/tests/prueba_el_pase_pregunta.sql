-- "¿Cuáles de mis pases cambiaron?", que es lo que pregunta el iPhone al
-- recibir el aviso y al deslizar el pase hacia abajo.
--
-- El caso que esto cuida: el dueño cambia la tarjeta —la meta, el color, el
-- premio— y la fila del cliente no se mueve ni un milímetro. Si la respuesta
-- mira solo al cliente, contesta "ninguno" y el pase se queda congelado en el
-- teléfono para siempre, por más avisos que se manden.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid();
  n public.negocios;
  cli uuid; emp uuid;
  v_disp text := 'PRUEBADISPOSITIVO0001';
  v_serial text := 'prueba-serial-0001';
  r jsonb; t text := ''; v_ok int := 0; v_mal int := 0;
  v_corte timestamptz;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'pase@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1);

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-pase', 'nombre', 'El del pase', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"Un café","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform public.guardar_personal(n.id, 'Caro', '1234', null);
  select id into emp from public.personal where negocio_id = n.id;
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-pase', 'Lucía', '+526621240001', '04-10', true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id = n.id;

  -- Un iPhone con el pase guardado, que acaba de bajarlo.
  insert into public.pases_apple (cliente_id, negocio_id, serial, dispositivo, push_token, bajado_en)
  values (cli, n.id, v_serial, v_disp, 'tok', now());

  -- El corte que el teléfono manda: "lo que tenga desde este momento".
  v_corte := now();

  -- 1. Sin que nada cambie, no hay nada que bajar.
  r := public.apple_seriales(v_disp, v_corte);
  if jsonb_array_length(r->'seriales') = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: sin cambios dijo que sí había\n'; end if;

  -- 2. Cambia la META del negocio. La fila del cliente no se toca.
  --    Este es el caso que estaba roto.
  update public.negocios set lealtad = jsonb_set(lealtad, '{goal}', to_jsonb(5)) where id = n.id;
  -- Y la fecha, en un UPDATE aparte: el disparador `cadencia_negocio_tocado`
  -- la pisa con `now()` cuando ve que cambió `lealtad`, y dentro de una
  -- transacción `now()` no avanza. Este segundo UPDATE no toca nada de lo que
  -- el disparador vigila, así que la fecha se queda como se pone.
  update public.negocios set actualizado_en = now() + interval '1 second' where id = n.id;
  r := public.apple_seriales(v_disp, v_corte);
  if jsonb_array_length(r->'seriales') = 1 and r->'seriales'->>0 = v_serial then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: al cambiar la meta, el iPhone no se entera\n'; end if;

  -- 3. Y el cliente, efectivamente, no se movió: la prueba de que lo que lo
  --    destapa es la fecha del negocio y no la suya.
  if (select actualizado_en from public.clientes where id = cli) <= v_corte then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la fila del cliente sí cambió; la prueba no prueba nada\n'; end if;

  -- 4. Un sello sí mueve al cliente, y también se tiene que ver.
  v_corte := now() + interval '2 seconds';
  update public.negocios set actualizado_en = now() - interval '1 hour' where id = n.id;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.registrar_visita(cli, null::numeric, null::text, emp, '1234');
  execute 'reset role';
  update public.clientes set actualizado_en = now() + interval '3 seconds' where id = cli;
  r := public.apple_seriales(v_disp, v_corte);
  if jsonb_array_length(r->'seriales') = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: al sellar, el iPhone no se entera\n'; end if;

  -- 5. Sin corte (un teléfono que pregunta por primera vez) salen todos.
  r := public.apple_seriales(v_disp, null);
  if jsonb_array_length(r->'seriales') = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: sin fecha de corte no devolvió el pase\n'; end if;

  -- 6. Y el pase de otro teléfono no se asoma aquí.
  r := public.apple_seriales('OTRODISPOSITIVO00002', null);
  if jsonb_array_length(r->'seriales') = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: contestó con pases de otro aparato\n'; end if;

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
