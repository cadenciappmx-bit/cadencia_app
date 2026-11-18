-- =====================================================================
-- cadencia · esquema inicial
-- Multi-negocio. Los datos de cada negocio solo los ven sus miembros
-- (dueño / gerente). El personal se identifica con PIN dentro de la sesión
-- del negocio. Los clientes nunca tocan las tablas: usan funciones públicas
-- que validan su sesión (token) y devuelven solo lo suyo.
-- Toda la aritmética de sellos/puntos/cashback y las reglas contra trampas
-- viven aquí, en el servidor; la app solo muestra.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------

create table public.negocios (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  nombre      text not null check (length(trim(nombre)) >= 2),
  giro        text not null,
  zona_horaria text not null default 'America/Hermosillo',
  -- Página, marca, servicios, wifi, mensajes, bloques, reseñas… (forma de Business en la app)
  config      jsonb not null default '{}'::jsonb,
  -- Programa de lealtad (LoyaltyConfig) y reglas contra trampas (AntiFraudRules)
  lealtad     jsonb not null,
  reglas      jsonb not null,
  paquetes    jsonb not null default '[]'::jsonb, -- PackageDef[]
  creado_en   timestamptz not null default now()
);

create table public.miembros (
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  rol        text not null check (rol in ('dueno', 'gerente')),
  nombre     text not null default 'Dueño',
  creado_en  timestamptz not null default now(),
  primary key (negocio_id, user_id)
);

create table public.personal (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  nombre      text not null check (length(trim(nombre)) >= 1),
  pin_hash    text not null,
  activo      boolean not null default true,
  intentos_fallidos int not null default 0,
  bloqueado_hasta   timestamptz,
  creado_en   timestamptz not null default now()
);

create table public.clientes (
  id              uuid primary key default gen_random_uuid(),
  negocio_id      uuid not null references public.negocios(id) on delete cascade,
  codigo          text not null,
  nombre          text not null check (length(trim(nombre)) >= 2),
  telefono        text not null check (telefono ~ '^[0-9]{10}$'),
  cumple          text not null check (cumple ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'), -- "MM-DD"
  acepta_privacidad boolean not null,
  saldo           int not null default 0 check (saldo >= 0),          -- sellos o puntos
  saldo_centavos  int not null default 0 check (saldo_centavos >= 0), -- cashback
  inscrito_en     timestamptz not null default now(),
  unique (negocio_id, telefono),
  unique (negocio_id, codigo)
);

create table public.paquetes_cliente (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  paquete_id  text not null,
  nombre      text not null,
  total       int not null check (total > 0),
  restantes   int not null check (restantes >= 0),
  comprado_en timestamptz not null default now(),
  vence_en    timestamptz not null
);

create table public.visitas (
  id            uuid primary key default gen_random_uuid(),
  negocio_id    uuid not null references public.negocios(id) on delete cascade,
  cliente_id    uuid not null references public.clientes(id) on delete cascade,
  en            timestamptz not null default now(),
  gasto         numeric(10,2) check (gasto is null or gasto > 0),
  ganado        int not null default 0, -- sellos, puntos o centavos
  personal_id   uuid references public.personal(id) on delete set null,
  personal_nombre text not null,
  paquete_cliente_id uuid references public.paquetes_cliente(id) on delete set null,
  ticket        text,
  deshecha_en   timestamptz,
  deshecha_por  text
);

create table public.canjes (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  en          timestamptz not null default now(),
  descripcion text not null,
  puntos      int,
  centavos    int,
  personal_nombre text,
  tipo        text not null default 'canje' check (tipo in ('canje', 'vencimiento'))
);

create table public.opiniones (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  cliente_id   uuid references public.clientes(id) on delete set null,
  en           timestamptz not null default now(),
  calificacion int not null check (calificacion between 1 and 5),
  comentario   text check (comentario is null or length(comentario) <= 1000),
  enviada_google boolean not null default false,
  atendida_en  timestamptz
);

create table public.contactos (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  en          timestamptz not null default now(),
  canal       text not null check (canal in ('whatsapp', 'tarjeta')),
  motivo      text not null,
  por         text not null
);

create table public.toques (
  id          bigint generated always as identity primary key,
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  en          timestamptz not null default now(),
  boton       text not null check (boton in ('menu','servicios','wifi','unirme','opinar','ubicacion','redes','agendar'))
);

-- Sesión del cliente en su teléfono (se guarda solo el hash del token).
create table public.sesiones_cliente (
  token_hash  text primary key,
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  creada_en   timestamptz not null default now(),
  ultima_en   timestamptz not null default now()
);

-- Códigos de verificación por celular (hash del código, con límites).
create table public.codigos_verificacion (
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  telefono     text not null,
  codigo_hash  text not null,
  enviado_en   timestamptz not null default now(),
  vence_en     timestamptz not null,
  intentos     int not null default 0,
  bloqueado_hasta timestamptz,
  primary key (negocio_id, telefono)
);

create index on public.clientes (negocio_id);
create index on public.visitas (negocio_id, en desc);
create index on public.visitas (cliente_id, en desc);
create index on public.visitas (negocio_id, ticket) where ticket is not null and deshecha_en is null;
create index on public.canjes (negocio_id, en desc);
create index on public.paquetes_cliente (cliente_id);
create index on public.opiniones (negocio_id, en desc);
create index on public.contactos (cliente_id, en desc);
create index on public.toques (negocio_id, en desc);
create index on public.personal (negocio_id);

-- ---------------------------------------------------------------------
-- Ayudantes
-- ---------------------------------------------------------------------

create or replace function public.cadencia_es_miembro(p_negocio uuid, p_roles text[] default array['dueno','gerente'])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.miembros m
    where m.negocio_id = p_negocio and m.user_id = auth.uid() and m.rol = any (p_roles)
  );
