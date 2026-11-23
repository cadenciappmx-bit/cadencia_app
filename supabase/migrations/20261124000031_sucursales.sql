-- Sucursales: varios locales con una sola tarjeta.
--
-- Hasta hoy "la sucursal" se simulaba con el nombre del empleado ("Caro
-- (Centro)"). Funciona para saber quién selló, pero no para nada más: no hay
-- números por local, la tarjeta solo avisa al pasar cerca de uno, y nadie
-- puede ver "lo mío" sin ver lo de todos.
--
-- Lo que es de una sucursal y lo que no, que es el nudo del asunto:
--   · La VISITA sí. Ocurrió en un lugar, lo sellaron unas manos. Sin dudas.
--   · El CLIENTE no. Su tarjeta es del negocio: junta en Centro y canjea en
--     Norte, y eso es justo lo que la hace valiosa. "Los clientes de mi
--     sucursal" no existe solo: hay que definirlo, y por eso es una regla
--     que el dueño elige, no algo que decidamos nosotros.

create table if not exists public.sucursales (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nombre     text not null check (length(trim(nombre)) between 1 and 40),
  direccion  text,
  lat        double precision,
  lng        double precision,
  activa     boolean not null default true,
  creada_en  timestamptz not null default now()
);
create unique index if not exists sucursales_nombre on public.sucursales (negocio_id, lower(trim(nombre)));
create index if not exists sucursales_negocio on public.sucursales (negocio_id) where activa;

alter table public.sucursales enable row level security;
grant select on public.sucursales to authenticated, anon;
drop policy if exists sucursales_leer on public.sucursales;
create policy sucursales_leer on public.sucursales
  for select to authenticated using (public.cadencia_es_miembro(negocio_id));

-- Quién trabaja dónde. Sin sucursal = en todas (el dueño, o un negocio de un
-- solo local, que es como nacen todos).
alter table public.personal  add column if not exists sucursal_id uuid references public.sucursales(id) on delete set null;
-- Dónde ocurrió cada cosa. Se llena sola, de la sucursal de quien atendió.
alter table public.visitas   add column if not exists sucursal_id uuid references public.sucursales(id) on delete set null;
alter table public.canjes    add column if not exists sucursal_id uuid references public.sucursales(id) on delete set null;
-- Dónde lo atendieron la primera vez. Es lo más parecido a "de quién es",
-- para los negocios que quieran repartirse a los clientes.
alter table public.clientes  add column if not exists sucursal_id uuid references public.sucursales(id) on delete set null;

create index if not exists visitas_sucursal on public.visitas (sucursal_id, en desc);
create index if not exists canjes_sucursal on public.canjes (sucursal_id, en desc);
create index if not exists clientes_sucursal on public.clientes (sucursal_id);

-- La sucursal de un empleado, para fechar lo que haga.
create or replace function public.cadencia_sucursal_de(p_personal uuid)
returns uuid
language sql stable security definer set search_path = public as $$
  select sucursal_id from public.personal where id = p_personal;
$$;

-- Guardar o cambiar una sucursal. Solo el dueño del negocio.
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
    insert into public.sucursales (negocio_id, nombre, direccion, lat, lng)
    values (p_negocio, v_nombre, nullif(trim(coalesce(p_direccion, '')), ''), p_lat, p_lng)
    returning * into s;
  else
    update public.sucursales
       set nombre = v_nombre, direccion = nullif(trim(coalesce(p_direccion, '')), ''), lat = p_lat, lng = p_lng
     where id = p_id and negocio_id = p_negocio
    returning * into s;
    if not found then raise exception 'Esa sucursal no es de este negocio.' using errcode = 'P0001'; end if;
  end if;
  return s;
end;
$$;
revoke execute on function public.guardar_sucursal(uuid, uuid, text, text, double precision, double precision) from public, anon;
grant execute on function public.guardar_sucursal(uuid, uuid, text, text, double precision, double precision) to authenticated;

-- Cerrar una sucursal. No se borra: sus visitas y sus canjes son historia del
-- negocio y tienen que seguir contando.
create or replace function public.cerrar_sucursal(p_negocio uuid, p_id uuid)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  update public.sucursales set activa = false where id = p_id and negocio_id = p_negocio;
  return found;
end;
$$;
revoke execute on function public.cerrar_sucursal(uuid, uuid) from public, anon;
grant execute on function public.cerrar_sucursal(uuid, uuid) to authenticated;

-- A qué sucursal pertenece un empleado.
create or replace function public.asignar_personal(p_negocio uuid, p_personal uuid, p_sucursal uuid)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if p_sucursal is not null and not exists (select 1 from public.sucursales where id = p_sucursal and negocio_id = p_negocio) then
    raise exception 'Esa sucursal no es de este negocio.' using errcode = 'P0001';
  end if;
  update public.personal set sucursal_id = p_sucursal where id = p_personal and negocio_id = p_negocio;
  return found;
end;
$$;
revoke execute on function public.asignar_personal(uuid, uuid, uuid) from public, anon;
grant execute on function public.asignar_personal(uuid, uuid, uuid) to authenticated;
