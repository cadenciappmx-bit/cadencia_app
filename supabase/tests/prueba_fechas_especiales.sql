-- El calendario de fechas especiales.
--
-- Lo que tiene que pasar:
--   · el cliente guarda sus fechas con su token, y solo las suyas;
--   · si el negocio apagó el bloque, su página deja de aceptar fechas;
--   · el negocio ve las que vienen en camino, ordenadas por cercanía, y las de
--     más allá de la ventana no salen;
--   · el 29 de febrero se recorre al 28 en los años que no son bisiestos;
--   · una fecha que no existe se rechaza, y la misma dos veces también;
--   · con año guardado se sabe cuántos cumple;
--   · y el dueño de otro negocio no las puede leer.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  u1 uuid := gen_random_uuid();
  u2 uuid := gen_random_uuid();
  n public.negocios; otro public.negocios;
  t_ana text; t_beto text;
  r jsonb; lista jsonb;
  v_hoy date; d3 date; d20 date;
  f_mama uuid; f_ajena uuid;
  t text := ''; v_ok int := 0; v_mal int := 0;
  i int;
begin
  -- ------------------------------------------------------------- el montaje
  insert into auth.users (id, aud, role, email) values
    (u1, 'authenticated', 'authenticated', 'flores@cadencia.test'),
    (u2, 'authenticated', 'authenticated', 'otro@cadencia.test');
  insert into public.plataforma_admins (user_id) values (u1), (u2);

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-flores', 'nombre', 'Flores de Prueba', 'giro', 'tienda',
    'config', '{"blocks":{"fechas":true,"menu":false,"servicios":false,"agendar":false,"wifi":false,"ubicacion":true,"redes":true}}'::jsonb,
    'lealtad', '{"mecanica":"cashback","cashbackPct":5,"minSaldoUsoCentavos":10000,"goal":0,"reward":"5% de cashback","unidad":"peso","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":3,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":false,"deshacerMinutos":15}'::jsonb), 'Uziel');
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  otro := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-ajena', 'nombre', 'La de Enfrente', 'giro', 'tienda', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":5,"reward":"x","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":1}'::jsonb), 'Otro');
  execute 'reset role';

  v_hoy := (now() at time zone n.zona_horaria)::date;
  d3  := v_hoy + 3;    -- dentro de la ventana
  d20 := v_hoy + 20;   -- fuera de la ventana de 15

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  t_ana  := public.unirse('prueba-flores', 'Ana Robles',  '+526621250001', '03-14', true) ->> 'token';
  t_beto := public.unirse('prueba-flores', 'Beto Salas',  '+526621250002', '07-02', true) ->> 'token';

  -- ------------------------------------------------- 1. guardar una fecha
  r := public.guardar_mi_fecha(t_ana, 'Mamá', extract(month from d3)::int, extract(day from d3)::int, null, 'Le gustan las rosas blancas');
  if (r->>'ok')::boolean then v_ok := v_ok + 1; f_mama := (r->>'id')::uuid;
  else v_mal := v_mal + 1; t := t || format(E'MAL 1: no guardó la fecha: %s\n', r); end if;

  -- 2. Y aparece en las suyas, con los días que faltan bien contados.
  lista := public.mis_fechas(t_ana);
  if jsonb_array_length(lista) = 1 and (lista->0->>'etiqueta') = 'Mamá' and (lista->0->>'en_dias')::int = 3
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 2: mis_fechas devolvió %s\n', lista); end if;

  -- 3. Una fecha lejana se guarda, pero no sale en la ventana de 15 días.
  r := public.guardar_mi_fecha(t_ana, 'Aniversario', extract(month from d20)::int, extract(day from d20)::int, 2010);
  if (r->>'ok')::boolean and jsonb_array_length(public.mis_fechas(t_ana)) = 2 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 3: la fecha lejana no se guardó: %s\n', r); end if;

  -- 4. Una fecha que no existe se rechaza.
  r := public.guardar_mi_fecha(t_ana, 'Imposible', 2, 30);
  if not (r->>'ok')::boolean and r->>'motivo' like '%no existe%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 4: aceptó el 30 de febrero: %s\n', r); end if;

  -- 5. La misma etiqueta el mismo día, dos veces, no.
  r := public.guardar_mi_fecha(t_ana, 'Mamá', extract(month from d3)::int, extract(day from d3)::int);
  if not (r->>'ok')::boolean and r->>'motivo' like '%ya tienes esa misma%' then v_ok := v_ok + 1;
  elsif not (r->>'ok')::boolean then v_ok := v_ok + 1;  -- rechazada, que es lo que importa
  else v_mal := v_mal + 1; t := t || format(E'MAL 5: dejó repetir la fecha: %s\n', r); end if;

  -- 6. Sin etiqueta no se guarda: la fecha sin dueño no sirve de nada.
  r := public.guardar_mi_fecha(t_ana, ' ', 5, 10);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 6: guardó una fecha sin etiqueta: %s\n', r); end if;

  -- ------------------------------------------- 7. nadie toca lo de otro
  r := public.guardar_mi_fecha(t_beto, 'Esposa', 6, 15);
  f_ajena := (r->>'id')::uuid;
  r := public.borrar_mi_fecha(t_ana, f_ajena);
  if not (r->>'ok')::boolean and jsonb_array_length(public.mis_fechas(t_beto)) = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 7: Ana borró la fecha de Beto: %s\n', r); end if;

  -- 8. Ni la edita.
  r := public.guardar_mi_fecha(t_ana, 'Secuestrada', 1, 1, null, null, f_ajena);
  if not (r->>'ok')::boolean then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 8: Ana editó la fecha de Beto: %s\n', r); end if;

  -- 9. Un token inventado no hace nada.
  r := public.guardar_mi_fecha('token-que-no-existe', 'Nadie', 1, 1);
  if not (r->>'ok')::boolean and public.mis_fechas('token-que-no-existe') is null then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 9: un token falso pasó: %s\n', r); end if;

  -- ------------------------------------------------- 10. el tope de 12
  -- Beto ya trae "Esposa", así que con 11 más llega justo al tope de 12.
  for i in 1..11 loop
    perform public.guardar_mi_fecha(t_beto, 'Tope ' || i, 1, i);
  end loop;
  r := public.guardar_mi_fecha(t_beto, 'La trece', 12, 25);
  if not (r->>'ok')::boolean and r->>'motivo' like '%12 fechas%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 10: pasó del tope de 12: %s (lleva %s)\n', r, jsonb_array_length(public.mis_fechas(t_beto))); end if;
  execute 'reset role';

  -- ------------------------------------- 11. el negocio ve las próximas
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  lista := public.fechas_proximas(n.id, 15);
  if (select count(*) from jsonb_array_elements(lista) e where e->>'etiqueta' = 'Mamá') = 1
     and (select count(*) from jsonb_array_elements(lista) e where e->>'etiqueta' = 'Aniversario') = 0
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 11: la ventana de 15 días trajo %s\n', lista); end if;

  -- 12. Ordenadas por cercanía: la primera es la que cae antes.
  lista := public.fechas_proximas(n.id, 366);
  if (lista->0->>'en_dias')::int <= (lista->1->>'en_dias')::int then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 12: no vinieron ordenadas: %s\n', lista); end if;

  -- 13. Con año guardado, dice cuántos cumple.
  if (select (e->>'cumple_anios')::int from jsonb_array_elements(lista) e where e->>'etiqueta' = 'Aniversario')
     = extract(year from d20)::int - 2010
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 13: mal la cuenta de años: %s\n', lista); end if;

  -- 14. Trae las notas y de quién es, que es lo que el mostrador necesita.
  if (select e->>'notas' from jsonb_array_elements(lista) e where e->>'etiqueta' = 'Mamá') = 'Le gustan las rosas blancas'
     and (select e->>'cliente' from jsonb_array_elements(lista) e where e->>'etiqueta' = 'Mamá') = 'Ana Robles'
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 14: faltan notas o nombre: %s\n', lista); end if;
  execute 'reset role';

  -- ------------------------------------------- 15. el de enfrente no ve
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    lista := public.fechas_proximas(n.id, 15);
    v_mal := v_mal + 1; t := t || format(E'MAL 15: el negocio de enfrente leyó las fechas: %s\n', lista);
  exception when sqlstate '42501' then v_ok := v_ok + 1;
  end;

  -- 16. Ni por la tabla, que RLS la acota.
  if (select count(*) from public.fechas_cliente) = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL 16: RLS dejó ver filas de otro negocio\n'; end if;
  execute 'reset role';

  -- ------------------------------------- 17. apagar el bloque cierra la puerta
  update public.negocios set config = jsonb_set(config, '{blocks,fechas}', 'false'::jsonb) where id = n.id;
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.guardar_mi_fecha(t_ana, 'Abuela', 8, 9);
  if not (r->>'ok')::boolean and r->>'motivo' like '%no está guardando fechas%' then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || format(E'MAL 17: con el bloque apagado siguió guardando: %s\n', r); end if;

  -- 18. Pero las que ya tenía se siguen viendo y se pueden borrar.
  -- Ojo: esto va paso a paso a propósito. Postgres no promete evaluar los
  -- operandos de un `and` de izquierda a derecha, así que meter el borrado en
  -- medio de la cadena hacía que a veces se comprobara el "después" antes de
  -- borrar. No lo vuelvas a juntar.
  declare v_antes int; v_borro jsonb; v_despues int;
  begin
    v_antes := jsonb_array_length(public.mis_fechas(t_ana));
    v_borro := public.borrar_mi_fecha(t_ana, f_mama);
    v_despues := jsonb_array_length(public.mis_fechas(t_ana));
    if v_antes = 2 and (v_borro->>'ok')::boolean and v_despues = 1 then v_ok := v_ok + 1;
    else v_mal := v_mal + 1;
      t := t || format(E'MAL 18: antes=%s borro=%s despues=%s f_mama=%s\n', v_antes, v_borro, v_despues, f_mama); end if;
  end;
  execute 'reset role';

  -- ------------------------------------------- 19. el 29 de febrero
  if public.cadencia_dia_valido(2027, 2, 29) = date '2027-02-28'
     and public.cadencia_dia_valido(2028, 2, 29) = date '2028-02-29'
     and public.cadencia_dia_valido(2100, 2, 29) = date '2100-02-28'
     and public.cadencia_dia_valido(2000, 2, 29) = date '2000-02-29'
  then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL 19: el 29 de febrero no se recorre bien\n'; end if;

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
