-- Cuentas para los encargados.
--
-- Hoy hay una sola cuenta por negocio: la del dueño. Si el encargado de una
-- sucursal necesita el panel, el dueño le presta su contraseña, y con ella el
-- encargado puede cambiar el premio, ver todas las sucursales y el cobro. Y
-- cuando se va del trabajo hay que cambiarla para todos.
--
-- El PIN del personal no resuelve esto: no es una cuenta, solo firma quién
-- selló. Son dos cosas distintas y conviene no confundirlas.
--
-- Aquí el encargado tiene su propia cuenta, con su propia contraseña, atada a
-- su sucursal. Lo importante no es esconderle pantallas —eso es maquillaje—
-- sino que la base no le enseñe ni le deje tocar lo que no es suyo.

alter table public.miembros add column if not exists sucursal_id uuid references public.sucursales(id) on delete set null;
alter table public.miembros drop constraint if exists miembros_rol_check;
alter table public.miembros add constraint miembros_rol_check check (rol in ('dueno', 'gerente'));

-- ¿Es el dueño? Lo que cambia el negocio pide esto, no "ser miembro".
create or replace function public.cadencia_es_dueno(p_negocio uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.miembros m where m.negocio_id = p_negocio and m.user_id = auth.uid() and m.rol = 'dueno');
$$;

-- La sucursal de quien está viendo. null = ve todo (el dueño, o un encargado
-- sin sucursal asignada).
create or replace function public.cadencia_mi_sucursal(p_negocio uuid)
returns uuid
language sql stable security definer set search_path = public as $$
  select m.sucursal_id from public.miembros m
   where m.negocio_id = p_negocio and m.user_id = auth.uid() limit 1;
$$;

-- La regla que eligió el dueño para "de quién es un cliente que va a las dos".
create or replace function public.cadencia_regla_cliente(p_negocio uuid)
returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select config->'sucursal'->>'cliente' from public.negocios where id = p_negocio), 'ambas');
$$;

-- ¿Este cliente ha pasado por esta sucursal? Va aparte y como security
-- definer para que la regla de clientes no se muerda la cola con la de
-- visitas al preguntarlo.
create or replace function public.cadencia_cliente_paso_por(p_cliente uuid, p_sucursal uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.visitas v where v.cliente_id = p_cliente and v.sucursal_id = p_sucursal);
$$;

-- --- Lo que ve cada quien -------------------------------------------------
-- Un encargado con sucursal ve a los suyos: a quien atendieron ahí primero y,
-- si el dueño eligió "de las dos", a quien haya pasado por ahí alguna vez.
drop policy if exists clientes_leer on public.clientes;
create policy clientes_leer on public.clientes
  for select to authenticated using (
    public.cadencia_es_miembro(negocio_id)
    and (
      public.cadencia_mi_sucursal(negocio_id) is null
      or sucursal_id = public.cadencia_mi_sucursal(negocio_id)
      or (public.cadencia_regla_cliente(negocio_id) = 'ambas'
          and public.cadencia_cliente_paso_por(id, public.cadencia_mi_sucursal(negocio_id)))
    )
  );

drop policy if exists visitas_leer on public.visitas;
create policy visitas_leer on public.visitas
  for select to authenticated using (
    public.cadencia_es_miembro(negocio_id)
    and (public.cadencia_mi_sucursal(negocio_id) is null or sucursal_id = public.cadencia_mi_sucursal(negocio_id))
  );

drop policy if exists canjes_leer on public.canjes;
create policy canjes_leer on public.canjes
  for select to authenticated using (
    public.cadencia_es_miembro(negocio_id)
    and (public.cadencia_mi_sucursal(negocio_id) is null or sucursal_id = public.cadencia_mi_sucursal(negocio_id))
  );

drop policy if exists personal_leer on public.personal;
create policy personal_leer on public.personal
  for select to authenticated using (
    public.cadencia_es_miembro(negocio_id)
    and (public.cadencia_mi_sucursal(negocio_id) is null or sucursal_id is null or sucursal_id = public.cadencia_mi_sucursal(negocio_id))
  );

-- Y lo que puede cambiar: el negocio es del dueño. Esto es lo que impide que
-- un encargado se suba el premio o se baje la meta desde su cuenta.
drop policy if exists negocios_editar on public.negocios;
create policy negocios_editar on public.negocios
  for update to authenticated using (public.cadencia_es_dueno(id)) with check (public.cadencia_es_dueno(id));

