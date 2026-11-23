-- Que el negocio pueda decir en qué hora vive.
--
-- La columna existía y se usa en serio: "¿ya sumó su visita de hoy?" compara
-- fechas en la zona del negocio, y de ahí salen también los números del
-- tablero. Pero no había forma de cambiarla desde ningún lado, así que todos
-- los negocios nacían con la misma: la de quien escribió el valor por omisión.
-- Un negocio de Cancún contaba sus días con el reloj de Sonora, dos horas
-- corridos, y nadie lo iba a notar hasta discutir con un cliente a medianoche.
--
-- Ahora el alta la manda (el navegador del dueño sabe dónde está) y se puede
-- corregir en Ajustes. Lo que viene sin zona se queda en la hora del centro,
-- que es donde vive la mayor parte del país.

alter table public.negocios alter column zona_horaria set default 'America/Mexico_City';

CREATE OR REPLACE FUNCTION public.crear_negocio(p_datos jsonb, p_nombre_dueno text DEFAULT 'Dueño'::text, p_codigo text DEFAULT NULL::text)
 RETURNS negocios
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  n public.negocios;
  v_slug text := lower(coalesce(p_datos->>'slug', ''));
  v_i int := 2;
  v_base text;
  v_cod public.codigos_alta;
  v_zona text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero.' using errcode = '42501'; end if;

  -- El código de alta. Sin él no se abre un negocio nuevo: hasta hoy cualquiera
  -- con una cuenta podía crear el suyo. La plataforma no lo necesita.
  if not public.cadencia_es_admin() then
    select * into v_cod from public.codigos_alta
     where codigo = trim(coalesce(p_codigo, '')) for update;
    if not found then
      raise exception 'Necesitas un código de cadencia para dar de alta tu negocio.' using errcode = '42501';
    elsif v_cod.usado_en is not null then
      raise exception 'Ese código ya se usó. Pide uno nuevo.' using errcode = '42501';
    elsif v_cod.vence_en <= now() then
      raise exception 'Ese código ya venció; duran 15 minutos. Pide uno nuevo.' using errcode = '42501';
    end if;
  end if;
  v_base := v_slug;
  while exists (select 1 from public.negocios where slug = v_slug) loop
    v_slug := v_base || '-' || v_i;
    v_i := v_i + 1;
  end loop;

  -- La hora que mande el alta, si es una que Postgres conoce. El navegador del
  -- dueño la sabe, y está dando de alta su negocio desde el local.
  v_zona := nullif(trim(coalesce(p_datos->>'zona_horaria', '')), '');
  if v_zona is not null and not exists (select 1 from pg_timezone_names where name = v_zona) then
    v_zona := null;
  end if;

  insert into public.negocios (slug, nombre, giro, config, lealtad, reglas, paquetes, zona_horaria)
  values (v_slug, p_datos->>'nombre', p_datos->>'giro', coalesce(p_datos->'config', '{}'::jsonb),
          p_datos->'lealtad', p_datos->'reglas', coalesce(p_datos->'paquetes', '[]'::jsonb),
          coalesce(v_zona, 'America/Mexico_City'))
  returning * into n;
  insert into public.miembros (negocio_id, user_id, rol, nombre) values (n.id, auth.uid(), 'dueno', coalesce(nullif(trim(p_nombre_dueno), ''), 'Dueño'));

  -- El código se gasta aquí, ya con el negocio creado.
  if v_cod.codigo is not null then
    update public.codigos_alta
       set usado_en = now(), usado_por = auth.uid(), negocio_id = n.id
     where codigo = v_cod.codigo;
  end if;

  return n;
end;
$function$;

-- Y que al guardar Ajustes no se pueda meter una zona que no existe: la fecha
-- de "hoy" reventaría en cada visita.
create or replace function public.cadencia_zona_valida()
returns trigger
language plpgsql set search_path = public as $$
begin
  if new.zona_horaria is null or not exists (select 1 from pg_timezone_names where name = new.zona_horaria) then
    new.zona_horaria := coalesce(old.zona_horaria, 'America/Mexico_City');
  end if;
  return new;
end;
$$;

drop trigger if exists negocios_zona_valida on public.negocios;
create trigger negocios_zona_valida before insert or update of zona_horaria on public.negocios
  for each row execute function public.cadencia_zona_valida();
