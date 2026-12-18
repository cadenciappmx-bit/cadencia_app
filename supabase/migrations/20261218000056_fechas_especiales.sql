-- El calendario de fechas especiales del cliente.
--
-- Una florería no vive de su propio cumpleaños: vive del cumpleaños de la mamá
-- de su cliente, del aniversario de bodas, del día de la novia. El cliente
-- guarda esas fechas en su tarjeta y el negocio ve cuáles se acercan.
--
-- Lo que esto NO hace, a propósito: no manda nada solo. Hoy en cadencia todo
-- lo que le llega al cliente lo dispara el dueño con un toque, y esto se queda
-- igual. Aquí solo se guardan las fechas y se filtran las próximas; el aviso
-- sale uno por uno desde el panel, con la maquinaria de `aviso-personal` que
-- ya existe. El envío automático queda para después.
--
-- Del tercero se guarda lo mínimo: una etiqueta ("Mamá") y el día. Nunca su
-- teléfono ni su nombre completo. Es gente que no dio su permiso, así que
-- mientras menos se guarde, mejor; y así esto no se vuelve una libreta de
-- contactos en la sombra.
--
-- `unirse` no se toca. Ya devuelve el token de la sesión, y con ese token el
-- registro guarda las fechas en un segundo paso, opcional.

-- ---------------------------------------------------------------- el día real
-- El 29 de febrero existe, pero no todos los años. Para calcular "la próxima
-- vez que cae" hay que recorrerlo al 28 en los años que no son bisiestos.
create or replace function public.cadencia_dia_valido(p_anio int, p_mes int, p_dia int)
returns date
language sql immutable set search_path = '' as $$
  select make_date(p_anio, p_mes, least(p_dia,
    case p_mes
      when 2 then case when (p_anio % 4 = 0 and p_anio % 100 <> 0) or p_anio % 400 = 0 then 29 else 28 end
      when 4 then 30 when 6 then 30 when 9 then 30 when 11 then 30
      else 31
    end));
$$;

-- ------------------------------------------------------------------ la tabla
create table if not exists public.fechas_cliente (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  -- De quién es la fecha, en palabras del cliente: "Mamá", "Mi esposa".
  etiqueta    text not null check (length(trim(etiqueta)) between 2 and 40),
  mes         smallint not null check (mes between 1 and 12),
  dia         smallint not null check (dia between 1 and 31),
  -- Opcional. En un cumpleaños sobra; en un aniversario deja decir
  -- "cumplen 15 años".
  anio        smallint check (anio is null or anio between 1900 and 2200),
  notas       text check (notas is null or length(notas) <= 300),
  creado_en   timestamptz not null default now(),
  -- Febrero llega a 29; abril, junio, septiembre y noviembre a 30.
  constraint fechas_cliente_dia_del_mes check (
    dia <= case mes when 2 then 29 when 4 then 30 when 6 then 30 when 9 then 30 when 11 then 30 else 31 end
  ),
  -- La misma etiqueta el mismo día es la misma fecha capturada dos veces.
  constraint fechas_cliente_sin_repetir unique (cliente_id, etiqueta, mes, dia)
);

create index if not exists fechas_cliente_negocio on public.fechas_cliente (negocio_id, mes, dia);
create index if not exists fechas_cliente_cliente on public.fechas_cliente (cliente_id);

-- El negocio manda sobre las fechas de sus clientes; el cliente entra por las
-- funciones de abajo, con su token, no por la tabla.
alter table public.fechas_cliente enable row level security;
grant select, insert, update, delete on public.fechas_cliente to authenticated;

drop policy if exists fechas_cliente_negocio_lee on public.fechas_cliente;
create policy fechas_cliente_negocio_lee on public.fechas_cliente
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

