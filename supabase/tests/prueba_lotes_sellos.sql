-- Sellar en grupo, por lista de celulares.
--
-- Lo que importa aquí: que no se cuele nadie de otro negocio, que nadie se
-- selle dos veces, que los números se comparen en serio (sin lada, con +52,
-- con el 521 viejo, de otro país) y que deshacer no le quite un sello a quien
-- ya lo gastó en un premio.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; n2 public.negocios;
  ana uuid; beto uuid; carla uuid; dana uuid; viejo uuid; ajeno uuid; emp uuid;
  r jsonb; lote uuid; lista jsonb; t text := ''; v_ok int := 0; v_mal int := 0;
  v_n int;
begin
  insert into auth.users (id, aud, role, email) values
    (u1, 'authenticated', 'authenticated', 'lote1@cadencia.test'),
    (u2, 'authenticated', 'authenticated', 'lote2@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u2);

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  -- Una quiniela: un sello por jornada, uno al día como mucho.
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-lote', 'nombre', 'La Quiniela', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":6,"reward":"Una cerveza","unidad":"visita","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":1,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  perform public.guardar_personal(n.id, 'Caro', '1234', null);
  select id into emp from public.personal where negocio_id = n.id;

  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  n2 := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-lote2', 'nombre', 'El de junto', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"puntos","pesosPorBloque":10,"puntosPorBloque":1,"vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Otro');
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.unirse('prueba-lote',  'Ana',   '+526621110001', '03-04', true);
  perform public.unirse('prueba-lote',  'Beto',  '+526621110002', '04-05', true);
  perform public.unirse('prueba-lote',  'Carla', '+526621110003', '05-06', true);
  perform public.unirse('prueba-lote',  'Dana',  '+15205550123',  '06-07', true);  -- de Arizona
  perform public.unirse('prueba-lote',  'Viejo', '+5216621110005', '07-08', true); -- con el "1" de antes
  perform public.unirse('prueba-lote2', 'Ajeno', '+526629990001', '08-09', true);
  execute 'reset role';
  select id into ana   from public.clientes where negocio_id = n.id and telefono = '526621110001';
  select id into beto  from public.clientes where negocio_id = n.id and telefono = '526621110002';
  select id into carla from public.clientes where negocio_id = n.id and telefono = '526621110003';
  select id into dana  from public.clientes where negocio_id = n.id and telefono = '15205550123';
  select id into viejo from public.clientes where negocio_id = n.id and telefono = '5216621110005';
  select id into ajeno from public.clientes where negocio_id = n2.id;

  if viejo is not null then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el número con 521 no se guardó como se esperaba\n'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);

  -- 1. Apagado por omisión: nadie puede sellar en grupo sin permiso.
  r := public.lotes_disponible(n.id);
  if not (r->>'ok')::boolean and r->>'motivo' = 'apagado' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: venía encendido de fábrica\n'; end if;

  execute 'reset role';
  insert into public.lotes_sellos_permiso (negocio_id) values (n.id), (n2.id);
  execute 'set local role authenticated';

  -- 2. Encendido y con tarjeta de sellos: sí.
  r := public.lotes_disponible(n.id);
  if (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: encendido y de sellos, y aun así dijo que no: ' || coalesce(r->>'motivo','') || E'\n'; end if;

  -- 3. Encendido pero de puntos: no, porque una lista no trae cuánto gastó nadie.
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  r := public.lotes_disponible(n2.id);
  if not (r->>'ok')::boolean and r->>'motivo' like '%puntos%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: dejó sellar en grupo una tarjeta de puntos\n'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);

  -- La lista como la manda el navegador: lo que pegó la persona y lo que
  -- libphonenumber entendió.
  lista := jsonb_build_array(
    jsonb_build_object('crudo', '662 111 0001',     'e164', '526621110001'),  -- sin lada, se la puso el navegador
    jsonb_build_object('crudo', '+52 662 111 0002', 'e164', '526621110002'),  -- con +52
    jsonb_build_object('crudo', '+521 662 1110005', 'e164', '526621110005'),  -- el 521 ya normalizado
    jsonb_build_object('crudo', '+1 520 555 0123',  'e164', '15205550123'),   -- de otro país
    jsonb_build_object('crudo', '662 111 0001',     'e164', '526621110001'),  -- repetido
    jsonb_build_object('crudo', 'holaquetal',       'e164', null),            -- inválido
    jsonb_build_object('crudo', '662 999 0001',     'e164', '526629990001'),  -- del negocio de junto
    jsonb_build_object('crudo', '662 111 0003',     'e164', '526621110003'));

  -- 4. La vista previa cuenta bien.
  r := public.lote_revisar(n.id, 'Jornada 14', lista);
  if (r->'cuenta'->>'sellado')::int = 5 and (r->'cuenta'->>'repetido')::int = 1
     and (r->'cuenta'->>'invalido')::int = 1 and (r->'cuenta'->>'no_encontrado')::int = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la vista previa contó ' || (r->>'cuenta') || E'\n'; end if;

  -- 5. Y no escribió nada: revisar no sella.
  execute 'reset role';
  select count(*) into v_n from public.lotes_sellos;
  execute 'set local role authenticated';
  if v_n = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la vista previa dejó un lote creado\n'; end if;

  -- 6. Con el PIN equivocado no pasa nada de nada.
  r := public.lote_sellar(n.id, 'Jornada 14', '52', lista, emp, '9999');
  execute 'reset role';
  select count(*) into v_n from public.lotes_sellos;
  execute 'set local role authenticated';
  if not (r->>'ok')::boolean and v_n = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: con el PIN malo selló o dejó el lote hecho\n'; end if;

  -- 7. Con el PIN bueno sella a los cinco.
  r := public.lote_sellar(n.id, 'Jornada 14', '52', lista, emp, '1234');
  lote := (r->>'lote_id')::uuid;
  if (r->>'ok')::boolean and (r->'cuenta'->>'sellado')::int = 5 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: selló ' || coalesce(r->>'cuenta', r->>'motivo') || E'\n'; end if;

  -- 8. Cada quien con su sello, el de Arizona y el del 521 incluidos.
  if (select count(*) from public.clientes
       where id in (ana, beto, carla, dana, viejo) and saldo = 1) = 5 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: los saldos no quedaron en 1\n'; end if;

  -- 9. Y el del negocio de junto sigue sin tocar. Se mira sin la sesión
  --    puesta: con ella, el dueño ni siquiera ve a ese cliente (y eso también
  --    es parte de lo que queremos).
  execute 'reset role';
  select saldo into v_n from public.clientes where id = ajeno;
  execute 'set local role authenticated';
  if v_n = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: le selló a un cliente de otro negocio\n'; end if;

  -- 10. El sello es una visita de verdad, con su nombre y todo: es la misma
  --     función del escáner, así que cuenta igual en los reportes.
  if (select count(*) from public.visitas
       where negocio_id = n.id and deshecha_en is null and personal_nombre = 'Caro') = 5 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: no quedaron las cinco visitas a nombre de Caro\n'; end if;

  -- 11. Pegar otra vez la misma lista en el mismo lote no sella a nadie.
  r := public.lote_sellar(n.id, 'jornada 14', '52', lista, emp, '1234');  -- a propósito en minúsculas
  if (r->'cuenta'->>'sellado')::int = 0 and (r->'cuenta'->>'ya_en_lote')::int = 5
     and (r->>'lote_id')::uuid = lote then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: al repegar la lista hizo ' || coalesce(r->>'cuenta','?') || E'\n'; end if;
  if (select count(*) from public.clientes where id in (ana, beto, carla, dana, viejo) and saldo = 1) = 5 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: al repegar la lista alguien quedó con dos sellos\n'; end if;

  -- 12. Un lote nuevo el mismo día choca con el tope de visitas por día.
  r := public.lote_sellar(n.id, 'Jornada 15', '52', lista, emp, '1234');
  if (r->'cuenta'->>'ya_hoy')::int = 5 and (r->'cuenta'->>'sellado')::int = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: se saltó el tope de visitas por día: ' || coalesce(r->>'cuenta','?') || E'\n'; end if;

  -- 13. Mil es mil.
  r := public.lote_revisar(n.id, 'Jornada 16',
    (select jsonb_agg(jsonb_build_object('crudo', g::text, 'e164', '52662' || lpad(g::text, 7, '0')))
       from generate_series(1, 1001) g));
  if not (r->>'ok')::boolean and r->>'motivo' like '%1000%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: aceptó más de 1000 celulares\n'; end if;

  -- 14. El de junto no puede sellar en mi negocio.
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin
    r := public.lote_sellar(n.id, 'Robada', '52', lista, null, null);
    v_mal := v_mal + 1; t := t || E'MAL: el vecino pudo sellar en un negocio ajeno\n';
  exception when insufficient_privilege then v_ok := v_ok + 1;
  end;
  begin
    perform public.lote_detalle(lote);
    v_mal := v_mal + 1; t := t || E'MAL: el vecino pudo leer el detalle de un lote ajeno\n';
  exception when insufficient_privilege then v_ok := v_ok + 1;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);

  -- 15. Las tablas no se leen de frente, ni siendo del negocio.
  begin
    perform count(*) from public.lotes_sellos_renglones;
    v_mal := v_mal + 1; t := t || E'MAL: se puede leer la tabla de renglones de frente\n';
  exception when insufficient_privilege then v_ok := v_ok + 1;
  end;

  -- Carla llega a la meta y se lleva su premio. Ese premio se comió sus seis
  -- sellos, y uno de ellos es el del lote.
  execute 'reset role';
  update public.clientes set saldo = 6 where id = carla;
  execute 'set local role authenticated';
  r := public.canjear(carla, null, emp, '1234', null);
  if (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: no se pudo canjear: ' || coalesce(r->>'motivo','') || E'\n'; end if;

  -- 16. Deshacer el lote: a los cuatro les quita su sello…
  r := public.lote_deshacer(lote, emp, '1234');
  if (r->>'ok')::boolean and (r->>'quitados')::int = 4 and (r->>'intactos')::int = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: deshacer dio ' || coalesce(r::text,'?') || E'\n'; end if;

  -- 17. …y a Carla no, porque ya lo gastó.
  if (select saldo from public.clientes where id = ana) = 0
     and (select saldo from public.clientes where id = carla) = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: los saldos después de deshacer no cuadran\n'; end if;
  if exists (select 1 from public.lote_detalle(lote) d
              where d.nombre = 'Carla' and d.sin_deshacer like '%premio%') then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: no reportó por qué no revirtió el de Carla\n'; end if;

  -- 18. Las visitas quedaron marcadas, no borradas.
  if (select count(*) from public.visitas
       where negocio_id = n.id and deshecha_en is not null and deshecha_por = 'Caro') = 4 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: las visitas del lote no quedaron marcadas como deshechas\n'; end if;

  -- 19. Deshacer dos veces, no.
  r := public.lote_deshacer(lote, emp, '1234');
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: dejó deshacer el mismo lote dos veces\n'; end if;

  -- 20. Y un lote deshecho ya no recibe más sellos: que se haga otro.
  r := public.lote_sellar(n.id, 'Jornada 14', '52', lista, emp, '1234');
  if not (r->>'ok')::boolean and r->>'motivo' like '%deshizo%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: se le pudo seguir sellando a un lote deshecho\n'; end if;

  -- 21. El historial enseña lo que pasó.
  if (select count(*) from public.lotes_del_negocio(n.id)) = 2
     and (select creado_por from public.lotes_del_negocio(n.id) where nombre = 'Jornada 14') = 'Caro' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el historial no salió como se esperaba\n'; end if;

  execute 'reset role';
  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
