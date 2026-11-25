-- Devolverle la tarjeta a un cliente desde el mostrador.
--
-- Lo que importa aquí es quién puede y quién no: que la entrega la pueda crear
-- solo el personal del local con su PIN, que sirva una sola vez, que se venza,
-- y que el de al lado no pueda devolverle la tarjeta a un cliente ajeno.
--
-- Y lo que ya no se puede: pedir un código de verificación desde fuera. Ese
-- era el agujero —cualquiera con el número de un cliente leía el código en su
-- propia pantalla— y tiene que estar cerrado en la base, no solo en la app.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios;
  cli uuid; ajeno uuid; emp uuid;
  r jsonb; v_codigo text; v_token text; t text := ''; v_ok int := 0; v_mal int := 0;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'entrega1@cadencia.test'),
                                                       (u2, 'authenticated', 'authenticated', 'entrega2@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u2);

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-entrega', 'nombre', 'Café Entrega', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"1 café","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-entrega2', 'nombre', 'Otro', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"algo","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Otro');
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-entrega', 'Lucía Beltrán', '5216623330001', '05-14', true);
  perform public.unirse('prueba-entrega2', 'Ajeno', '5216623330002', '06-20', true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id = n.id;
  select id into ajeno from public.clientes where negocio_id = n2.id;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.guardar_personal(n.id, 'Caro', '1234', null);
  select id into emp from public.personal where negocio_id = n.id;

  -- 1. Con el PIN bueno, sale la entrega.
  r := public.entregar_tarjeta(cli, emp, '1234');
  if (r->>'ok')::boolean and length(r->>'codigo') = 32 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: no se pudo entregar con el PIN bueno: ' || coalesce(r->>'motivo','') || E'\n'; end if;
  v_codigo := r->>'codigo';

  -- 2. Y queda a nombre de quien la dio.
  if r->>'por' = 'Caro' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la entrega no quedó a nombre de nadie\n'; end if;

  -- 3. Con el PIN malo, no.
  r := public.entregar_tarjeta(cli, emp, '9999');
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: entregó la tarjeta con un PIN equivocado\n'; end if;

  -- 4. El de al lado no puede devolverle la tarjeta a un cliente ajeno.
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    r := public.entregar_tarjeta(cli, null, null);
    v_mal := v_mal + 1; t := t || E'MAL: el vecino pudo entregar la tarjeta de un cliente ajeno\n';
  exception when insufficient_privilege then v_ok := v_ok + 1;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'reset role';

  -- 5. El cliente la recoge con su teléfono y le toca una sesión.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.recoger_tarjeta('prueba-entrega', v_codigo);
  v_token := r->>'token';
  if (r->>'ok')::boolean and length(coalesce(v_token,'')) = 64 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: no pudo recogerla: ' || coalesce(r->>'motivo','') || E'\n'; end if;

  -- 6. Y esa sesión de verdad abre su tarjeta.
  r := public.mi_tarjeta(v_token);
  if (r->'cliente'->>'id') = cli::text then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la sesión no abre su tarjeta\n'; end if;

  -- 7. Una sola vez: el mismo código ya no sirve.
  r := public.recoger_tarjeta('prueba-entrega', v_codigo);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el mismo código sirvió dos veces\n'; end if;

  -- 8. Un código inventado tampoco.
  r := public.recoger_tarjeta('prueba-entrega', 'a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0');
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: un código inventado abrió una tarjeta\n'; end if;
  execute 'reset role';

  -- 9. Y uno vencido tampoco.
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.entregar_tarjeta(cli, emp, '1234');
  v_codigo := r->>'codigo';
  execute 'reset role';
  update public.entregas_tarjeta set vence_en = now() - interval '1 minute'
   where codigo_hash = public.cadencia_sha(v_codigo);
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.recoger_tarjeta('prueba-entrega', v_codigo);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: un código vencido abrió una tarjeta\n'; end if;

  -- 10. El código de un local no abre la tarjeta desde otro local.
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.entregar_tarjeta(cli, emp, '1234');
  v_codigo := r->>'codigo';
  execute 'reset role';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.recoger_tarjeta('prueba-entrega2', v_codigo);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el código abrió desde el local del vecino\n'; end if;

  -- 11. Pedir otra apaga la anterior: un QR equivocado deja de servir.
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.entregar_tarjeta(cli, emp, '1234');
  execute 'reset role';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.recoger_tarjeta('prueba-entrega', v_codigo);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la entrega vieja siguió sirviendo\n'; end if;

  -- 12. Y el camino viejo está cerrado: nadie de fuera pide un código.
  begin
    r := public.pedir_codigo('prueba-entrega', '5216623330001');
    v_mal := v_mal + 1; t := t || E'MAL: todavía se puede pedir un código desde fuera\n';
  exception when insufficient_privilege then v_ok := v_ok + 1;
  end;
  -- Pero el respaldo sí sigue abierto: con un código que el personal dio de
  -- viva voz, el cliente puede entrar. Sin código no sirve de nada.
  r := public.verificar_codigo('prueba-entrega', '5216623330001', '123456');
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: entró con un código inventado\n'; end if;

  -- 13. Y la tabla de entregas no se lee desde fuera.
  begin
    perform count(*) from public.entregas_tarjeta;
    v_mal := v_mal + 1; t := t || E'MAL: se puede leer la tabla de entregas\n';
  exception when insufficient_privilege then v_ok := v_ok + 1;
  end;
  execute 'reset role';

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
