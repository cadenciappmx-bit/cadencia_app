-- El pase de turno.
--
-- Lo que tiene que pasar:
--   · empezar turno con el PIN devuelve un pase;
--   · el pase sella igual que el PIN, y cada uso lo renueva;
--   · un pase vencido, cerrado, de otro negocio o de otra persona no sirve;
--   · dar de baja al empleado mata su pase;
--   · `turno_vigente` sabe cuál vive y cuál no;
--   · y el PIN de cuatro dígitos sigue funcionando exactamente igual.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  n public.negocios; otro public.negocios;
  caro uuid; beto uuid; cli uuid;
  pase text; pase2 text; r jsonb; v record;
  antes timestamptz; despues timestamptz;
  t text := ''; ok int := 0; mal int := 0;
begin
  insert into auth.users (id, aud, role, email) values
    (u1,'authenticated','authenticated','turno1@cadencia.test'),
    (u2,'authenticated','authenticated','turno2@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u2);

  perform set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object('slug','prueba-turno','nombre','Turnos','giro','cafeteria',
    'config','{}'::jsonb,
    'lealtad','{"mecanica":"sellos","goal":8,"reward":"Un café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":9,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb),'Uziel');
  perform public.guardar_personal(n.id,'Caro','1234',null);
  perform public.guardar_personal(n.id,'Beto','5678',null);
  select id into caro from public.personal where negocio_id=n.id and nombre='Caro';
  select id into beto from public.personal where negocio_id=n.id and nombre='Beto';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub',u2,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  otro := public.crear_negocio(jsonb_build_object('slug','prueba-turno-2','nombre','El de enfrente','giro','cafeteria',
    'config','{}'::jsonb,
    'lealtad','{"mecanica":"sellos","goal":5,"reward":"x","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas','{"maxVisitasDia":9}'::jsonb),'Otro');
  perform public.guardar_personal(otro.id,'Ajeno','9999',null);
  execute 'reset role';

  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  perform public.unirse('prueba-turno','Lucía','+526621280001','04-10',true);
  execute 'reset role';
  select id into cli from public.clientes where negocio_id=n.id and telefono like '%6621280001';

  perform set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1. Empezar turno con el PIN entrega un pase.
  r := public.verificar_pin(n.id, caro, '1234');
  pase := r->>'turno';
  if (r->>'ok')::boolean and pase ~ '^[0-9a-f]{64}$' then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 1: no dio pase: %s\n', r); end if;

  -- 2. El PIN equivocado no entrega nada.
  r := public.verificar_pin(n.id, caro, '0000');
  if not (r->>'ok')::boolean and (r->>'turno') is null then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 2: el PIN malo dio pase: %s\n', r); end if;

  -- 3. Con el pase se sella, sin volver a teclear el PIN.
  r := public.registrar_visita(cli, null, null, caro, pase);
  if (r->>'ok')::boolean and r->>'atendio' = 'Caro' then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 3: el pase no selló: %s\n', r); end if;

  -- 4. Y sin decir quién, también: el pase ya dice quién es.
  r := public.registrar_visita(cli, null, null, null, pase);
  if (r->>'ok')::boolean and r->>'atendio' = 'Caro' then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 4: el pase solo no selló: %s\n', r); end if;

  -- 5. Cada uso lo renueva: nunca se vence en un día de trabajo.
  execute 'reset role';
  select vence_en into antes from public.turnos where token_hash = public.cadencia_sha(pase);
  update public.turnos set vence_en = now() + interval '1 hour' where token_hash = public.cadencia_sha(pase);
  execute 'set local role authenticated';
  perform public.registrar_visita(cli, null, null, null, pase);
  execute 'reset role';
  select vence_en into despues from public.turnos where token_hash = public.cadencia_sha(pase);
  execute 'set local role authenticated';
  if despues > now() + interval '13 hours' then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 5: no se renovó: %s\n', despues); end if;

  -- 6. Un pase de otra persona del mismo negocio se rechaza.
  r := public.registrar_visita(cli, null, null, beto, pase);
  if not (r->>'ok')::boolean and r->>'motivo' like '%no es de esa persona%' then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 6: pasó con otro empleado: %s\n', r); end if;

  -- 7. turno_vigente dice que sí.
  if (public.turno_vigente(pase)->>'ok')::boolean then ok:=ok+1;
  else mal:=mal+1; t := t || E'MAL 7: turno_vigente dijo que no a un pase vivo\n'; end if;

  -- 8. Vencido, no sirve.
  execute 'reset role';
  update public.turnos set vence_en = now() - interval '1 minute' where token_hash = public.cadencia_sha(pase);
  execute 'set local role authenticated';
  r := public.registrar_visita(cli, null, null, null, pase);
  if not (r->>'ok')::boolean and r->>'motivo' like '%turno se cerró%'
     and not (public.turno_vigente(pase)->>'ok')::boolean then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 8: un pase vencido siguió sellando: %s\n', r); end if;

  -- 9. Cerrar turno lo mata de verdad.
  r := public.verificar_pin(n.id, caro, '1234');
  pase2 := r->>'turno';
  perform public.cerrar_turno(pase2);
  r := public.registrar_visita(cli, null, null, null, pase2);
  if not (r->>'ok')::boolean then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 9: siguió sellando tras cerrar: %s\n', r); end if;

  -- 10. Dar de baja al empleado invalida su pase.
  r := public.verificar_pin(n.id, beto, '5678');
  pase2 := r->>'turno';
  execute 'reset role';
  update public.personal set activo = false where id = beto;
  execute 'set local role authenticated';
  r := public.registrar_visita(cli, null, null, null, pase2);
  if not (r->>'ok')::boolean and r->>'motivo' like '%no está activo%' then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 10: un empleado de baja siguió sellando: %s\n', r); end if;
  execute 'reset role';
  update public.personal set activo = true where id = beto;
  execute 'set local role authenticated';

  -- 11. Un pase del negocio de enfrente no sirve aquí.
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',u2,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  pase2 := public.verificar_pin(otro.id, (select id from public.personal where negocio_id=otro.id), '9999')->>'turno';
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.registrar_visita(cli, null, null, null, pase2);
  if not (r->>'ok')::boolean then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 11: un pase ajeno selló aquí: %s\n', r); end if;

  -- 12. Y el PIN de siempre sigue funcionando igual.
  r := public.registrar_visita(cli, null, null, caro, '1234');
  if (r->>'ok')::boolean and r->>'atendio' = 'Caro' then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 12: el PIN de 4 dígitos dejó de servir: %s\n', r); end if;

  -- 13. Y el PIN equivocado sigue fallando, sin que el pase lo salve.
  r := public.registrar_visita(cli, null, null, caro, '0000');
  if not (r->>'ok')::boolean and r->>'motivo' like 'PIN incorrecto%' then ok:=ok+1;
  else mal:=mal+1; t := t || format(E'MAL 13: el PIN malo pasó: %s\n', r); end if;

  execute 'reset role';
  raise exception 'RESULTADO %', format(E'\n%s de 13 bien\n%s', ok, t);
end $$;

rollback;
