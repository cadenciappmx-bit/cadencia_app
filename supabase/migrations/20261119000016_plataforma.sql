-- La plataforma: lo que ve el dueño de cadencia, no el dueño de un local.
--
-- Dos cosas distintas que viven juntas porque se necesitan:
--   1. Quién puede dar de alta un negocio. Hasta hoy, cualquiera con una
--      cuenta podía crear el suyo. Ahora hace falta un código que dura 15
--      minutos y que solo la plataforma genera.
--   2. El cobro: desde cuándo paga cada negocio, cuánto, qué día, y si está
--      activo. Sin esto, "quién me debe" vive en la cabeza de alguien.

-- Quién manda aquí. Se da de alta a mano, una sola vez, fuera de este archivo:
-- no se escriben correos ni identificadores de personas en el repositorio.
create table if not exists public.plataforma_admins (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  creado_en timestamptz not null default now()
);

alter table public.plataforma_admins enable row level security;

create or replace function public.cadencia_es_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.plataforma_admins a where a.user_id = auth.uid());
$$;

-- Lo del cobro, en el propio negocio.
alter table public.negocios
  add column if not exists activo         boolean not null default true,
  add column if not exists plan_centavos  int not null default 0,
  add column if not exists cobro_dia      int not null default 1,
  add column if not exists arranque       date,
  add column if not exists notas_plataforma text;

do $$ begin
  alter table public.negocios add constraint negocios_cobro_dia check (cobro_dia between 1 and 28);
exception when duplicate_object then null; end $$;

-- Códigos de alta: uno por negocio nuevo, 15 minutos de vida.
create table if not exists public.codigos_alta (
  codigo     text primary key,
  creado_por uuid references auth.users(id) on delete set null,
  creado_en  timestamptz not null default now(),
  vence_en   timestamptz not null,
  nota       text,
  usado_en   timestamptz,
  usado_por  uuid references auth.users(id) on delete set null,
  negocio_id uuid references public.negocios(id) on delete set null
);

alter table public.codigos_alta enable row level security;

-- Pagos mensuales. Un renglón por mes cubierto.
create table if not exists public.pagos (
  id             uuid primary key default gen_random_uuid(),
  negocio_id     uuid not null references public.negocios(id) on delete cascade,
  periodo        date not null, -- el primer día del mes que cubre
  monto_centavos int not null check (monto_centavos >= 0),
  pagado_en      timestamptz not null default now(),
  metodo         text,
  nota           text,
  registrado_por uuid references auth.users(id) on delete set null,
  unique (negocio_id, periodo)
);

alter table public.pagos enable row level security;

-- El negocio puede ver sus propios pagos; lo demás es de la plataforma.
drop policy if exists pagos_dueno on public.pagos;
create policy pagos_dueno on public.pagos
  for select to authenticated using (public.cadencia_es_miembro(negocio_id));
grant select on public.pagos to authenticated;

-- --- Lo que usa el tablero de la plataforma -------------------------------

/** Todos los negocios con lo que hace falta para decidir: desde cuándo,
 *  cuánto, si pagó el mes y qué tanto se está usando. */
create or replace function public.admin_negocios()
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v jsonb; v_mes date := date_trunc('month', now())::date;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  select coalesce(jsonb_agg(x order by x->>'nombre'), '[]'::jsonb) into v from (
    select jsonb_build_object(
      'id', n.id, 'slug', n.slug, 'nombre', n.nombre, 'giro', n.giro,
      'activo', n.activo, 'plan_centavos', n.plan_centavos, 'cobro_dia', n.cobro_dia,
      'arranque', coalesce(n.arranque, n.creado_en::date), 'creado_en', n.creado_en,
      'notas', n.notas_plataforma,
      'dueno', (select m.nombre from public.miembros m where m.negocio_id = n.id and m.rol = 'dueno' order by m.creado_en limit 1),
      'clientes', (select count(*) from public.clientes c where c.negocio_id = n.id),
      'visitas30', (select count(*) from public.visitas vi where vi.negocio_id = n.id and vi.en > now() - interval '30 days' and vi.deshecha_en is null),
      'ultima_visita', (select max(vi.en) from public.visitas vi where vi.negocio_id = n.id and vi.deshecha_en is null),
      'pagado_este_mes', exists (select 1 from public.pagos p where p.negocio_id = n.id and p.periodo = v_mes),
      'ultimo_pago', (select jsonb_build_object('periodo', p.periodo, 'monto_centavos', p.monto_centavos, 'pagado_en', p.pagado_en)
                        from public.pagos p where p.negocio_id = n.id order by p.periodo desc limit 1),
      'meses_pagados', (select count(*) from public.pagos p where p.negocio_id = n.id)
    ) as x
      from public.negocios n
  ) t;
  return v;
