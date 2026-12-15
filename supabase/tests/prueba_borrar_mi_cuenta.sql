-- Borrar mi cuenta, con dos semanas de arrepentimiento.
--
-- Lo que tiene que pasar:
--   · al pedirla, el negocio se apaga pero no se borra ni un renglón;
--   · mientras está pendiente no se puede sellar;
--   · al cancelar, todo vuelve a como estaba —y si estaba pausado, pausado—;
--   · a los catorce días se borra de verdad, con todo lo que cuelga;
--   · un negocio con dos dueños NO se va: solo sale quien se dio de baja;
--   · y la cuenta de la plataforma no se puede borrar desde ahí.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  admin uuid := gen_random_uuid();
  ana   uuid := gen_random_uuid();   -- dueña de un negocio suyo
  beto  uuid := gen_random_uuid();   -- socio de un negocio compartido
  solo public.negocios; junto public.negocios;
  cli uuid; emp uuid;
  r jsonb; b jsonb; t text := ''; v_ok int := 0; v_mal int := 0;
  v_activo boolean; v_n int; v_cod text;
begin
  insert into auth.users (id, aud, role, email) values
    (admin, 'authenticated', 'authenticated', 'baja-admin@cadencia.test'),
    (ana,   'authenticated', 'authenticated', 'baja-ana@cadencia.test'),
    (beto,  'authenticated', 'authenticated', 'baja-beto@cadencia.test');
  insert into public.plataforma_admins (user_id) values (admin);

  -- --------------------------------------------------- el negocio de Ana
  -- El alta pide un código de cadencia, igual que en la vida real: lo da el
  -- admin y el dueño lo usa una sola vez.
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_cod := (public.admin_nuevo_codigo(null))->>'codigo';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  solo := public.crear_negocio(jsonb_build_object(
    'slug','prueba-baja-sola','nombre','El de Ana','giro','cafeteria','config','{}'::jsonb,
    'lealtad','{"mecanica":"sellos","goal":5,"reward":"Un café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":3,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb),'Ana', v_cod);
  perform public.guardar_personal(solo.id, 'Caro', '1234', null);
  select id into emp from public.personal where negocio_id = solo.id;
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  perform public.unirse('prueba-baja-sola','Lucía','+526621240001','04-10',true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id = solo.id;

  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.registrar_visita(cli, null::numeric, null::text, emp, '1234');

  -- ------------------------------------------------------------ 1. se pide
  r := public.pedir_baja('ya no lo uso');
  b := public.mi_baja();
  select activo into v_activo from public.negocios where id = solo.id;
  if (r->>'ok')::boolean and (b->>'pedida')::boolean and (b->>'dias')::int = 14 and not v_activo
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: al pedir la baja: ok=%s dias=%s activo=%s\n', r->>'ok', b->>'dias', v_activo); end if;

  -- 2. Pero no se borró nada: el cliente y su visita siguen ahí.
  select count(*) into v_n from public.clientes where negocio_id = solo.id;
  if v_n = 1 and (select count(*) from public.visitas where negocio_id = solo.id) = 1
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: la baja borró datos antes de tiempo (%s clientes)\n', v_n); end if;

  -- 3. Y mientras está pendiente, no se sella.
  r := public.registrar_visita(cli, null::numeric, null::text, emp, '1234');
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: con la baja pendiente todavía se pudo sellar\n'; end if;

  -- 4. La pantalla enseña qué se va a ir, con lo que trae adentro.
  if (b->'negocios'->0->>'nombre') = 'El de Ana' and (b->'negocios'->0->>'clientes')::int = 1
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: mi_baja no enseña bien el negocio: %s\n', b->'negocios'); end if;

  -- ------------------------------------------------------- 5. se cancela
  r := public.cancelar_baja();
  select activo into v_activo from public.negocios where id = solo.id;
  if (r->>'ok')::boolean and v_activo and not ((public.mi_baja())->>'pedida')::boolean
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: al cancelar no volvió (activo=%s)\n', v_activo); end if;

  -- 6. Y vuelve a sellar como si nada.
  r := public.registrar_visita(cli, null::numeric, null::text, emp, '1234');
  if (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: tras cancelar no se pudo sellar: %s\n', r->>'motivo'); end if;

  -- ---------------------------- 7. el que ya estaba pausado sigue pausado
  execute 'reset role';
  update public.negocios set activo = false where id = solo.id;  -- lo pausa la plataforma
  execute 'set local role authenticated';
  perform public.pedir_baja(null);
  perform public.cancelar_baja();
  select activo into v_activo from public.negocios where id = solo.id;
  if not v_activo then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: cancelar la baja reactivó un negocio que estaba pausado\n'; end if;
  execute 'reset role';
  update public.negocios set activo = true where id = solo.id;

  -- ------------------------------------------ 8. el negocio compartido
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  v_cod := (public.admin_nuevo_codigo(null))->>'codigo';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  junto := public.crear_negocio(jsonb_build_object(
    'slug','prueba-baja-junto','nombre','El de los dos','giro','cafeteria','config','{}'::jsonb,
    'lealtad','{"mecanica":"sellos","goal":5,"reward":"Un café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":1,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb),'Ana', v_cod);
  execute 'reset role';
  insert into public.miembros (negocio_id, user_id, rol, nombre) values (junto.id, beto, 'dueno', 'Beto');

  -- Con dos dueños, ese negocio no entra en la baja de Ana.
  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  b := public.mi_baja();
  if jsonb_array_length(b->'negocios') = 1 and (b->'negocios'->0->>'nombre') = 'El de Ana'
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: el negocio compartido entró en la baja: %s\n', b->'negocios'); end if;

  -- ------------------------------------------------- 9. se ejecuta de verdad
  perform public.pedir_baja(null);
  execute 'reset role';
  r := public.cadencia_ejecutar_bajas(now() + interval '15 days');

  -- El suyo se fue, con cliente y visitas.
  if not exists (select 1 from public.negocios where id = solo.id)
     and not exists (select 1 from public.clientes where id = cli)
     and not exists (select 1 from auth.users where id = ana)
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: a los 15 días no se borró todo lo que debía\n'; end if;

  -- 10. El compartido sigue de pie, y Beto sigue siendo su dueño.
  if exists (select 1 from public.negocios where id = junto.id)
     and exists (select 1 from public.miembros where negocio_id = junto.id and user_id = beto)
     and not exists (select 1 from public.miembros where negocio_id = junto.id and user_id = ana)
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el negocio compartido no sobrevivió a la baja del socio\n'; end if;

  -- ------------------------------- 11. la cuenta de la plataforma no se borra
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.pedir_baja(null);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la cuenta de la plataforma pudo darse de baja\n'; end if;
  execute 'reset role';

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
