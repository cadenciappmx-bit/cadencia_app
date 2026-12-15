-- Los avisos del panel, en el bolsillo del dueño.
--
-- Lo que tiene que pasar:
--   · una opinión bajo el umbral del negocio encola un aviso, y una buena no;
--   · el mismo aviso no sale dos veces;
--   · un empleado muy por encima de su promedio encola uno, una vez al día;
--   · pero no si lleva poquitas visitas, que eso es ruido;
--   · a un negocio apagado no se le avisa de nada;
--   · y sin la llave del reloj, la cola no se enseña.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  admin uuid := gen_random_uuid();
  ana   uuid := gen_random_uuid();
  n public.negocios;
  cli uuid; emp uuid; v_cod text; v_op uuid;
  t text := ''; v_ok int := 0; v_mal int := 0; v_n int; v_fila record;
begin
  insert into auth.users (id, aud, role, email) values
    (admin, 'authenticated', 'authenticated', 'avisos-admin@cadencia.test'),
    (ana,   'authenticated', 'authenticated', 'avisos-ana@cadencia.test');
  insert into public.plataforma_admins (user_id) values (admin);
  insert into public.ajustes_privados (clave, valor) values ('cron_clave', 'llave-de-prueba')
    on conflict (clave) do update set valor = 'llave-de-prueba';

  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  v_cod := (public.admin_nuevo_codigo(null))->>'codigo';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug','prueba-avisos-app','nombre','El de Ana','giro','cafeteria',
    'config','{"reviews":{"threshold":4}}'::jsonb,
    'lealtad','{"mecanica":"sellos","goal":5,"reward":"Un café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":20,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15,"alertaFactor":3}'::jsonb),
    'Ana', v_cod);
  perform public.guardar_personal(n.id, 'Caro', '1234', null);
  select id into emp from public.personal where negocio_id = n.id;
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  perform public.unirse('prueba-avisos-app','Lucía','+526621250001','04-10',true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id = n.id;

  -- ------------------------------------------------------ 1. opinión mala
  insert into public.opiniones (negocio_id, cliente_id, calificacion, comentario)
  values (n.id, cli, 2, 'Me cobraron de más y nadie me hizo caso')
  returning id into v_op;

  select count(*) into v_n from public.avisos_app where negocio_id = n.id and tipo = 'opinion';
  select * into v_fila from public.avisos_app where negocio_id = n.id and tipo = 'opinion' limit 1;
  if v_n = 1 and v_fila.user_id = ana and v_fila.cuerpo like 'Me cobraron%' and v_fila.ruta = '/panel/opiniones'
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: la opinión mala no encoló bien (%s avisos)\n', v_n); end if;

  -- 2. Una buena no avisa a nadie.
  insert into public.opiniones (negocio_id, cliente_id, calificacion, comentario)
  values (n.id, cli, 5, 'Todo excelente');
  select count(*) into v_n from public.avisos_app where negocio_id = n.id and tipo = 'opinion';
  if v_n = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: una opinión buena también avisó (%s)\n', v_n); end if;

  -- 3. El mismo aviso no sale dos veces.
  v_n := public.cadencia_encolar_aviso(n.id, 'opinion', 'x', 'y', '/panel/opiniones', 'opinion:' || v_op::text);
  if v_n = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la misma clave encoló otra vez\n'; end if;

  -- ------------------------------------------- 4. el empleado disparado
  -- Historia: una visita al día durante diez días. Hoy, doce.
  for v_n in 1..10 loop
    insert into public.visitas (negocio_id, cliente_id, en, ganado, personal_id, personal_nombre)
    values (n.id, cli, now() - make_interval(days => v_n), 1, emp, 'Caro');
  end loop;
  for v_n in 1..12 loop
    insert into public.visitas (negocio_id, cliente_id, en, ganado, personal_id, personal_nombre)
    values (n.id, cli, now(), 1, emp, 'Caro');
  end loop;

  v_n := public.cadencia_revisar_empleados();
  if v_n = 1 and exists (select 1 from public.avisos_app where negocio_id = n.id and tipo = 'empleado'
                           and titulo like '%Caro%' and ruta = '/panel/analisis')
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: el empleado disparado no encoló (%s)\n', v_n); end if;

  -- 5. Y no vuelve a avisar el mismo día.
  v_n := public.cadencia_revisar_empleados();
  if v_n = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el empleado avisó dos veces el mismo día\n'; end if;

  -- ------------------------------------------- 6. el piso contra el ruido
  -- Beto trabaja poco: una visita al día en la historia, tres hoy. Es 3× su
  -- promedio, pero tres sellos no son noticia.
  delete from public.avisos_app where negocio_id = n.id and tipo = 'empleado';
  for v_n in 1..10 loop
    insert into public.visitas (negocio_id, cliente_id, en, ganado, personal_nombre)
    values (n.id, cli, now() - make_interval(days => v_n), 1, 'Beto');
  end loop;
  for v_n in 1..3 loop
    insert into public.visitas (negocio_id, cliente_id, en, ganado, personal_nombre)
    values (n.id, cli, now(), 1, 'Beto');
  end loop;
  perform public.cadencia_revisar_empleados();
  if not exists (select 1 from public.avisos_app where negocio_id = n.id and tipo = 'empleado' and titulo like '%Beto%')
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: avisó por tres visitas, que es ruido\n'; end if;

  -- ------------------------------------------ 7. a un negocio apagado, nada
  delete from public.avisos_app where negocio_id = n.id;
  update public.negocios set activo = false where id = n.id;
  insert into public.opiniones (negocio_id, cliente_id, calificacion, comentario)
  values (n.id, cli, 1, 'Cerrado y sin avisar');
  perform public.cadencia_revisar_empleados();
  select count(*) into v_n from public.avisos_app where negocio_id = n.id;
  if v_n = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: un negocio apagado encoló %s avisos\n', v_n); end if;
  update public.negocios set activo = true where id = n.id;

  -- ------------------------------------- 8. la cola y la llave del reloj
  insert into public.aparatos (token, user_id, plataforma) values ('tok-de-prueba', ana, 'ios');
  perform public.cadencia_encolar_aviso(n.id, 'opinion', 'Hola', 'Qué tal', '/panel/opiniones', 'clave-suelta');

  select count(*) into v_n from public.avisos_app_pendientes('llave-de-prueba');
  if v_n = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: con la llave buena, la cola trajo %s\n', v_n); end if;

  select count(*) into v_n from public.avisos_app_pendientes('llave-inventada');
  if v_n = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: con una llave inventada se vio la cola\n'; end if;

  -- 9. Marcar lo enviado lo saca de la cola.
  v_n := public.avisos_app_enviados('llave-de-prueba',
           array(select id from public.avisos_app where negocio_id = n.id), null);
  if v_n >= 1 and (select count(*) from public.avisos_app_pendientes('llave-de-prueba')) = 0
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: lo enviado siguió en la cola\n'; end if;

  -- 10. Y un teléfono que Apple ya no conoce se olvida.
  v_n := public.avisos_app_olvidar('llave-de-prueba', array['tok-de-prueba']);
  if v_n = 1 and not exists (select 1 from public.aparatos where token = 'tok-de-prueba')
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el teléfono olvidado sigue registrado\n'; end if;

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
