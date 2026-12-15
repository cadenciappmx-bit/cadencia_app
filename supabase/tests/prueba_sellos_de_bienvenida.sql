-- La tarjeta nace con sellos puestos.
--
-- Lo que tiene que pasar, que es justo lo que se pidió:
--   · quien se inscribe después de prenderlo nace con los sellos del regalo;
--   · a quien ya estaba inscrito no se le mueve nada, ni al prenderlo ni al
--     cambiarlo;
--   · el regalo nunca llega a la meta, para que nadie se inscriba con el
--     premio ya ganado;
--   · no se registra como visita: los reportes siguen contando lo que pasó;
--   · y apagarlo devuelve todo a como estaba, sin tocar a nadie.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid();
  n public.negocios;
  viejo uuid; nuevo uuid; tercero uuid; cuarto uuid;
  emp uuid;
  t text := ''; v_ok int := 0; v_mal int := 0;
  v_saldo int; v_visitas int;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'bienvenida@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1);

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-bienvenida', 'nombre', 'El del regalo', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"Un café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform public.guardar_personal(n.id, 'Caro', '1234', null);
  select id into emp from public.personal where negocio_id = n.id;
  execute 'reset role';

  -- ------------------------------------------------------- antes de prenderlo
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-bienvenida', 'Lucía', '+526621230001', '04-10', true);
  execute 'reset role';
  select id, saldo into viejo, v_saldo from public.clientes where negocio_id = n.id and telefono like '%6621230001';

  -- 1. Sin el regalo prendido, una tarjeta nueva nace en cero, como siempre.
  if v_saldo = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: sin regalo, la tarjeta nació con %s\n', v_saldo); end if;

  -- --------------------------------------------------------------- se prende
  update public.negocios set lealtad = lealtad || '{"sellosBienvenida":2}'::jsonb where id = n.id;

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-bienvenida', 'Mario', '+526621230002', '05-11', true);
  execute 'reset role';
  select id, saldo into nuevo, v_saldo from public.clientes where negocio_id = n.id and telefono like '%6621230002';

  -- 2. Quien se inscribe después nace con los dos sellos del regalo.
  if v_saldo = 2 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: con regalo de 2, la tarjeta nació con %s\n', v_saldo); end if;

  -- 3. Y a la que ya estaba no se le movió nada. Es la garantía que se pidió.
  select saldo into v_saldo from public.clientes where id = viejo;
  if v_saldo = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: al prenderlo, la tarjeta vieja pasó a %s\n', v_saldo); end if;

  -- 4. El regalo no es una visita: nadie vino, y los reportes no deben creer
  --    que sí. Cero visitas en todo el negocio hasta aquí.
  select count(*) into v_visitas from public.visitas where negocio_id = n.id and deshecha_en is null;
  if v_visitas = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: el regalo dejó %s visitas\n', v_visitas); end if;

  -- 5. Sellar sigue sumando sobre lo regalado, no reemplazándolo.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.registrar_visita(nuevo, null::numeric, null::text, emp, '1234');
  select saldo into v_saldo from public.clientes where id = nuevo;
  if v_saldo = 3 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: tras sellar una vez sobre el regalo quedó en %s, no en 3\n', v_saldo); end if;
  execute 'reset role';

  -- ----------------------------------------------- un regalo que se pasa de la meta
  -- Alguien pone 10 en una tarjeta de 6. Si se obedeciera al pie de la letra,
  -- el cliente se inscribiría con el premio ya ganado.
  update public.negocios set lealtad = lealtad || '{"sellosBienvenida":10}'::jsonb where id = n.id;

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-bienvenida', 'Sofía', '+526621230003', '06-12', true);
  execute 'reset role';
  select id, saldo into tercero, v_saldo from public.clientes where negocio_id = n.id and telefono like '%6621230003';

  -- 6. Se queda en un sello menos que la meta.
  if v_saldo = 5 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: con regalo de 10 y meta 6, nació con %s y no con 5\n', v_saldo); end if;

  -- 7. El tope aguanta con cualquier meta: siempre uno menos, nunca la meta.
  if public.cadencia_bienvenida('{"mecanica":"sellos","goal":3,"sellosBienvenida":3}'::jsonb) = 2
     and public.cadencia_bienvenida('{"mecanica":"sellos","goal":12,"sellosBienvenida":99}'::jsonb) = 11
     and public.cadencia_bienvenida('{"mecanica":"sellos","goal":2,"sellosBienvenida":5}'::jsonb) = 1
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el tope de un sello menos que la meta no se respetó\n'; end if;

  -- ------------------------------------------------------------- se apaga
  update public.negocios set lealtad = lealtad - 'sellosBienvenida' where id = n.id;

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-bienvenida', 'Tere', '+526621230004', '07-13', true);
  execute 'reset role';
  select id, saldo into cuarto, v_saldo from public.clientes where negocio_id = n.id and telefono like '%6621230004';

  -- 8. Al apagarlo, las nuevas vuelven a nacer en cero.
  if v_saldo = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: apagado, la tarjeta nació con %s\n', v_saldo); end if;

  -- 9. Y a los de antes tampoco se les tocó al apagarlo.
  select saldo into v_saldo from public.clientes where id = nuevo;
  if v_saldo = 3 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL: al apagarlo, la tarjeta de Mario pasó a %s\n', v_saldo); end if;

  -- ------------------------------------------------- las otras mecánicas
  -- En puntos un "regalo de bienvenida" sería dinero, no un sello. La función
  -- lo ignora, aunque el número esté puesto.
  if public.cadencia_bienvenida('{"mecanica":"puntos","goal":300,"sellosBienvenida":3}'::jsonb) = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: en puntos el regalo no se ignoró\n'; end if;

  -- Y basura en el campo cuenta como cero, no revienta la inscripción.
  if public.cadencia_bienvenida('{"mecanica":"sellos","goal":6,"sellosBienvenida":"dos"}'::jsonb) = 0
     and public.cadencia_bienvenida('{"mecanica":"sellos","goal":6,"sellosBienvenida":-4}'::jsonb) = 0
     and public.cadencia_bienvenida('{"mecanica":"sellos","goal":6}'::jsonb) = 0
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: un valor raro en el campo no quedó en cero\n'; end if;

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