drop policy if exists fechas_cliente_negocio_escribe on public.fechas_cliente;
create policy fechas_cliente_negocio_escribe on public.fechas_cliente
  for all to authenticated
  using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']))
  with check (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

-- ------------------------------------------------- las que vienen en camino
-- El filtro vive aquí, en la base, no en el panel: así el panel pide "las de
-- los próximos 15 días" y no se trae la lista entera para ordenarla.
create or replace function public.fechas_proximas(p_negocio uuid, p_dias int default 15)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare n public.negocios; v_hoy date; v_dias int;
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno','gerente']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  select * into n from public.negocios where id = p_negocio;
  if not found then return '[]'::jsonb; end if;
  v_hoy := (now() at time zone n.zona_horaria)::date;
  v_dias := greatest(1, least(coalesce(p_dias, 15), 366));

  return coalesce((
    select jsonb_agg(s.x order by s.en_dias, s.etiqueta)
    from (
      select jsonb_build_object(
               'id', f.id, 'cliente_id', c.id, 'cliente', c.nombre, 'codigo', c.codigo,
               'telefono_final', right(c.telefono, 4),
               'etiqueta', f.etiqueta, 'mes', f.mes, 'dia', f.dia, 'anio', f.anio, 'notas', f.notas,
               'en_dias', d.en_dias, 'cae_en', d.prox,
               -- Cuántos cumple, si se guardó el año. Para "cumplen 15 años".
               'cumple_anios', case when f.anio is not null then extract(year from d.prox)::int - f.anio end
             ) as x,
             d.en_dias, f.etiqueta
        from public.fechas_cliente f
        join public.clientes c on c.id = f.cliente_id
        cross join lateral (
          select prox, prox - v_hoy as en_dias
            from (select case
                           when public.cadencia_dia_valido(extract(year from v_hoy)::int, f.mes, f.dia) >= v_hoy
                             then public.cadencia_dia_valido(extract(year from v_hoy)::int, f.mes, f.dia)
                           else public.cadencia_dia_valido(extract(year from v_hoy)::int + 1, f.mes, f.dia)
                         end as prox) t
        ) d
       where f.negocio_id = p_negocio and d.en_dias <= v_dias
    ) s
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.fechas_proximas(uuid, int) from public, anon;
grant execute on function public.fechas_proximas(uuid, int) to authenticated;

-- ------------------------------------------------- lo que hace el cliente
-- Igual que `opinar` o `mi_tarjeta`: el cliente llega con el token que guarda
-- su navegador o su pase, y solo puede tocar lo suyo.
--
-- Todas revisan que el negocio tenga el bloque prendido: si lo apagó, su
-- página deja de aceptar fechas, no nada más de enseñarlas.

create or replace function public.cadencia_cliente_del_token(p_token text)
returns public.clientes
language plpgsql stable security definer set search_path = public, extensions as $$
declare s public.sesiones_cliente; c public.clientes;
begin
  select * into s from public.sesiones_cliente where token_hash = public.cadencia_sha(coalesce(p_token, ''));
  if not found then return null; end if;
  select * into c from public.clientes where id = s.cliente_id;
  return c;
end;
$$;

create or replace function public.cadencia_fechas_prendidas(p_negocio uuid)
returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select coalesce((config->'blocks'->>'fechas')::boolean, false) from public.negocios where id = p_negocio;
$$;

create or replace function public.mis_fechas(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare c public.clientes; n public.negocios; v_hoy date;
begin
  c := public.cadencia_cliente_del_token(p_token);
  if c.id is null then return null; end if;
  select * into n from public.negocios where id = c.negocio_id;
  v_hoy := (now() at time zone n.zona_horaria)::date;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', f.id, 'etiqueta', f.etiqueta, 'mes', f.mes, 'dia', f.dia, 'anio', f.anio, 'notas', f.notas,
             'en_dias', d.prox - v_hoy
           ) order by d.prox - v_hoy)
      from public.fechas_cliente f
      cross join lateral (
        select case
                 when public.cadencia_dia_valido(extract(year from v_hoy)::int, f.mes, f.dia) >= v_hoy
                   then public.cadencia_dia_valido(extract(year from v_hoy)::int, f.mes, f.dia)
                 else public.cadencia_dia_valido(extract(year from v_hoy)::int + 1, f.mes, f.dia)
               end as prox
      ) d
     where f.cliente_id = c.id
  ), '[]'::jsonb);
end;
$$;

