-- El PIN del mostrador puede ser opcional.
--
-- Lo que tiene que pasar:
--   · a un negocio de hoy (sin la llave en `reglas`) no le cambia NADA: sigue
--     pidiendo PIN, sigue contando los 5 intentos y sigue bloqueando;
--   · venir sin PIN cuando sí se exige ya no quema uno de los 5 intentos;
--   · apagándolo, basta con decir quién atiende, y la visita se le atribuye a
--     esa persona (el reporte por empleado no se pierde);
--   · apagándolo NO se afloja lo demás: un empleado inactivo o de otro negocio
--     sigue rechazado;
--   · y al volver a prenderlo, se vuelve a pedir.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid();
  n public.negocios;
  caro uuid; beto uuid; ajeno uuid;
  cli uuid;
  r jsonb; v_quien record;
  t text := ''; v_ok int := 0; v_mal int := 0;
  v_intentos int; v_nombre text; v_personal uuid;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'pinopcional@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1);

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  -- Ojo: `reglas` va SIN la llave pinObligatorio, igual que los 15 negocios
  -- que ya están dados de alta. Ese es el caso que no se puede romper.
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-pin-opcional', 'nombre', 'El del mostrador', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":8,"reward":"Un café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform public.guardar_personal(n.id, 'Caro', '1234', null);
  perform public.guardar_personal(n.id, 'Beto', '5678', null);
  select id into caro from public.personal where negocio_id = n.id and nombre = 'Caro';
  select id into beto from public.personal where negocio_id = n.id and nombre = 'Beto';
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-pin-opcional', 'Lucía', '+526621240001', '04-10', true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id = n.id and telefono like '%6621240001';

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- ============================== A. Sin la llave: todo como siempre =========

  -- 1. El PIC correcto abre el turno.
  r := public.verificar_pin(n.id, caro, '1234');
  if (r->>'ok')::boolean and r->>'nombre' = 'Caro' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 1: el PIN correcto no abrió el turno: %s\n', r); end if;

  -- 2. El equivocado se rechaza, como siempre.
  r := public.verificar_pin(n.id, caro, '9999');
  if not (r->>'ok')::boolean and r->>'motivo' like 'PIN incorrecto%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 2: el PIN equivocado no se rechazó: %s\n', r); end if;

  -- 3. Venir sin PIN se rechaza, pero NO cuenta como intento fallido.
  execute 'reset role';
  update public.personal set intentos_fallidos = 0, bloqueado_hasta = null where id = caro;
  execute 'set local role authenticated';
  r := public.verificar_pin(n.id, caro, null);
  execute 'reset role';
  select intentos_fallidos into v_intentos from public.personal where id = caro;
  execute 'set local role authenticated';
  if not (r->>'ok')::boolean and v_intentos = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 3: sin PIN quedó %s y los intentos en %s\n', r, v_intentos); end if;

  -- 4. Y sellar sin PIN tampoco se vale.
  r := public.registrar_visita(cli, null, null, caro, null);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 4: selló sin PIN con la regla ausente: %s\n', r); end if;

  -- 5. Sin decir quién atiende, sigue pidiendo que se elija (camino viejo).
  r := public.verificar_pin(n.id, null, null);
  if not (r->>'ok')::boolean and r->>'motivo' like 'Elige quién atiende%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 5: sin personal no pidió elegir: %s\n', r); end if;

  -- ============================== B. Con la regla apagada ====================
  execute 'reset role';
  update public.negocios set reglas = reglas || '{"pinObligatorio":false}'::jsonb where id = n.id;
  execute 'set local role authenticated';

  -- 6. Basta con decir quién atiende, sin PIN.
  r := public.verificar_pin(n.id, caro, null);
  if (r->>'ok')::boolean and r->>'nombre' = 'Caro' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 6: no abrió el turno sin PIN: %s\n', r); end if;

  -- 7. Y la visita se sella y queda a nombre de esa persona.
  r := public.registrar_visita(cli, null, null, beto, null);
  if (r->>'ok')::boolean and r->>'atendio' = 'Beto' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 7: no selló sin PIN: %s\n', r); end if;

  execute 'reset role';
  select personal_id, personal_nombre into v_personal, v_nombre
    from public.visitas where cliente_id = cli order by en desc limit 1;
  execute 'set local role authenticated';
  -- 8. El reporte por empleado no se pierde: la visita trae el id de Beto.
  if v_personal = beto and v_nombre = 'Beto' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 8: la visita quedó con personal %s / %s\n', v_personal, v_nombre); end if;

  -- 9. Mandar el PIN de todos modos sigue valiendo.
  r := public.verificar_pin(n.id, caro, '1234');
  if (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 9: con la regla apagada, el PIN correcto falló: %s\n', r); end if;

  -- 10. Sin decir quién atiende, lo atiende el dueño (camino que ya existía).
  r := public.verificar_pin(n.id, null, null);
  if (r->>'ok')::boolean and r->>'nombre' = 'Uziel' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 10: sin personal no atendió el dueño: %s\n', r); end if;

  -- 11. Un empleado dado de baja sigue rechazado: apagar el PIN no afloja esto.
  execute 'reset role';
  update public.personal set activo = false where id = beto;
  execute 'set local role authenticated';
  r := public.verificar_pin(n.id, beto, null);
  if not (r->>'ok')::boolean and r->>'motivo' like '%no está activo%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 11: un empleado inactivo pasó sin PIN: %s\n', r); end if;
  execute 'reset role';
  update public.personal set activo = true where id = beto;
  execute 'set local role authenticated';

  -- 12. Y un id que no es de este negocio, tampoco.
  ajeno := gen_random_uuid();
  r := public.verificar_pin(n.id, ajeno, null);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 12: pasó un empleado ajeno: %s\n', r); end if;

  -- ============================== C. Al volver a prenderla ===================
  execute 'reset role';
  update public.negocios set reglas = reglas || '{"pinObligatorio":true}'::jsonb where id = n.id;
  execute 'set local role authenticated';

  -- 13. Se vuelve a pedir, sin que nadie tenga que tocar nada más.
  r := public.registrar_visita(cli, null, null, caro, null);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 13: siguió sellando sin PIN después de prenderla: %s\n', r); end if;

  -- 14. Y el bloqueo por 5 intentos sigue vivo.
  execute 'reset role';
  update public.personal set intentos_fallidos = 0, bloqueado_hasta = null where id = caro;
  execute 'set local role authenticated';
  for i in 1..5 loop perform public.verificar_pin(n.id, caro, '0000'); end loop;
  r := public.verificar_pin(n.id, caro, '1234');
  if not (r->>'ok')::boolean and r->>'motivo' like '%bloqueado%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 14: el bloqueo por intentos se perdió: %s\n', r); end if;

  execute 'reset role';
  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