end;
$$;

/** Cambiar lo que la plataforma decide de un negocio. */
create or replace function public.admin_guardar_negocio(p_negocio uuid, p_cambios jsonb)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  update public.negocios set
    activo = coalesce((p_cambios->>'activo')::boolean, activo),
    plan_centavos = greatest(0, coalesce((p_cambios->>'plan_centavos')::int, plan_centavos)),
    cobro_dia = least(28, greatest(1, coalesce((p_cambios->>'cobro_dia')::int, cobro_dia))),
    arranque = coalesce((p_cambios->>'arranque')::date, arranque),
    notas_plataforma = coalesce(p_cambios->>'notas', notas_plataforma)
  where id = p_negocio
  returning * into n;

  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos ese negocio.'); end if;
  return jsonb_build_object('ok', true, 'activo', n.activo, 'plan_centavos', n.plan_centavos);
end;
$$;

/** Anotar un pago del mes. Si ya estaba, se corrige. */
create or replace function public.admin_pago(p_negocio uuid, p_periodo date, p_monto int, p_metodo text default null, p_nota text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_mes date := date_trunc('month', coalesce(p_periodo, now()))::date;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if not exists (select 1 from public.negocios where id = p_negocio) then
    return jsonb_build_object('ok', false, 'motivo', 'No encontramos ese negocio.');
  end if;

  insert into public.pagos (negocio_id, periodo, monto_centavos, metodo, nota, registrado_por)
  values (p_negocio, v_mes, greatest(0, coalesce(p_monto, 0)), nullif(trim(coalesce(p_metodo, '')), ''), nullif(trim(coalesce(p_nota, '')), ''), auth.uid())
  on conflict (negocio_id, periodo) do update
    set monto_centavos = excluded.monto_centavos, metodo = excluded.metodo,
        nota = excluded.nota, pagado_en = now(), registrado_por = auth.uid();

  return jsonb_build_object('ok', true, 'periodo', v_mes);
end;
$$;

/** Quitar un pago anotado por error. */
create or replace function public.admin_borrar_pago(p_negocio uuid, p_periodo date)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  delete from public.pagos where negocio_id = p_negocio and periodo = date_trunc('month', p_periodo)::date;
  return jsonb_build_object('ok', true);
end;
$$;

/** Los pagos de un negocio, para ver su historia. */
create or replace function public.admin_pagos(p_negocio uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v jsonb;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('periodo', p.periodo, 'monto_centavos', p.monto_centavos,
                                               'pagado_en', p.pagado_en, 'metodo', p.metodo, 'nota', p.nota)
                            order by p.periodo desc), '[]'::jsonb)
    into v from public.pagos p where p.negocio_id = p_negocio;
  return v;
end;
$$;

-- --- Códigos de alta --------------------------------------------------------

/** Un código nuevo, con 15 minutos de vida. */
create or replace function public.admin_nuevo_codigo(p_nota text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_codigo text;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  -- Seis dígitos, fáciles de dictar por teléfono.
  loop
    v_codigo := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.codigos_alta c where c.codigo = v_codigo and c.usado_en is null and c.vence_en > now());
  end loop;

  insert into public.codigos_alta (codigo, creado_por, vence_en, nota)
  values (v_codigo, auth.uid(), now() + interval '15 minutes', nullif(trim(coalesce(p_nota, '')), ''));

  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'minutos', 15, 'vence_en', now() + interval '15 minutes');
end;
$$;

/** Los últimos códigos, para saber cuál sigue vivo y quién lo usó. */
create or replace function public.admin_codigos()
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v jsonb;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'codigo', c.codigo, 'creado_en', c.creado_en, 'vence_en', c.vence_en, 'nota', c.nota,
           'usado_en', c.usado_en, 'vigente', c.usado_en is null and c.vence_en > now(),
           'negocio', (select n.nombre from public.negocios n where n.id = c.negocio_id))
         order by c.creado_en desc), '[]'::jsonb)
    into v from (select * from public.codigos_alta order by creado_en desc limit 20) c;
  return v;