-- Guardar una fecha. Sin `p_id` es nueva; con `p_id` se corrige la suya.
create or replace function public.guardar_mi_fecha(
  p_token text, p_etiqueta text, p_mes int, p_dia int,
  p_anio int default null, p_notas text default null, p_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.clientes; v_etiqueta text; v_notas text; v_cuantas int; v_id uuid;
begin
  c := public.cadencia_cliente_del_token(p_token);
  if c.id is null then return jsonb_build_object('ok', false, 'motivo', 'Vuelve a entrar a tu tarjeta.'); end if;
  if not public.cadencia_fechas_prendidas(c.negocio_id) then
    return jsonb_build_object('ok', false, 'motivo', 'Este negocio no está guardando fechas.');
  end if;

  v_etiqueta := nullif(trim(coalesce(p_etiqueta, '')), '');
  if v_etiqueta is null or length(v_etiqueta) < 2 then
    return jsonb_build_object('ok', false, 'motivo', 'Escribe de quién es la fecha, por ejemplo "Mamá".');
  end if;
  if length(v_etiqueta) > 40 then v_etiqueta := left(v_etiqueta, 40); end if;
  v_notas := nullif(trim(coalesce(p_notas, '')), '');
  if v_notas is not null and length(v_notas) > 300 then v_notas := left(v_notas, 300); end if;

  if p_mes is null or p_mes < 1 or p_mes > 12 or p_dia is null or p_dia < 1
     or p_dia > (case p_mes when 2 then 29 when 4 then 30 when 6 then 30 when 9 then 30 when 11 then 30 else 31 end) then
    return jsonb_build_object('ok', false, 'motivo', 'Esa fecha no existe. Revisa el día y el mes.');
  end if;
  if p_anio is not null and (p_anio < 1900 or p_anio > extract(year from now())::int) then
    return jsonb_build_object('ok', false, 'motivo', 'Revisa el año.');
  end if;

  begin
    if p_id is null then
      -- Un tope sano: nadie necesita cincuenta fechas, y evita que alguien
      -- llene la tabla desde la página pública.
      select count(*) into v_cuantas from public.fechas_cliente where cliente_id = c.id;
      if v_cuantas >= 12 then
        return jsonb_build_object('ok', false, 'motivo', 'Ya tienes 12 fechas guardadas. Borra una para agregar otra.');
      end if;
      insert into public.fechas_cliente (negocio_id, cliente_id, etiqueta, mes, dia, anio, notas)
      values (c.negocio_id, c.id, v_etiqueta, p_mes, p_dia, p_anio, v_notas)
      returning id into v_id;
    else
      update public.fechas_cliente
         set etiqueta = v_etiqueta, mes = p_mes, dia = p_dia, anio = p_anio, notas = v_notas
       where id = p_id and cliente_id = c.id
      returning id into v_id;
      if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'Esa fecha ya no está en tu tarjeta.'); end if;
    end if;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'motivo', 'Ya tienes esa misma fecha guardada.');
  end;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- Borrar, no solo editar: si la persona ya no está en su vida, la fecha se va.
create or replace function public.borrar_mi_fecha(p_token text, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.clientes; v_id uuid;
begin
  c := public.cadencia_cliente_del_token(p_token);
  if c.id is null then return jsonb_build_object('ok', false, 'motivo', 'Vuelve a entrar a tu tarjeta.'); end if;
  delete from public.fechas_cliente where id = p_id and cliente_id = c.id returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'Esa fecha ya no está en tu tarjeta.'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.cadencia_cliente_del_token(text) from public, anon, authenticated;
revoke execute on function public.cadencia_fechas_prendidas(uuid) from public, anon, authenticated;
revoke execute on function public.mis_fechas(text) from public;
grant execute on function public.mis_fechas(text) to anon, authenticated;
revoke execute on function public.guardar_mi_fecha(text, text, int, int, int, text, uuid) from public;
grant execute on function public.guardar_mi_fecha(text, text, int, int, int, text, uuid) to anon, authenticated;
revoke execute on function public.borrar_mi_fecha(text, uuid) from public;
grant execute on function public.borrar_mi_fecha(text, uuid) to anon, authenticated;
