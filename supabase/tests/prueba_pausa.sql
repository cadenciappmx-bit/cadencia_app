-- Pausar una cuenta.
--
-- Lo que tiene que pasar: deja de operar y no se pierde nada. No se sella, no
-- se canjea, no se inscribe gente nueva; pero el dueño sigue viendo todo lo
-- suyo, y al reactivar queda exactamente como estaba.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid();
  n public.negocios;
  cli uuid; emp uuid;
  r jsonb; t text := ''; v_ok int := 0; v_mal int := 0;
  v_saldo int; v_clientes int; v_visitas int;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'pausa@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1);

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-pausa', 'nombre', 'El de la prueba', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":3,"reward":"Un café","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform public.guardar_personal(n.id, 'Caro', '1234', null);
  select id into emp from public.personal where negocio_id = n.id;
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-pausa', 'Lucía', '+526621230001', '04-10', true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id = n.id;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);

  -- Con la cuenta viva, todo normal: dos sellos para llegar a la meta.
  r := public.registrar_visita(cli, null::numeric, null::text, emp, '1234');
  if (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: no selló con la cuenta activa\n'; end if;

  -- ---------------------------------------------------------------- pausa
  execute 'reset role';
  update public.negocios set activo = false where id = n.id;
  execute 'set local role authenticated';

  -- 2. No se sella.
  r := public.registrar_visita(cli, null::numeric, null::text, emp, '1234');
  if not (r->>'ok')::boolean and r->>'motivo' like '%pausa%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: selló con la cuenta en pausa\n'; end if;

  -- 3. No se canjea. (Se le pone el saldo a mano para que lo único que
  --    estorbe sea la pausa y no la meta.)
  execute 'reset role';
  update public.clientes set saldo = 9 where id = cli;
  execute 'set local role authenticated';
  r := public.canjear(cli, null, emp, '1234', null);
  if not (r->>'ok')::boolean and r->>'motivo' like '%pausa%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: canjeó con la cuenta en pausa\n'; end if;

  -- 4. No se inscribe gente nueva, ni con el enlace directo.
  execute 'reset role';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.unirse('prueba-pausa', 'Nuevo', '+526621230002', '05-11', true);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: se inscribió alguien con la cuenta en pausa\n'; end if;

  -- 5. Y la página del local no abre.
  if public.pagina_publica('prueba-pausa') is null then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la página del local sigue abriendo\n'; end if;
  execute 'reset role';

  -- 6. Pero no se borró nada: el dueño sigue viendo a los suyos.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select count(*) into v_clientes from public.clientes where negocio_id = n.id;
  select count(*) into v_visitas from public.visitas where negocio_id = n.id and deshecha_en is null;
  if v_clientes = 1 and v_visitas = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: en pausa se ven %s clientes y %s visitas\n', v_clientes, v_visitas); end if;

  -- ------------------------------------------------------------ reactivar
  execute 'reset role';
  update public.negocios set activo = true where id = n.id;
  execute 'set local role authenticated';

  -- 7. Vuelve a sellar como si nada, y sobre el saldo que ya tenía.
  r := public.registrar_visita(cli, null::numeric, null::text, emp, '1234');
  select saldo into v_saldo from public.clientes where id = cli;
  if (r->>'ok')::boolean and v_saldo = 10 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: al reactivar no selló o el saldo quedó en %s\n', v_saldo); end if;

  -- 8. Y la página del local vuelve a abrir.
  execute 'reset role';
  if public.pagina_publica('prueba-pausa') is not null then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: al reactivar la página no volvió\n'; end if;

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