-- --- Invitar a alguien ----------------------------------------------------
-- Con un código, como el de alta: no podemos crearle la cuenta a nadie desde
-- aquí, pero sí dejarle una llave que solo sirve para entrar a este negocio,
-- una vez, y que caduca.
create table if not exists public.invitaciones (
  codigo      text primary key,
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  correo      text,
  rol         text not null check (rol in ('gerente')),
  sucursal_id uuid references public.sucursales(id) on delete set null,
  creada_en   timestamptz not null default now(),
  vence_en    timestamptz not null,
  usada_en    timestamptz,
  usada_por   uuid
);
create index if not exists invitaciones_negocio on public.invitaciones (negocio_id, creada_en desc);
alter table public.invitaciones enable row level security;
grant select on public.invitaciones to authenticated;
drop policy if exists invitaciones_dueno on public.invitaciones;
create policy invitaciones_dueno on public.invitaciones
  for select to authenticated using (public.cadencia_es_dueno(negocio_id));

create or replace function public.crear_invitacion(p_negocio uuid, p_correo text, p_sucursal uuid default null)
returns public.invitaciones
language plpgsql security definer set search_path = public, extensions as $$
declare v public.invitaciones; v_cod text;
begin
  if not public.cadencia_es_dueno(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if p_sucursal is not null and not exists (select 1 from public.sucursales where id = p_sucursal and negocio_id = p_negocio) then
    raise exception 'Esa sucursal no es de este negocio.' using errcode = 'P0001';
  end if;
  -- Sin letras que se confundan a mano: ni O ni 0, ni I ni 1.
  loop
    v_cod := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
                from generate_series(1, 6));
    exit when not exists (select 1 from public.invitaciones where codigo = v_cod);
  end loop;

  insert into public.invitaciones (codigo, negocio_id, correo, rol, sucursal_id, vence_en)
  values (v_cod, p_negocio, nullif(lower(trim(coalesce(p_correo, ''))), ''), 'gerente', p_sucursal, now() + interval '48 hours')
  returning * into v;
  return v;
end;
$$;
revoke execute on function public.crear_invitacion(uuid, text, uuid) from public, anon;
grant execute on function public.crear_invitacion(uuid, text, uuid) to authenticated;

create or replace function public.aceptar_invitacion(p_codigo text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v public.invitaciones; v_nombre text; v_negocio public.negocios;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero.' using errcode = '42501'; end if;
  select * into v from public.invitaciones where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Ese código no existe.'); end if;
  if v.usada_en is not null then return jsonb_build_object('ok', false, 'motivo', 'Ese código ya se usó.'); end if;
  if v.vence_en <= now() then return jsonb_build_object('ok', false, 'motivo', 'Ese código ya venció. Pídele otro al dueño.'); end if;
  if exists (select 1 from public.miembros where negocio_id = v.negocio_id and user_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'motivo', 'Ya tienes acceso a ese negocio.');
  end if;

  select coalesce(nullif(trim(raw_user_meta_data->>'name'), ''), email) into v_nombre from auth.users where id = auth.uid();
  insert into public.miembros (negocio_id, user_id, rol, nombre, sucursal_id)
  values (v.negocio_id, auth.uid(), v.rol, coalesce(v_nombre, 'Encargado'), v.sucursal_id);
  update public.invitaciones set usada_en = now(), usada_por = auth.uid() where codigo = v.codigo;

  select * into v_negocio from public.negocios where id = v.negocio_id;
  return jsonb_build_object('ok', true, 'negocio', v_negocio.nombre, 'slug', v_negocio.slug);
end;
$$;
revoke execute on function public.aceptar_invitacion(text) from public, anon;
grant execute on function public.aceptar_invitacion(text) to authenticated;

-- Quién tiene acceso, y quitárselo. Nunca al último dueño: un negocio sin
-- dueño no lo puede recuperar nadie.
create or replace function public.accesos_del_negocio(p_negocio uuid)
returns table (user_id uuid, correo text, nombre text, rol text, sucursal_id uuid, desde timestamptz)
language sql security definer set search_path = public as $$
  select m.user_id, u.email::text, m.nombre, m.rol, m.sucursal_id, m.creado_en
    from public.miembros m join auth.users u on u.id = m.user_id
   where m.negocio_id = p_negocio and public.cadencia_es_dueno(p_negocio)
   order by m.creado_en;
$$;
revoke execute on function public.accesos_del_negocio(uuid) from public, anon;
grant execute on function public.accesos_del_negocio(uuid) to authenticated;

create or replace function public.quitar_acceso(p_negocio uuid, p_user uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_rol text;
begin
  if not public.cadencia_es_dueno(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select rol into v_rol from public.miembros where negocio_id = p_negocio and user_id = p_user;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Esa persona no tiene acceso.'); end if;
  if v_rol = 'dueno' and (select count(*) from public.miembros where negocio_id = p_negocio and rol = 'dueno') <= 1 then
    return jsonb_build_object('ok', false, 'motivo', 'Es el único dueño. Un negocio sin dueño no lo recupera nadie.');
  end if;
  delete from public.miembros where negocio_id = p_negocio and user_id = p_user;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.quitar_acceso(uuid, uuid) from public, anon;
grant execute on function public.quitar_acceso(uuid, uuid) to authenticated;
