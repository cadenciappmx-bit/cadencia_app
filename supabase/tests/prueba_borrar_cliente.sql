-- Borrar a un cliente del negocio.
--
-- Lo que tiene que pasar:
--   · el dueño puede, y se va todo lo que colgaba del cliente;
--   · el encargado NO puede: sellar se deshace, esto no;
--   · el dueño de enfrente tampoco, ni para mirar el resumen;
--   · el resumen cuenta bien ANTES de borrar, para poder enseñarlo;
--   · el teléfono queda libre y esa persona se puede volver a registrar
--     (que es la razón de borrar de verdad y no esconder la fila);
--   · y a los demás clientes del negocio no se les mueve nada.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid();   -- dueño
  u2 uuid := gen_random_uuid();   -- encargado del mismo negocio
  u3 uuid := gen_random_uuid();   -- dueño de otro negocio
  n public.negocios; otro public.negocios;
  emp uuid; ana uuid; beto uuid; t_ana text;
  r jsonb; v_res jsonb;
  t text := ''; v_ok int := 0; v_mal int := 0;
  v_n int;
begin
  insert into auth.users (id, aud, role, email) values
    (u1, 'authenticated', 'authenticated', 'dueno-bc@cadencia.test'),
    (u2, 'authenticated', 'authenticated', 'gerente-bc@cadencia.test'),
    (u3, 'authenticated', 'authenticated', 'ajeno-bc@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u3);

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-borrar-cli', 'nombre', 'El que borra', 'giro', 'tienda',
    'config', '{"blocks":{"fechas":true}}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":5,"reward":"Un café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform public.guardar_personal(n.id, 'Caro', '1234', null);
  select id into emp from public.personal where negocio_id = n.id;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  otro := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-bc-ajeno', 'nombre', 'La de enfrente', 'giro', 'tienda', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":5,"reward":"x","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":1}'::jsonb), 'Ajeno');
  execute 'reset role';

  -- El encargado se mete a mano: no hay función de prueba que lo haga.
  insert into public.miembros (negocio_id, user_id, rol, nombre) values (n.id, u2, 'gerente', 'Caro');

  -- Dos clientes: a uno se le borra, el otro es el testigo de que no se tocó.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  t_ana := public.unirse('prueba-borrar-cli', 'Ana Robles', '+526621260001', '03-14', true) ->> 'token';
  perform public.unirse('prueba-borrar-cli', 'Beto Salas', '+526621260002', '07-02', true);
  perform public.guardar_mi_fecha(t_ana, 'Mamá', 5, 14, null, 'Rosas');
  execute 'reset role';
  select id into ana from public.clientes where negocio_id = n.id and telefono like '%6621260001';
  select id into beto from public.clientes where negocio_id = n.id and telefono like '%6621260002';

  -- Se le pone historia a Ana para comprobar que se va con ella.
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.registrar_visita(ana, null, null, emp, '1234');
  perform public.registrar_visita(ana, null, null, emp, '1234');

  -- ------------------------------------------- 1. el resumen cuenta bien
  v_res := public.resumen_cliente(ana);
  if (v_res->>'nombre') = 'Ana Robles' and (v_res->>'visitas')::int = 2
     and (v_res->>'fechas')::int = 1 and (v_res->>'saldo')::int = 2 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 1: el resumen dio %s\n', v_res); end if;
  execute 'reset role';

  -- ------------------------------------------- 2. el encargado no puede
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    r := public.borrar_cliente(ana);
    v_mal := v_mal + 1; t := t || format(E'MAL 2: el encargado borró: %s\n', r);
  exception when sqlstate '42501' then v_ok := v_ok + 1;
  end;
  -- 3. Pero sí puede mirar el resumen: no le hace daño a nadie.
  begin
    if public.resumen_cliente(ana) is not null then v_ok := v_ok + 1;
    else v_mal := v_mal + 1; t := t || E'MAL 3: el encargado no pudo ni mirar\n'; end if;
  exception when others then v_mal := v_mal + 1; t := t || E'MAL 3: el resumen le negó al encargado\n';
  end;
  execute 'reset role';

  -- ------------------------------------------- 4. el de enfrente, nada
  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    r := public.borrar_cliente(ana);
    v_mal := v_mal + 1; t := t || format(E'MAL 4: el negocio de enfrente borró: %s\n', r);
  exception when sqlstate '42501' then v_ok := v_ok + 1;
  end;
  begin
    v_res := public.resumen_cliente(ana);
    v_mal := v_mal + 1; t := t || E'MAL 4b: el de enfrente leyó el resumen\n';
  exception when sqlstate '42501' then v_ok := v_ok + 1;
  end;
  execute 'reset role';

  -- ------------------------------------------- 5. el dueño sí
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.borrar_cliente(ana);
  if (r->>'ok')::boolean and (r->'borrado'->>'visitas')::int = 2 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 5: el dueño no pudo borrar: %s\n', r); end if;
  execute 'reset role';

  -- 6. Y se fue todo lo que colgaba de ella.
  select (select count(*) from public.clientes where id = ana)
       + (select count(*) from public.visitas where cliente_id = ana)
       + (select count(*) from public.fechas_cliente where cliente_id = ana)
       + (select count(*) from public.sesiones_cliente where cliente_id = ana) into v_n;
  if v_n = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 6: quedaron %s filas colgando de Ana\n', v_n); end if;

  -- 7. Beto sigue entero: no se llevó a nadie por delante.
  select count(*) into v_n from public.clientes where id = beto;
  if v_n = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL 7: también se borró el otro cliente\n'; end if;

  -- 8. El teléfono quedó libre: Ana se puede volver a registrar.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.unirse('prueba-borrar-cli', 'Ana Robles', '+526621260001', '03-14', true);
  if (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 8: su número quedó ocupado: %s\n', r); end if;
  execute 'reset role';

  -- 9. Borrar a quien ya no está contesta bonito, no revienta.
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.borrar_cliente(ana);
  if not (r->>'ok')::boolean and r->>'motivo' like '%ya no está%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 9: borrar dos veces dio %s\n', r); end if;

  -- 10. Y el resumen de un fantasma es nulo, no un error.
  if public.resumen_cliente(gen_random_uuid()) is null then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL 10: el resumen de un cliente inventado no fue nulo\n'; end if;
  execute 'reset role';

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
