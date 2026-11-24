-- Un QR por sucursal.
--
-- El stand era uno solo, del negocio, y se imprimía igual para los dos
-- locales. Al inscribirse alguien no sabíamos en cuál estaba parado: su
-- sucursal quedaba en blanco hasta que le sellaran por primera vez. Y el que
-- se inscribe y no vuelve —justo el que querrías recuperar— se quedaba sin
-- sucursal para siempre.
--
-- Ahora cada sucursal tiene su clave corta, que viaja en el enlace del stand.
-- La clave se hace del nombre una sola vez y no cambia al renombrar: en los
-- carteles ya impresos sigue siendo la misma.

alter table public.sucursales add column if not exists clave text;

create or replace function public.cadencia_clave_sucursal(p_negocio uuid, p_nombre text)
returns text
language plpgsql stable security definer set search_path = public, extensions as $$
declare v_base text; v_clave text; v_i int := 2;
begin
  v_base := regexp_replace(lower(unaccent_simple(trim(coalesce(p_nombre, '')))), '[^a-z0-9]+', '-', 'g');
  v_base := trim(both '-' from v_base);
  if v_base = '' then v_base := 'local'; end if;
  v_clave := v_base;
  while exists (select 1 from public.sucursales where negocio_id = p_negocio and clave = v_clave) loop
    v_clave := v_base || '-' || v_i;
    v_i := v_i + 1;
  end loop;
  return v_clave;
end;
$$;

-- Sin extensión de acentos: se quitan a mano, que son los de siempre.
create or replace function public.unaccent_simple(p text)
returns text
language sql immutable as $$
  select translate(coalesce(p, ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN');
$$;

update public.sucursales s set clave = public.cadencia_clave_sucursal(s.negocio_id, s.nombre) where clave is null;
create unique index if not exists sucursales_clave on public.sucursales (negocio_id, clave);

-- Al guardar una sucursal, la clave se pone sola la primera vez y después se
-- queda quieta.
create or replace function public.guardar_sucursal(
  p_negocio uuid, p_id uuid, p_nombre text, p_direccion text default null,
  p_lat double precision default null, p_lng double precision default null)
returns public.sucursales
language plpgsql security definer set search_path = public, extensions as $$
declare s public.sucursales; v_nombre text := trim(coalesce(p_nombre, ''));
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if length(v_nombre) < 1 or length(v_nombre) > 40 then raise exception 'Ponle nombre a la sucursal.' using errcode = 'P0001'; end if;

  if p_id is null then
    insert into public.sucursales (negocio_id, nombre, direccion, lat, lng, clave)
    values (p_negocio, v_nombre, nullif(trim(coalesce(p_direccion, '')), ''), p_lat, p_lng,
            public.cadencia_clave_sucursal(p_negocio, v_nombre))
    returning * into s;
  else
    -- La clave no se toca: los carteles ya impresos la llevan.
    update public.sucursales
       set nombre = v_nombre, direccion = nullif(trim(coalesce(p_direccion, '')), ''), lat = p_lat, lng = p_lng
     where id = p_id and negocio_id = p_negocio
    returning * into s;
    if not found then raise exception 'Esa sucursal no es de este negocio.' using errcode = 'P0001'; end if;
  end if;
  return s;
end;
$$;

-- Y al inscribirse, de qué stand vino.
create or replace function public.unirse(p_slug text, p_nombre text, p_telefono text, p_cumple text, p_acepta boolean,
                                         p_sucursal text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; v_tel text; v_codigo text; v_suc uuid;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  v_tel := public.cadencia_tel(p_telefono, public.cadencia_lada(n));
  -- Freno contra registros masivos (ver public.cadencia_limite).
  if not public.cadencia_limite('unirse:' || n.id::text || ':' || public.cadencia_ip(), 60, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'Hubo demasiados registros desde esta conexión. Pídele ayuda a quien te atiende.');
  end if;
  if not public.cadencia_limite('unirse-negocio:' || n.id::text, 300, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'El sistema está recibiendo demasiados registros. Intenta en un rato.');
  end if;
  if not coalesce(p_acepta, false) then return jsonb_build_object('ok', false, 'motivo', 'Necesitamos tu permiso para guardar tu tarjeta.'); end if;
  if exists (select 1 from public.clientes where negocio_id = n.id and telefono = v_tel) then
    return jsonb_build_object('ok', false, 'existe', true);
  end if;

  -- El stand del que vino, si el enlace lo traía y es de este negocio. Una
  -- clave inventada no inventa sucursal: se queda sin ella, como antes.
  if nullif(trim(coalesce(p_sucursal, '')), '') is not null then
    select id into v_suc from public.sucursales
     where negocio_id = n.id and clave = lower(trim(p_sucursal)) and activa;
  end if;

  loop
    v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from public.clientes where negocio_id = n.id and codigo = v_codigo);
  end loop;
  insert into public.clientes (negocio_id, codigo, nombre, telefono, cumple, acepta_privacidad, sucursal_id)
  values (n.id, v_codigo, trim(p_nombre), v_tel, p_cumple, true, v_suc)
  returning * into c;
  insert into public.toques (negocio_id, boton) values (n.id, 'unirme');
  return jsonb_build_object('ok', true, 'token', public.cadencia_nueva_sesion(c.id));
end;
$$;
revoke execute on function public.unirse(text, text, text, text, boolean, text) from public;
grant execute on function public.unirse(text, text, text, text, boolean, text) to anon, authenticated;

-- La clave viaja también en la página pública, que es de donde la lee el
-- registro para saber de qué stand vino.
create or replace function public.pagina_publica(p_slug text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', n.id, 'slug', n.slug, 'nombre', n.nombre, 'giro', n.giro,
                            'config', n.config, 'lealtad', n.lealtad, 'paquetes', n.paquetes,
                            'sucursales', coalesce((select jsonb_agg(jsonb_build_object(
                                 'id', s.id, 'clave', s.clave, 'nombre', s.nombre,
                                 'lat', s.lat, 'lng', s.lng) order by s.creada_en)
                               from public.sucursales s where s.negocio_id = n.id and s.activa), '[]'::jsonb))
    from public.negocios n where n.slug = lower(p_slug) and n.activo;
$$;
-- La versión vieja de unirse, sin sucursal, se retira: con dos iguales
-- podríamos estar llamando a la que no guarda de qué stand vino.
drop function if exists public.unirse(text, text, text, text, boolean);