$$;

create or replace function public.cadencia_sha(p text)
returns text language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(p, 'sha256'), 'hex');
$$;

-- Lo que gana una visita según la mecánica (sin reglas).
create or replace function public.cadencia_ganancia(l jsonb, p_gasto numeric)
returns int language sql immutable as $$
  select case l->>'mecanica'
    when 'puntos' then
      case when p_gasto is null or coalesce((l->>'pesosPorBloque')::numeric, 0) <= 0 then 0
           else (floor(p_gasto / (l->>'pesosPorBloque')::numeric) * coalesce((l->>'puntosPorBloque')::int, 1))::int end
    when 'cashback' then
      case when p_gasto is null then 0 else round(p_gasto * coalesce((l->>'cashbackPct')::numeric, 0))::int end
    else 1
  end;
$$;

create or replace function public.cadencia_requiere_monto(l jsonb, r jsonb)
returns boolean language sql immutable as $$
  select l->>'mecanica' in ('puntos', 'cashback') or coalesce((r->>'montoMinimo')::numeric, 0) > 0;
$$;

-- Valida al empleado que atiende. Devuelve su nombre o lanza error.
-- Sin empleado: solo se permite si el negocio desactivó el PIN obligatorio.
create or replace function public.cadencia_quien_atiende(p_negocio uuid, p_personal uuid, p_pin text)
returns table (personal_id uuid, nombre text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  p public.personal;
  v_reglas jsonb;
begin
  if p_personal is null then
    select n.reglas into v_reglas from public.negocios n where n.id = p_negocio;
    if coalesce((v_reglas->>'pinObligatorio')::boolean, true) then
      raise exception 'Elige quién atiende y escribe su PIN.' using errcode = 'P0001';
    end if;
    return query select null::uuid, (select m.nombre from public.miembros m where m.negocio_id = p_negocio and m.user_id = auth.uid());
    return;
  end if;

  select * into p from public.personal where id = p_personal and negocio_id = p_negocio for update;
  if not found or not p.activo then
    raise exception 'Ese empleado no está activo.' using errcode = 'P0001';
  end if;
  if p.bloqueado_hasta is not null and p.bloqueado_hasta > now() then
    raise exception 'PIN bloqueado por intentos fallidos. Intenta en unos minutos.' using errcode = 'P0001';
  end if;
  if p_pin is null or p.pin_hash <> extensions.crypt(p_pin, p.pin_hash) then
    update public.personal
       set intentos_fallidos = intentos_fallidos + 1,
           bloqueado_hasta = case when intentos_fallidos + 1 >= 5 then now() + interval '10 minutes' else null end
     where id = p.id;
    raise exception 'PIN incorrecto.' using errcode = 'P0001';
  end if;
  update public.personal set intentos_fallidos = 0, bloqueado_hasta = null where id = p.id;
  return query select p.id, p.nombre;
end;
$$;

-- ---------------------------------------------------------------------
-- Seguridad por filas (RLS)
-- ---------------------------------------------------------------------

alter table public.negocios            enable row level security;
alter table public.miembros            enable row level security;
alter table public.personal            enable row level security;
alter table public.clientes            enable row level security;
alter table public.paquetes_cliente    enable row level security;
alter table public.visitas             enable row level security;
alter table public.canjes              enable row level security;
alter table public.opiniones           enable row level security;
alter table public.contactos           enable row level security;
alter table public.toques              enable row level security;
alter table public.sesiones_cliente    enable row level security;
alter table public.codigos_verificacion enable row level security;

-- Miembros: leen y administran su negocio.
create policy negocios_leer on public.negocios for select to authenticated using (public.cadencia_es_miembro(id));
create policy negocios_editar on public.negocios for update to authenticated
  using (public.cadencia_es_miembro(id)) with check (public.cadencia_es_miembro(id));

create policy miembros_leer on public.miembros for select to authenticated using (public.cadencia_es_miembro(negocio_id));

create policy personal_leer on public.personal for select to authenticated using (public.cadencia_es_miembro(negocio_id));

create policy clientes_leer on public.clientes for select to authenticated using (public.cadencia_es_miembro(negocio_id));
create policy paquetes_leer on public.paquetes_cliente for select to authenticated using (public.cadencia_es_miembro(negocio_id));
create policy visitas_leer on public.visitas for select to authenticated using (public.cadencia_es_miembro(negocio_id));
create policy canjes_leer on public.canjes for select to authenticated using (public.cadencia_es_miembro(negocio_id));
create policy opiniones_leer on public.opiniones for select to authenticated using (public.cadencia_es_miembro(negocio_id));
create policy opiniones_atender on public.opiniones for update to authenticated
  using (public.cadencia_es_miembro(negocio_id)) with check (public.cadencia_es_miembro(negocio_id));
create policy contactos_leer on public.contactos for select to authenticated using (public.cadencia_es_miembro(negocio_id));
create policy contactos_crear on public.contactos for insert to authenticated with check (public.cadencia_es_miembro(negocio_id));
create policy contactos_borrar on public.contactos for delete to authenticated using (public.cadencia_es_miembro(negocio_id));
create policy toques_leer on public.toques for select to authenticated using (public.cadencia_es_miembro(negocio_id));
-- sesiones_cliente y codigos_verificacion: sin políticas → nadie las lee directo.

-- El hash del PIN nunca sale de la base.
revoke select on public.personal from anon, authenticated;
grant select (id, negocio_id, nombre, activo, creado_en) on public.personal to authenticated;

-- Las escrituras de saldos, visitas y canjes solo pasan por funciones.
revoke insert, update, delete on public.clientes, public.visitas, public.canjes, public.paquetes_cliente, public.personal, public.miembros
  from anon, authenticated;
revoke insert, delete on public.negocios from anon, authenticated;
revoke all on public.sesiones_cliente, public.codigos_verificacion from anon, authenticated;

-- ---------------------------------------------------------------------
-- Funciones del dueño
-- ---------------------------------------------------------------------

-- Alta de un negocio: quien lo crea queda como dueño.
create or replace function public.crear_negocio(p_datos jsonb, p_nombre_dueno text default 'Dueño')
returns public.negocios
language plpgsql security definer set search_path = public as $$
declare
  n public.negocios;
  v_slug text := lower(coalesce(p_datos->>'slug', ''));
  v_i int := 2;
  v_base text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero.' using errcode = '42501'; end if;
  v_base := v_slug;
  while exists (select 1 from public.negocios where slug = v_slug) loop
    v_slug := v_base || '-' || v_i;
    v_i := v_i + 1;
  end loop;
  insert into public.negocios (slug, nombre, giro, config, lealtad, reglas, paquetes)
  values (v_slug, p_datos->>'nombre', p_datos->>'giro', coalesce(p_datos->'config', '{}'::jsonb),
          p_datos->'lealtad', p_datos->'reglas', coalesce(p_datos->'paquetes', '[]'::jsonb))
  returning * into n;
  insert into public.miembros (negocio_id, user_id, rol, nombre) values (n.id, auth.uid(), 'dueno', coalesce(nullif(trim(p_nombre_dueno), ''), 'Dueño'));
  return n;
end;
$$;

-- Alta o cambio de PIN de un empleado.
create or replace function public.guardar_personal(p_negocio uuid, p_nombre text, p_pin text, p_id uuid default null)
returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'El PIN debe tener 4 números.' using errcode = 'P0001'; end if;
  if p_id is null then
    insert into public.personal (negocio_id, nombre, pin_hash)
    values (p_negocio, trim(p_nombre), extensions.crypt(p_pin, extensions.gen_salt('bf')))
    returning id into v_id;
  else
    update public.personal
       set nombre = trim(p_nombre), pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')),
           intentos_fallidos = 0, bloqueado_hasta = null, activo = true
     where id = p_id and negocio_id = p_negocio
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.desactivar_personal(p_negocio uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  update public.personal set activo = false where id = p_id and negocio_id = p_negocio;
end;
$$;

-- ---------------------------------------------------------------------
-- Funciones del personal (escáner)
-- ---------------------------------------------------------------------

-- Registra una visita aplicando TODAS las reglas del negocio.
-- Devuelve {ok, motivo?, ganado, tope, saldo, saldo_centavos, visita_id}.
create or replace function public.registrar_visita(
  p_cliente uuid, p_gasto numeric default null, p_ticket text default null,
  p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  c public.clientes;
  n public.negocios;
  l jsonb; r jsonb;
  v_quien record;
  v_hoy int;
  v_ganado int;
  v_tope int;
  v_cap boolean := false;
  v_ticket text := nullif(trim(coalesce(p_ticket, '')), '');
  v_id uuid;
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then raise exception 'Cliente no encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = c.negocio_id;
  if not public.cadencia_es_miembro(n.id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  l := n.lealtad; r := n.reglas;

  select count(*) into v_hoy from public.visitas v
   where v.cliente_id = c.id and v.paquete_cliente_id is null and v.deshecha_en is null
     and (v.en at time zone n.zona_horaria)::date = (now() at time zone n.zona_horaria)::date;
  if v_hoy >= coalesce((r->>'maxVisitasDia')::int, 1) then
    return jsonb_build_object('ok', false, 'motivo', 'Ya sumó su visita de hoy.');
  end if;
  if r->>'ticket' = 'obligatorio' and v_ticket is null then
    return jsonb_build_object('ok', false, 'motivo', 'Escribe el número de ticket.');
  end if;
  if v_ticket is not null and coalesce((r->>'ticketUnico')::boolean, true) and exists (
       select 1 from public.visitas v where v.negocio_id = n.id and v.deshecha_en is null and lower(v.ticket) = lower(v_ticket)) then
    return jsonb_build_object('ok', false, 'motivo', format('El ticket %s ya se usó.', v_ticket));
  end if;
  if public.cadencia_requiere_monto(l, r) and p_gasto is null then
    return jsonb_build_object('ok', false, 'motivo', 'Escribe cuánto gastó.');
  end if;
  if p_gasto is not null and coalesce((r->>'montoMinimo')::numeric, 0) > 0 and p_gasto < (r->>'montoMinimo')::numeric then
    return jsonb_build_object('ok', false, 'motivo', format('La compra mínima para sumar es de $%s.', r->>'montoMinimo'));
  end if;
  if p_gasto is not null and coalesce((r->>'montoMaximo')::numeric, 0) > 0 and p_gasto > (r->>'montoMaximo')::numeric then
    return jsonb_build_object('ok', false, 'motivo', format('El monto pasa del tope de $%s. Revísalo con el encargado.', r->>'montoMaximo'));
  end if;

  v_ganado := public.cadencia_ganancia(l, p_gasto);
  v_tope := coalesce((r->>'topeGananciaVisita')::int, 0);
  if l->>'mecanica' in ('puntos', 'cashback') and v_tope > 0 and v_ganado > v_tope then
    v_ganado := v_tope; v_cap := true;
  end if;
  if v_ganado <= 0 then
    return jsonb_build_object('ok', false, 'motivo', 'Este monto no alcanza para sumar.');
  end if;

  insert into public.visitas (negocio_id, cliente_id, gasto, ganado, personal_id, personal_nombre, ticket)
  values (n.id, c.id, p_gasto, v_ganado, v_quien.personal_id, v_quien.nombre, v_ticket)
  returning id into v_id;

  if l->>'mecanica' = 'cashback' then
    update public.clientes set saldo_centavos = saldo_centavos + v_ganado where id = c.id returning * into c;
  else
    update public.clientes set saldo = saldo + v_ganado where id = c.id returning * into c;
  end if;

  return jsonb_build_object('ok', true, 'visita_id', v_id, 'ganado', v_ganado, 'tope', v_cap,
                            'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos, 'atendio', v_quien.nombre);
end;
$$;

-- Deshace una visita dentro de la ventana configurada; queda en el historial.
create or replace function public.deshacer_visita(p_visita uuid, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v public.visitas;
  n public.negocios;
  v_quien record;
begin
  select * into v from public.visitas where id = p_visita for update;
  if not found or v.deshecha_en is not null then return jsonb_build_object('ok', false, 'motivo', 'Ese movimiento ya no existe.'); end if;
  select * into n from public.negocios where id = v.negocio_id;
  if not public.cadencia_es_miembro(n.id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if now() - v.en > make_interval(mins => coalesce((n.reglas->>'deshacerMinutos')::int, 15)) then
    return jsonb_build_object('ok', false, 'motivo', format('Solo se puede deshacer en los primeros %s minutos.', n.reglas->>'deshacerMinutos'));
  end if;

  update public.visitas set deshecha_en = now(), deshecha_por = v_quien.nombre where id = v.id;
  if v.paquete_cliente_id is not null then
    update public.paquetes_cliente set restantes = least(total, restantes + 1) where id = v.paquete_cliente_id;
  elsif n.lealtad->>'mecanica' = 'cashback' then
    update public.clientes set saldo_centavos = greatest(0, saldo_centavos - v.ganado) where id = v.cliente_id;
  else
    update public.clientes set saldo = greatest(0, saldo - v.ganado) where id = v.cliente_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Canje: premio fijo, descuento con puntos o uso de saldo de cashback.
-- p_cantidad = puntos (descuento) o centavos (cashback); null = todo lo disponible.
create or replace function public.canjear(p_cliente uuid, p_cantidad int default null, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  c public.clientes; n public.negocios; l jsonb; v_quien record;
  v_usar int; v_desc text; v_puntos int; v_centavos int;
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then raise exception 'Cliente no encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = c.negocio_id;
  if not public.cadencia_es_miembro(n.id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  l := n.lealtad;

  if l->>'mecanica' = 'cashback' then
    if c.saldo_centavos <= 0 or c.saldo_centavos < coalesce((l->>'minSaldoUsoCentavos')::int, 0) then
      return jsonb_build_object('ok', false, 'motivo', 'Todavía no le alcanza para usar su saldo.');
    end if;
    v_usar := least(c.saldo_centavos, greatest(coalesce((l->>'minSaldoUsoCentavos')::int, 0), coalesce(p_cantidad, c.saldo_centavos)));
    update public.clientes set saldo_centavos = saldo_centavos - v_usar where id = c.id returning * into c;
    v_desc := format('Saldo usado: $%s', to_char(v_usar / 100.0, 'FM999990.00'));
    v_centavos := v_usar;
  elsif l->>'mecanica' = 'puntos' and l->>'canje' = 'descuento' then
    if c.saldo <= 0 or c.saldo < coalesce((l->>'minPuntosCanje')::int, 0) then
      return jsonb_build_object('ok', false, 'motivo', 'Todavía no le alcanzan los puntos.');
    end if;
    v_usar := least(c.saldo, greatest(coalesce((l->>'minPuntosCanje')::int, 0), coalesce(p_cantidad, c.saldo)));
    update public.clientes set saldo = saldo - v_usar where id = c.id returning * into c;
    v_puntos := v_usar;
    v_centavos := v_usar * coalesce((l->>'valorPuntoCentavos')::int, 0);
    v_desc := format('Descuento de $%s', to_char(v_centavos / 100.0, 'FM999990.00'));
  else
    if c.saldo < (l->>'goal')::int then
      return jsonb_build_object('ok', false, 'motivo', 'Todavía no completa su tarjeta.');
    end if;
    update public.clientes set saldo = saldo - (l->>'goal')::int where id = c.id returning * into c;
    v_desc := l->>'reward';
    v_puntos := case when l->>'mecanica' = 'puntos' then (l->>'goal')::int end;
  end if;

  insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, centavos, personal_nombre)
  values (n.id, c.id, v_desc, v_puntos, v_centavos, v_quien.nombre);
  return jsonb_build_object('ok', true, 'descripcion', v_desc, 'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos);
end;
$$;

create or replace function public.vender_paquete(p_cliente uuid, p_paquete_id text, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.clientes; n public.negocios; d jsonb; v_quien record; v_id uuid;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found then raise exception 'Cliente no encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = c.negocio_id;
  if not public.cadencia_es_miembro(n.id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  select x into d from jsonb_array_elements(n.paquetes) x where x->>'id' = p_paquete_id;
  if d is null then return jsonb_build_object('ok', false, 'motivo', 'Ese paquete ya no existe.'); end if;
  insert into public.paquetes_cliente (negocio_id, cliente_id, paquete_id, nombre, total, restantes, vence_en)
  values (n.id, c.id, p_paquete_id, d->>'name', (d->>'sessions')::int, (d->>'sessions')::int,
          now() + make_interval(days => (d->>'validDays')::int))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'paquete_cliente_id', v_id, 'nombre', d->>'name', 'total', (d->>'sessions')::int);
end;
$$;

create or replace function public.descontar_sesion(p_paquete_cliente uuid, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pc public.paquetes_cliente; v_quien record;
begin
  select * into pc from public.paquetes_cliente where id = p_paquete_cliente for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Paquete no encontrado.'); end if;
  if not public.cadencia_es_miembro(pc.negocio_id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(pc.negocio_id, p_personal, p_pin);
  if pc.restantes <= 0 then return jsonb_build_object('ok', false, 'motivo', 'El paquete ya no tiene sesiones.'); end if;
  if pc.vence_en < now() then return jsonb_build_object('ok', false, 'motivo', 'El paquete ya venció.'); end if;
  update public.paquetes_cliente set restantes = restantes - 1 where id = pc.id returning * into pc;
  insert into public.visitas (negocio_id, cliente_id, ganado, personal_id, personal_nombre, paquete_cliente_id)
  values (pc.negocio_id, pc.cliente_id, 0, v_quien.personal_id, v_quien.nombre, pc.id);
  return jsonb_build_object('ok', true, 'restantes', pc.restantes);
end;
$$;

-- ---------------------------------------------------------------------
-- Vencimiento de saldos
-- ---------------------------------------------------------------------

-- Cuánto del saldo actual ya venció y cuándo vence lo siguiente.
-- Modo "por-ganancia": el saldo actual son las ganancias más recientes (los canjes usan lo más viejo).
create or replace function public.cadencia_vencimiento(p_cliente uuid, p_ahora timestamptz default now())
returns table (vencido int, proximo_monto int, proximo_en timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  c public.clientes; n public.negocios; v jsonb; v_saldo int; v_dias int; v_ultima timestamptz;
begin
  select * into c from public.clientes where id = p_cliente;
  select * into n from public.negocios where id = c.negocio_id;
  v := n.lealtad->'vence';
  v_saldo := case when n.lealtad->>'mecanica' = 'cashback' then c.saldo_centavos else c.saldo end;
  if v is null or not coalesce((v->>'activo')::boolean, false) or v_saldo <= 0 then
    return query select 0, null::int, null::timestamptz; return;
  end if;
  v_dias := (v->>'dias')::int;

  if v->>'modo' = 'inactividad' then
    select greatest(max(x.en), c.inscrito_en) into v_ultima from public.visitas x where x.cliente_id = c.id and x.deshecha_en is null;
    v_ultima := coalesce(v_ultima, c.inscrito_en);
    if v_ultima + make_interval(days => v_dias) <= p_ahora then
      return query select v_saldo, null::int, null::timestamptz;
    else
      return query select 0, v_saldo, v_ultima + make_interval(days => v_dias);
    end if;
    return;
  end if;

  return query
  with ganancias as (
    select x.en, x.ganado,
           sum(x.ganado) over (order by x.en desc, x.id rows between unbounded preceding and current row) as acumulado
      from public.visitas x
     where x.cliente_id = c.id and x.deshecha_en is null and x.paquete_cliente_id is null and x.ganado > 0
  ),
  lotes as (
    select en, least(ganado, v_saldo - (acumulado - ganado))::int as monto
      from ganancias where acumulado - ganado < v_saldo
    union all
    -- saldo sin visita que lo explique (p. ej. conversión): se fecha con la ganancia más reciente
    select coalesce((select max(en) from ganancias), c.inscrito_en),
           (v_saldo - coalesce((select sum(ganado) from ganancias), 0))::int
     where v_saldo > coalesce((select sum(ganado) from ganancias), 0)
  ),
  con_vence as (select monto, en + make_interval(days => v_dias) as vence from lotes where monto > 0)
  select coalesce((select sum(monto) from con_vence where vence <= p_ahora), 0)::int,
         (select sum(monto) from con_vence
           where vence > p_ahora
             and vence <= greatest((select min(vence) from con_vence where vence > p_ahora),
                                   p_ahora + make_interval(days => coalesce((v->>'avisoDias')::int, 14))))::int,
         (select min(vence) from con_vence where vence > p_ahora);
end;
$$;

-- Quita el saldo vencido de todos los clientes (o de un negocio) y lo registra.
create or replace function public.aplicar_vencimientos(p_negocio uuid default null)
returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_total int := 0; v_vencido int; v_cash boolean;
begin
  if p_negocio is not null and auth.uid() is not null and not public.cadencia_es_miembro(p_negocio) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  for r in
    select c.id, c.negocio_id, n.lealtad from public.clientes c join public.negocios n on n.id = c.negocio_id
     where (p_negocio is null or c.negocio_id = p_negocio)
       and coalesce((n.lealtad->'vence'->>'activo')::boolean, false)
       and (c.saldo > 0 or c.saldo_centavos > 0)
  loop
    select vencido into v_vencido from public.cadencia_vencimiento(r.id);
    if v_vencido > 0 then
      v_cash := r.lealtad->>'mecanica' = 'cashback';
      if v_cash then
        update public.clientes set saldo_centavos = greatest(0, saldo_centavos - v_vencido) where id = r.id;
      else
        update public.clientes set saldo = greatest(0, saldo - v_vencido) where id = r.id;
      end if;
      insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, centavos, tipo)
      values (r.negocio_id, r.id,
              case when v_cash then format('Vencieron $%s', to_char(v_vencido / 100.0, 'FM999990.00'))
                   else format('Vencieron %s', v_vencido) end,
              case when v_cash then null else v_vencido end,
              case when v_cash then v_vencido end,
              'vencimiento');
      v_total := v_total + 1;
    end if;
  end loop;
  return v_total;
end;
$$;

-- Cambiar de mecánica convirtiendo (o reiniciando) los saldos.
create or replace function public.cambiar_programa(p_negocio uuid, p_lealtad jsonb, p_modo text, p_ticket_ref numeric default 150)
returns void
language plpgsql security definer set search_path = public as $$
declare n public.negocios; v_de int; v_a int; v_misma boolean;
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into n from public.negocios where id = p_negocio for update;
  v_misma := replace(n.lealtad->>'mecanica', 'paquetes', 'sellos') = replace(p_lealtad->>'mecanica', 'paquetes', 'sellos');
  if not v_misma and p_modo = 'reiniciar' then
    update public.clientes set saldo = 0, saldo_centavos = 0 where negocio_id = p_negocio;
  elsif not v_misma and p_modo = 'convertir' then
    v_de := greatest(1, public.cadencia_ganancia(n.lealtad, p_ticket_ref));
    v_a := greatest(1, public.cadencia_ganancia(p_lealtad, p_ticket_ref));
    update public.clientes c set
      saldo = case when p_lealtad->>'mecanica' = 'cashback' then 0
                   when p_lealtad->>'mecanica' in ('sellos', 'paquetes')
                     then floor((case when n.lealtad->>'mecanica' = 'cashback' then c.saldo_centavos else c.saldo end)::numeric / v_de)::int
                   else round((case when n.lealtad->>'mecanica' = 'cashback' then c.saldo_centavos else c.saldo end)::numeric / v_de * v_a)::int end,
      saldo_centavos = case when p_lealtad->>'mecanica' = 'cashback'
                   then round((case when n.lealtad->>'mecanica' = 'cashback' then c.saldo_centavos else c.saldo end)::numeric / v_de * v_a)::int
                   else 0 end
    where c.negocio_id = p_negocio;
  end if;
  update public.negocios set lealtad = p_lealtad where id = p_negocio;
  perform public.aplicar_vencimientos(p_negocio);
end;
$$;

-- ---------------------------------------------------------------------
-- Funciones públicas (página del local y tarjeta del cliente)
-- ---------------------------------------------------------------------

create or replace function public.pagina_publica(p_slug text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', n.id, 'slug', n.slug, 'nombre', n.nombre, 'giro', n.giro,
                            'config', n.config, 'lealtad', n.lealtad, 'paquetes', n.paquetes)
    from public.negocios n where n.slug = lower(p_slug);
$$;

create or replace function public.registrar_toque(p_slug text, p_boton text)
returns void
language sql security definer set search_path = public as $$
  insert into public.toques (negocio_id, boton)
  select n.id, p_boton from public.negocios n where n.slug = lower(p_slug);
$$;

-- Crea una sesión para el cliente y devuelve el token (solo se guarda su hash).
create or replace function public.cadencia_nueva_sesion(p_cliente uuid)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.sesiones_cliente (token_hash, cliente_id) values (public.cadencia_sha(v_token), p_cliente);
  return v_token;
end;
$$;

-- Inscripción. Si el número ya existe, NO entra: debe verificar con código.
create or replace function public.unirse(p_slug text, p_nombre text, p_telefono text, p_cumple text, p_acepta boolean)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; v_tel text := right(regexp_replace(p_telefono, '\D', '', 'g'), 10); v_codigo text;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  if not coalesce(p_acepta, false) then return jsonb_build_object('ok', false, 'motivo', 'Necesitamos tu permiso para guardar tu tarjeta.'); end if;
  if exists (select 1 from public.clientes where negocio_id = n.id and telefono = v_tel) then
    return jsonb_build_object('ok', false, 'existe', true);
  end if;
  loop
    v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from public.clientes where negocio_id = n.id and codigo = v_codigo);
  end loop;
  insert into public.clientes (negocio_id, codigo, nombre, telefono, cumple, acepta_privacidad)
  values (n.id, v_codigo, trim(p_nombre), v_tel, p_cumple, true)
  returning * into c;
  insert into public.toques (negocio_id, boton) values (n.id, 'unirme');
  return jsonb_build_object('ok', true, 'token', public.cadencia_nueva_sesion(c.id));
end;
$$;

-- Pide un código para entrar desde otro teléfono.
-- En modo demo (config.modoDemo = true) devuelve el código para mostrarlo;
-- en producción lo envía un proveedor de SMS/WhatsApp (pendiente).
create or replace function public.pedir_codigo(p_slug text, p_telefono text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; k public.codigos_verificacion;
        v_tel text := right(regexp_replace(p_telefono, '\D', '', 'g'), 10); v_codigo text;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  select * into c from public.clientes where negocio_id = n.id and telefono = v_tel;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'notfound'); end if;
  select * into k from public.codigos_verificacion where negocio_id = n.id and telefono = v_tel;
  if found and k.bloqueado_hasta is not null and k.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos. Prueba de nuevo en unos minutos.');
  end if;
  if found and now() - k.enviado_en < interval '30 seconds' then
    return jsonb_build_object('ok', false, 'motivo', 'Espera unos segundos para pedir otro código.');
  end if;
  v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
  insert into public.codigos_verificacion (negocio_id, telefono, codigo_hash, enviado_en, vence_en, intentos, bloqueado_hasta)
  values (n.id, v_tel, public.cadencia_sha(n.id::text || ':' || v_codigo), now(), now() + interval '10 minutes', 0, null)
  on conflict (negocio_id, telefono) do update
    set codigo_hash = excluded.codigo_hash, enviado_en = excluded.enviado_en, vence_en = excluded.vence_en,
        intentos = 0, bloqueado_hasta = null;
  return jsonb_build_object('ok', true, 'nombre', split_part(c.nombre, ' ', 1),
                            'enmascarado', left(v_tel, 3) || ' ••• ' || right(v_tel, 4))
         || case when coalesce((n.config->>'modoDemo')::boolean, false) then jsonb_build_object('codigo_demo', v_codigo) else '{}'::jsonb end;
end;
$$;

create or replace function public.verificar_codigo(p_slug text, p_telefono text, p_codigo text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; k public.codigos_verificacion; v_tel text := right(regexp_replace(p_telefono, '\D', '', 'g'), 10);
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  select * into k from public.codigos_verificacion where negocio_id = n.id and telefono = v_tel for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Pide un código primero.'); end if;
  if k.bloqueado_hasta is not null and k.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos. Espera unos minutos.');
  end if;
  if now() > k.vence_en then return jsonb_build_object('ok', false, 'motivo', 'El código venció. Pide uno nuevo.'); end if;
  if public.cadencia_sha(n.id::text || ':' || regexp_replace(coalesce(p_codigo, ''), '\D', '', 'g')) <> k.codigo_hash then
    update public.codigos_verificacion
       set intentos = intentos + 1,
           bloqueado_hasta = case when intentos + 1 >= 5 then now() + interval '10 minutes' end
     where negocio_id = n.id and telefono = v_tel;
    return jsonb_build_object('ok', false, 'motivo',
      case when k.intentos + 1 >= 5 then 'Demasiados intentos. Espera 10 minutos y pide otro código.'
           else format('Código incorrecto. Te quedan %s intentos.', 5 - (k.intentos + 1)) end);
  end if;
  delete from public.codigos_verificacion where negocio_id = n.id and telefono = v_tel;
  select * into c from public.clientes where negocio_id = n.id and telefono = v_tel;
  return jsonb_build_object('ok', true, 'token', public.cadencia_nueva_sesion(c.id));
end;
$$;

-- La tarjeta del cliente, con su token. Solo devuelve lo suyo.
create or replace function public.mi_tarjeta(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.sesiones_cliente; c public.clientes; v record;
begin
  select * into s from public.sesiones_cliente where token_hash = public.cadencia_sha(coalesce(p_token, ''));
  if not found then return null; end if;
  update public.sesiones_cliente set ultima_en = now() where token_hash = s.token_hash;
  select * into c from public.clientes where id = s.cliente_id;
  select * into v from public.cadencia_vencimiento(c.id);
  return jsonb_build_object(
    'cliente', jsonb_build_object('id', c.id, 'negocio_id', c.negocio_id, 'codigo', c.codigo, 'nombre', c.nombre,
                                  'telefono_final', right(c.telefono, 4), 'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos),
    'vence', case when v.proximo_en is not null then jsonb_build_object('monto', v.proximo_monto, 'en', v.proximo_en) end,
    'visitas', coalesce((select jsonb_agg(jsonb_build_object('en', x.en, 'ganado', x.ganado, 'paquete', x.paquete_cliente_id is not null) order by x.en desc)
                           from (select * from public.visitas where cliente_id = c.id and deshecha_en is null order by en desc limit 5) x), '[]'::jsonb),
    'paquetes', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'total', p.total, 'restantes', p.restantes, 'vence_en', p.vence_en) order by p.vence_en)
                            from public.paquetes_cliente p where p.cliente_id = c.id and p.restantes > 0 and p.vence_en > now()), '[]'::jsonb));
end;
$$;

create or replace function public.salir(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.sesiones_cliente where token_hash = public.cadencia_sha(coalesce(p_token, ''));
$$;

-- Opinión del cliente: buenas se invitan a Google, malas solo al negocio.
create or replace function public.opinar(p_slug text, p_calificacion int, p_comentario text default null, p_token text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare n public.negocios; v_cliente uuid; v_umbral int; v_todos boolean; v_google boolean;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false); end if;
  select s.cliente_id into v_cliente from public.sesiones_cliente s join public.clientes c on c.id = s.cliente_id
   where s.token_hash = public.cadencia_sha(coalesce(p_token, '')) and c.negocio_id = n.id;
  v_umbral := coalesce((n.config->'reviews'->>'threshold')::int, 4);
  v_todos := coalesce((n.config->'reviews'->>'askEveryoneForGoogle')::boolean, false);
  v_google := p_calificacion >= v_umbral or v_todos;
  insert into public.opiniones (negocio_id, cliente_id, calificacion, comentario, enviada_google)
  values (n.id, v_cliente, p_calificacion, nullif(trim(coalesce(p_comentario, '')), ''), v_google);
  return jsonb_build_object('ok', true, 'google', v_google);
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos de ejecución
-- ---------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.pagina_publica(text), public.registrar_toque(text, text),
  public.unirse(text, text, text, text, boolean), public.pedir_codigo(text, text),
  public.verificar_codigo(text, text, text), public.mi_tarjeta(text), public.salir(text),
  public.opinar(text, int, text, text)
  to anon, authenticated;

grant execute on function public.crear_negocio(jsonb, text), public.guardar_personal(uuid, text, text, uuid),
  public.desactivar_personal(uuid, uuid), public.registrar_visita(uuid, numeric, text, uuid, text),
  public.deshacer_visita(uuid, uuid, text), public.canjear(uuid, int, uuid, text),
  public.vender_paquete(uuid, text, uuid, text), public.descontar_sesion(uuid, uuid, text),
  public.aplicar_vencimientos(uuid), public.cambiar_programa(uuid, jsonb, text, numeric),
  public.cadencia_es_miembro(uuid, text[])
  to authenticated;
