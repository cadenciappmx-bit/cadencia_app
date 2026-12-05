-- Sellar en grupo: las funciones.
--
-- Regla de oro de este archivo: aquí no se sella. Quien sella es
-- `registrar_visita`, exactamente la misma que usa el escáner, con su PIN, su
-- tope de visitas por día, su regla de sucursal y su renglón en `visitas`. Lo
-- de aquí es el acarreo: convertir una lista pegada en una serie de llamadas a
-- esa función, y anotar qué contestó cada una.
--
-- Eso tiene una consecuencia buena y hay que decirla: si mañana cambia la
-- forma de sellar, cambia sola aquí también. Y una consecuencia incómoda: el
-- PIN se verifica una vez por persona (bcrypt, ~4.6 ms medidos en esta base),
-- así que las tandas van de cien en cien y no de mil en mil. Con el índice
-- único de `(lote, cliente)`, reintentar una tanda no sella a nadie dos veces.

-- ---------------------------------------------------------------------------
-- 1. ¿Este negocio puede?
-- ---------------------------------------------------------------------------
--
-- Apagado por omisión. Y encendido no basta: la mecánica tiene que ser de
-- sellos por visita. Una lista de celulares no trae cuánto gastó cada quien,
-- así que en puntos o cashback `registrar_visita` rechazaría todo, y lo mismo
-- si el negocio exige ticket. Más vale decirlo en la pantalla que dejar que
-- alguien pegue doscientos números para recibir doscientos "no".