end;
$$;

revoke execute on function public.cadencia_es_admin() from public, anon;
revoke execute on function public.admin_negocios() from public, anon;
revoke execute on function public.admin_guardar_negocio(uuid, jsonb) from public, anon;
revoke execute on function public.admin_pago(uuid, date, int, text, text) from public, anon;
revoke execute on function public.admin_borrar_pago(uuid, date) from public, anon;
revoke execute on function public.admin_pagos(uuid) from public, anon;
revoke execute on function public.admin_nuevo_codigo(text) from public, anon;
revoke execute on function public.admin_codigos() from public, anon;
grant execute on function public.cadencia_es_admin() to authenticated;
grant execute on function public.admin_negocios() to authenticated;
grant execute on function public.admin_guardar_negocio(uuid, jsonb) to authenticated;
grant execute on function public.admin_pago(uuid, date, int, text, text) to authenticated;
grant execute on function public.admin_borrar_pago(uuid, date) to authenticated;
grant execute on function public.admin_pagos(uuid) to authenticated;
grant execute on function public.admin_nuevo_codigo(text) to authenticated;
grant execute on function public.admin_codigos() to authenticated;


-- --- El alta, ahora con código ---------------------------------------------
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
  insert into public.negocios (slug, nombre, giro, config, lealtad, reglas, paquetes)
  values (v_slug, p_datos->>'nombre', p_datos->>'giro', coalesce(p_datos->'config', '{}'::jsonb),
          p_datos->'lealtad', p_datos->'reglas', coalesce(p_datos->'paquetes', '[]'::jsonb))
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

-- La vieja, sin código, se retira: si se queda, cualquiera la puede llamar.
drop function if exists public.crear_negocio(jsonb, text);
revoke execute on function public.crear_negocio(jsonb, text, text) from public, anon;
grant execute on function public.crear_negocio(jsonb, text, text) to authenticated;

-- --- Un negocio desactivado deja de atender a sus clientes -----------------
-- Su dueño sigue entrando a su panel; lo que se apaga es la página pública,
-- y con ella la tarjeta y los pases.
CREATE OR REPLACE FUNCTION public.pagina_publica(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('id', n.id, 'slug', n.slug, 'nombre', n.nombre, 'giro', n.giro,
                            'config', n.config, 'lealtad', n.lealtad, 'paquetes', n.paquetes)
    from public.negocios n where n.slug = lower(p_slug) and n.activo;
$function$;

-- --- Reclamar el código al empezar el alta ----------------------------------
-- Los 15 minutos son para EMPEZAR, no para terminar: el alta misma tarda ese
-- rato. Quien escribe un código vivo se lo queda, y entonces tiene dos horas
-- para terminar con calma. Así el código sigue siendo de un solo uso y de vida
-- corta, pero nadie se queda a medias.
create or replace function public.reclamar_codigo(p_codigo text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.codigos_alta; v_limpio text := trim(coalesce(p_codigo, ''));
begin
  -- Un freno por conexión: seis dígitos se pueden adivinar si se deja probar
  -- sin límite.
  if not public.cadencia_limite('codigo_alta:' || coalesce(public.cadencia_ip(), 'sin-ip'), 20, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos desde esta conexión. Prueba en un rato.');
  end if;

  select * into c from public.codigos_alta where codigo = v_limpio for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'Ese código no existe.');
  elsif c.usado_en is not null then
    return jsonb_build_object('ok', false, 'motivo', 'Ese código ya se usó.');
  elsif c.vence_en <= now() then
    return jsonb_build_object('ok', false, 'motivo', 'Ese código ya venció; duran 15 minutos. Pide uno nuevo.');
  end if;

  update public.codigos_alta set vence_en = greatest(vence_en, now() + interval '2 hours') where codigo = c.codigo;
  return jsonb_build_object('ok', true, 'minutos', 120);
end;
$$;

revoke execute on function public.reclamar_codigo(text) from public;
grant execute on function public.reclamar_codigo(text) to anon, authenticated;