create or replace function public.lotes_disponible(p_negocio uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare n public.negocios;
begin
  select * into n from public.negocios where id = p_negocio;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Ese negocio no existe.'); end if;
  if not public.cadencia_es_miembro(n.id, array['dueno','gerente']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.lotes_sellos_permiso where negocio_id = n.id) then
    return jsonb_build_object('ok', false, 'motivo', 'apagado');
  end if;
  if coalesce(n.lealtad->>'mecanica', 'sellos') <> 'sellos' then
    return jsonb_build_object('ok', false, 'motivo',
      'Sellar en grupo es para tarjetas de sellos. Esta tarjeta es de ' || (n.lealtad->>'mecanica') || '.');
  end if;
  if public.cadencia_requiere_monto(n.lealtad, n.reglas) then
    return jsonb_build_object('ok', false, 'motivo',
      'Esta tarjeta pide el monto de la compra, y una lista de celulares no lo trae.');
  end if;
  if n.reglas->>'ticket' = 'obligatorio' then
    return jsonb_build_object('ok', false, 'motivo',
      'Esta tarjeta pide número de ticket, y una lista de celulares no lo trae.');
  end if;
  return jsonb_build_object('ok', true, 'tope', 1000);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. A quién le tocaría
-- ---------------------------------------------------------------------------
--
-- La vista previa. No escribe nada: ni crea el lote, ni sella, ni deja rastro.
-- Los números llegan ya normalizados a E.164 por el navegador (libphonenumber);
-- aquí se vuelven a revisar la forma y la pertenencia, porque lo que decide a
-- quién se le sella no puede ser el navegador.
--
-- Lo que devuelve en "sellado" es un pronóstico, no una promesa: el tope de
-- visitas del día se mira aquí igual que lo mira `registrar_visita`, pero la
-- última palabra la tiene ella al confirmar.

create or replace function public.lote_revisar(p_negocio uuid, p_nombre text, p_lista jsonb)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  n public.negocios;
  v_puede jsonb;
  v_lote uuid;
  v_tope int;
  e jsonb;
  v_crudo text; v_e164 text; v_cli uuid; v_nom text; v_res text;
  v_vistos text[] := '{}';
  v_detalle jsonb := '[]'::jsonb;
  v_cuenta jsonb := jsonb_build_object('sellado', 0, 'no_encontrado', 0, 'invalido', 0,
                                       'repetido', 0, 'ya_hoy', 0, 'ya_en_lote', 0);
begin
  v_puede := public.lotes_disponible(p_negocio);
  if not (v_puede->>'ok')::boolean then return v_puede; end if;
  select * into n from public.negocios where id = p_negocio;
  if jsonb_typeof(p_lista) <> 'array' then
    return jsonb_build_object('ok', false, 'motivo', 'La lista no llegó bien.');
  end if;
  if jsonb_array_length(p_lista) > 1000 then
    return jsonb_build_object('ok', false, 'motivo', 'Son más de 1000 celulares. Pártelo en dos listas.');
  end if;

  select id into v_lote from public.lotes_sellos
   where negocio_id = p_negocio and lower(btrim(nombre)) = lower(btrim(coalesce(p_nombre, '')));
  v_tope := coalesce((n.reglas->>'maxVisitasDia')::int, 1);

  for e in select * from jsonb_array_elements(p_lista) loop
    v_crudo := left(coalesce(e->>'crudo', ''), 40);
    v_e164  := nullif(regexp_replace(coalesce(e->>'e164', ''), '\D', '', 'g'), '');
    v_cli := null; v_nom := null;

    if v_e164 is null or v_e164 !~ '^[0-9]{8,15}$' then
      v_res := 'invalido';
    elsif v_e164 = any (v_vistos) then
      v_res := 'repetido';
    else
      v_vistos := v_vistos || v_e164;
      select c.id, c.nombre into v_cli, v_nom from public.clientes c
       where c.negocio_id = p_negocio and c.telefono = v_e164;
      -- Un celular mexicano escrito con el "1" de antes (+521 662…) es el
      -- mismo número que sin él. libphonenumber lo quita al normalizar; una
      -- tarjeta vieja puede traerlo puesto. No es adivinar: es el mismo
      -- número escrito de las dos formas que existen.
      if v_cli is null and v_e164 ~ '^52[0-9]{10}$' then
        select c.id, c.nombre into v_cli, v_nom from public.clientes c
         where c.negocio_id = p_negocio and c.telefono = '521' || substr(v_e164, 3);
      end if;

      if v_cli is null then
        v_res := 'no_encontrado';
      elsif v_lote is not null and exists (
              select 1 from public.lotes_sellos_renglones r
               where r.lote_id = v_lote and r.cliente_id = v_cli
                 and r.resultado = 'sellado' and r.deshecho_en is null) then
        v_res := 'ya_en_lote';
      elsif (select count(*) from public.visitas v
              where v.cliente_id = v_cli and v.paquete_cliente_id is null and v.deshecha_en is null
                and (v.en at time zone n.zona_horaria)::date
                    = (now() at time zone n.zona_horaria)::date) >= v_tope then
        v_res := 'ya_hoy';
      else
        v_res := 'sellado';
      end if;
    end if;

    v_cuenta := jsonb_set(v_cuenta, array[v_res], to_jsonb((v_cuenta->>v_res)::int + 1));
    v_detalle := v_detalle || jsonb_build_object(
      'crudo', v_crudo, 'e164', v_e164, 'resultado', v_res, 'nombre', v_nom);
  end loop;

  return jsonb_build_object('ok', true, 'lote_id', v_lote, 'cuenta', v_cuenta, 'detalle', v_detalle);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Sellar la tanda
-- ---------------------------------------------------------------------------
--
-- El lote lo identifica su nombre: mandar otra vez "Jornada 14" cae en el
-- mismo lote, y quien ya tenga su sello ahí rebota en el índice único. Por eso
-- el navegador puede partir la lista en tandas y reintentar la que se le caiga
-- sin miedo a sellar doble.

create or replace function public.lote_sellar(
  p_negocio uuid, p_nombre text, p_lada text, p_lista jsonb,
  p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  n public.negocios;
  v_puede jsonb;
  v_quien record;
  v_lote public.lotes_sellos;
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_lada text := coalesce(nullif(regexp_replace(coalesce(p_lada, ''), '\D', '', 'g'), ''), '52');
  v_ya int;
  e jsonb;
  v_crudo text; v_e164 text; v_cli uuid; v_res text; v_motivo text; v_visita uuid;
  v_vistos text[] := '{}';
  v_r jsonb;
  v_cuenta jsonb := jsonb_build_object('sellado', 0, 'no_encontrado', 0, 'invalido', 0,
                                       'repetido', 0, 'ya_hoy', 0, 'ya_en_lote', 0, 'rechazado', 0);
begin
  v_puede := public.lotes_disponible(p_negocio);
  if not (v_puede->>'ok')::boolean then return v_puede; end if;
  select * into n from public.negocios where id = p_negocio;
  if v_nombre = '' then return jsonb_build_object('ok', false, 'motivo', 'Ponle nombre al lote.'); end if;
  if length(v_nombre) > 60 then return jsonb_build_object('ok', false, 'motivo', 'El nombre es muy largo.'); end if;
  if jsonb_typeof(p_lista) <> 'array' or jsonb_array_length(p_lista) = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'No llegó ningún celular.');
  end if;
  if jsonb_array_length(p_lista) > 200 then
    return jsonb_build_object('ok', false, 'motivo', 'Esta tanda trae demasiados. Mándalos de cien en cien.');
  end if;

  -- El PIN, una vez, antes de tocar nada: si está mal, que no quede ni el lote.
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;

  select * into v_lote from public.lotes_sellos
   where negocio_id = p_negocio and lower(btrim(nombre)) = lower(v_nombre) for update;
  if not found then
    -- Dos tandas de la misma lista pueden llegar juntas y querer estrenar el
    -- lote las dos. Gana una; la otra vuelve por el que ya quedó. De aquí en
    -- adelante el `for update` de arriba las pone en fila.
    begin
      insert into public.lotes_sellos (negocio_id, nombre, lada, creado_por)
      values (p_negocio, v_nombre, v_lada, coalesce(v_quien.nombre, 'el dueño'))
      returning * into v_lote;
    exception when unique_violation then
      select * into v_lote from public.lotes_sellos
       where negocio_id = p_negocio and lower(btrim(nombre)) = lower(v_nombre) for update;
    end;
  end if;
  if v_lote.deshecho_en is not null then
    return jsonb_build_object('ok', false, 'motivo',
      'Ese lote ya se deshizo. Si lo quieres volver a sellar, ponle otro nombre.');
  end if;

  select count(*) into v_ya from public.lotes_sellos_renglones where lote_id = v_lote.id;
  if v_ya + jsonb_array_length(p_lista) > 1000 then
    return jsonb_build_object('ok', false, 'motivo',
      format('Un lote aguanta 1000 celulares y este ya lleva %s.', v_ya));
  end if;

  for e in select * from jsonb_array_elements(p_lista) loop
    v_crudo := left(coalesce(e->>'crudo', ''), 40);
    v_e164  := nullif(regexp_replace(coalesce(e->>'e164', ''), '\D', '', 'g'), '');
    v_cli := null; v_motivo := null; v_visita := null;

    if v_e164 is null or v_e164 !~ '^[0-9]{8,15}$' then
      v_res := 'invalido'; v_motivo := 'No parece un número de celular.';
    elsif v_e164 = any (v_vistos) then
      v_res := 'repetido'; v_motivo := 'Venía dos veces en la lista.';
    else
      v_vistos := v_vistos || v_e164;
      select c.id into v_cli from public.clientes c
       where c.negocio_id = p_negocio and c.telefono = v_e164;
      if v_cli is null and v_e164 ~ '^52[0-9]{10}$' then
        select c.id into v_cli from public.clientes c
         where c.negocio_id = p_negocio and c.telefono = '521' || substr(v_e164, 3);
      end if;

      if v_cli is null then
        v_res := 'no_encontrado'; v_motivo := 'Ese celular no tiene tarjeta aquí.';
      elsif exists (select 1 from public.lotes_sellos_renglones r
                     where r.lote_id = v_lote.id and r.cliente_id = v_cli
                       and r.resultado = 'sellado' and r.deshecho_en is null) then
        v_res := 'ya_en_lote'; v_motivo := 'Ya tenía su sello de este lote.';
      else
        -- Aquí sella la de siempre. Entre `begin` y `exception` porque un solo
        -- renglón con algo raro no puede tumbar los otros noventa y nueve.
        begin
          v_r := public.registrar_visita(v_cli, null::numeric, null::text, p_personal, p_pin);
          if coalesce((v_r->>'ok')::boolean, false) then
            v_res := 'sellado';
            v_visita := (v_r->>'visita_id')::uuid;
          elsif v_r->>'motivo' like 'Ya sumó%' then
            v_res := 'ya_hoy'; v_motivo := v_r->>'motivo';
          else
            v_res := 'rechazado'; v_motivo := v_r->>'motivo';
          end if;
        exception when others then
          v_res := 'rechazado'; v_motivo := left(sqlerrm, 120);
        end;
      end if;
    end if;

    insert into public.lotes_sellos_renglones
      (lote_id, negocio_id, crudo, e164, cliente_id, visita_id, resultado, motivo)
    values (v_lote.id, p_negocio, v_crudo, v_e164, v_cli, v_visita, v_res, v_motivo);

    v_cuenta := jsonb_set(v_cuenta, array[v_res], to_jsonb((v_cuenta->>v_res)::int + 1));
  end loop;

  return jsonb_build_object('ok', true, 'lote_id', v_lote.id, 'lote', v_lote.nombre,
                            'cuenta', v_cuenta, 'atendio', v_quien.nombre);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Deshacer el lote
-- ---------------------------------------------------------------------------
--
-- No reusa `deshacer_visita` y hay que explicar por qué: esa función solo
-- permite deshacer dentro de los primeros quince minutos, que es la regla
-- correcta para el mostrador —ahí deshacer es corregir un dedazo— y la
-- equivocada para un lote, que se descubre mal al día siguiente. Cambiarla
-- sería cambiar el comportamiento del escáner, así que esta hace lo mismo
-- —marcar la visita y restar el saldo— nada más que acotada a los renglones
-- de un lote.
--
-- Y una cosa que `deshacer_visita` no hace: si la persona ya canjeó su premio
-- en el mismo momento o después de ese sello, el sello ya se gastó.
-- ("o en el mismo momento" no es un detalle: dentro de una transacción
--  `now()` no avanza, y sin eso la prueba de abajo pasaba por casualidad.) Quitárselo le dejaría el saldo
-- por debajo de lo que de verdad tiene. A esa no se le toca y se reporta.

create or replace function public.lote_deshacer(
  p_lote uuid, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_lote public.lotes_sellos;
  n public.negocios;
  v_quien record;
  r record;
  v_ganado int;
  v_quitados int := 0;
  v_intactos int := 0;
begin
  select * into v_lote from public.lotes_sellos where id = p_lote for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Ese lote no existe.'); end if;
  if not public.cadencia_es_miembro(v_lote.negocio_id, array['dueno','gerente']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  if v_lote.deshecho_en is not null then
    return jsonb_build_object('ok', false, 'motivo', 'Ese lote ya se había deshecho.');
  end if;
  select * into n from public.negocios where id = v_lote.negocio_id;
  if n.lealtad->>'mecanica' = 'cashback' then
    return jsonb_build_object('ok', false, 'motivo',
      'La tarjeta cambió a cashback desde que se hizo este lote. Deshazlo a mano.');
  end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;

  for r in
    select rr.id, rr.cliente_id, rr.visita_id, rr.en
      from public.lotes_sellos_renglones rr
     where rr.lote_id = v_lote.id and rr.resultado = 'sellado'
       and rr.deshecho_en is null and rr.visita_id is not null
     order by rr.en
  loop
    if exists (select 1 from public.canjes k
                where k.cliente_id = r.cliente_id and k.en >= r.en and k.deshecha_en is null) then
      update public.lotes_sellos_renglones
         set sin_deshacer = 'Ya canjeó un premio con ese sello.'
       where id = r.id;
      v_intactos := v_intactos + 1;
      continue;
    end if;

    update public.visitas
       set deshecha_en = now(), deshecha_por = coalesce(v_quien.nombre, 'el dueño')
     where id = r.visita_id and deshecha_en is null
     returning ganado into v_ganado;
    if not found then
      update public.lotes_sellos_renglones
         set sin_deshacer = 'Esa visita ya se había deshecho.'
       where id = r.id;
      v_intactos := v_intactos + 1;
      continue;
    end if;

    update public.clientes set saldo = greatest(0, saldo - coalesce(v_ganado, 1))
     where id = r.cliente_id;
    update public.lotes_sellos_renglones set deshecho_en = now() where id = r.id;
    v_quitados := v_quitados + 1;
  end loop;

  update public.lotes_sellos
     set deshecho_en = now(), deshecho_por = coalesce(v_quien.nombre, 'el dueño')
   where id = v_lote.id;

  return jsonb_build_object('ok', true, 'quitados', v_quitados, 'intactos', v_intactos);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Para la pantalla: el historial y el detalle
-- ---------------------------------------------------------------------------

create or replace function public.lotes_del_negocio(p_negocio uuid, p_cuantos int default 20)
returns table (id uuid, nombre text, creado_en timestamptz, creado_por text,
               sellados int, no_encontrados int, invalidos int, otros int,
               deshecho_en timestamptz, deshecho_por text)
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno','gerente']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  return query
    select l.id, l.nombre, l.creado_en, l.creado_por,
           count(*) filter (where r.resultado = 'sellado' and r.deshecho_en is null)::int,
           count(*) filter (where r.resultado = 'no_encontrado')::int,
           count(*) filter (where r.resultado = 'invalido')::int,
           count(*) filter (where r.resultado in ('repetido', 'ya_hoy', 'ya_en_lote', 'rechazado'))::int,
           l.deshecho_en, l.deshecho_por
      from public.lotes_sellos l
      left join public.lotes_sellos_renglones r on r.lote_id = l.id
     where l.negocio_id = p_negocio
     group by l.id
     order by l.creado_en desc
     limit greatest(1, least(coalesce(p_cuantos, 20), 100));
end;
$$;

create or replace function public.lote_detalle(p_lote uuid)
returns table (crudo text, e164 text, nombre text, resultado text, motivo text,
               sin_deshacer text, deshecho_en timestamptz, cliente_id uuid)
language plpgsql stable security definer set search_path = public, extensions as $$
declare v_negocio uuid;
begin
  select negocio_id into v_negocio from public.lotes_sellos where id = p_lote;
  if v_negocio is null then return; end if;
  if not public.cadencia_es_miembro(v_negocio, array['dueno','gerente']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  return query
    select r.crudo, r.e164, c.nombre, r.resultado, r.motivo, r.sin_deshacer, r.deshecho_en, r.cliente_id
      from public.lotes_sellos_renglones r
      left join public.clientes c on c.id = r.cliente_id
     where r.lote_id = p_lote
     order by r.en, r.crudo;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Quién puede llamarlas
-- ---------------------------------------------------------------------------
--
-- Solo gente con sesión iniciada; adentro, cada una revisa que sea del negocio.

revoke execute on function public.lotes_disponible(uuid) from public, anon;
revoke execute on function public.lote_revisar(uuid, text, jsonb) from public, anon;
revoke execute on function public.lote_sellar(uuid, text, text, jsonb, uuid, text) from public, anon;
revoke execute on function public.lote_deshacer(uuid, uuid, text) from public, anon;
revoke execute on function public.lotes_del_negocio(uuid, int) from public, anon;
revoke execute on function public.lote_detalle(uuid) from public, anon;

grant execute on function public.lotes_disponible(uuid) to authenticated;
grant execute on function public.lote_revisar(uuid, text, jsonb) to authenticated;
grant execute on function public.lote_sellar(uuid, text, text, jsonb, uuid, text) to authenticated;
grant execute on function public.lote_deshacer(uuid, uuid, text) to authenticated;
grant execute on function public.lotes_del_negocio(uuid, int) to authenticated;
grant execute on function public.lote_detalle(uuid) to authenticated;
