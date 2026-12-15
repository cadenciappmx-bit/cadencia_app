-- Los avisos del panel, en el bolsillo del dueño.
--
-- No se inventa nada aquí: son los dos avisos que el panel ya le marca y que
-- hoy solo ve si entra a mirarlos.
--
--   1. Una opinión mala sin atender. El umbral es el que cada negocio ya
--      configuró en `config.reviews.threshold`.
--   2. Un empleado que hoy registra mucho más que su promedio. El factor es
--      el que cada negocio ya configuró en `reglas.alertaFactor`.
--
-- Lo que sí es decisión nueva, y está aquí para que se vea:
--
--   · La cola. La base decide QUÉ avisar y lo deja escrito; el sitio es el
--     único que puede hablarle a Apple y se lleva lo pendiente. Si todavía no
--     hay llave de Apple, la cola se llena y no se manda nada: no se rompe
--     nada y se puede mirar qué se habría mandado.
--   · `clave` evita el aviso repetido. Una opinión avisa una vez en la vida;
--     un empleado, una vez al día.
--   · El aviso del empleado pide un piso de cinco visitas. El panel no lo
--     pide porque ahí solo se pinta un renglón de color, pero despertar a
--     alguien porque un empleado lleva dos sellos y su promedio es medio es
--     ruido, y al ruido se le apagan los avisos el primer día.

-- --- A qué teléfonos avisarle ------------------------------------------------
create table if not exists public.aparatos (
  token      text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  plataforma text not null check (plataforma in ('ios', 'android')),
  creado_en  timestamptz not null default now(),
  visto_en   timestamptz not null default now()
);
create index if not exists aparatos_de_quien on public.aparatos (user_id);

alter table public.aparatos enable row level security;
grant select on public.aparatos to authenticated;
drop policy if exists aparatos_mios on public.aparatos;
create policy aparatos_mios on public.aparatos
  for select to authenticated using (user_id = auth.uid());

-- La app lo llama al abrir. El mismo teléfono puede cambiar de dueño (un
-- celular de mostrador que se hereda), así que el token manda y se reasigna.
create or replace function public.guardar_aparato(p_token text, p_plataforma text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if coalesce(trim(p_token), '') = '' then return jsonb_build_object('ok', false); end if;
  if coalesce(p_plataforma, '') not in ('ios', 'android') then return jsonb_build_object('ok', false); end if;

  insert into public.aparatos (token, user_id, plataforma)
  values (trim(p_token), v_user, p_plataforma)
  on conflict (token) do update set user_id = v_user, plataforma = excluded.plataforma, visto_en = now();
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.guardar_aparato(text, text) from public, anon;
grant execute on function public.guardar_aparato(text, text) to authenticated;

-- Al cerrar sesión: ese teléfono deja de recibir lo de este negocio.
create or replace function public.olvidar_aparato(p_token text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  delete from public.aparatos where token = trim(coalesce(p_token, '')) and user_id = auth.uid();
  return jsonb_build_object('ok', found);
end;
$$;
revoke execute on function public.olvidar_aparato(text) from public, anon;
grant execute on function public.olvidar_aparato(text) to authenticated;

-- --- La cola -----------------------------------------------------------------
create table if not exists public.avisos_app (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  negocio_id uuid references public.negocios(id) on delete cascade,
  tipo       text not null check (tipo in ('opinion', 'empleado')),
  titulo     text not null,
  cuerpo     text not null,
  ruta       text not null,
  clave      text not null,
  creado_en  timestamptz not null default now(),
  enviado_en timestamptz,
  error      text,
  unique (user_id, clave)
);
create index if not exists avisos_app_pendientes on public.avisos_app (creado_en) where enviado_en is null;

alter table public.avisos_app enable row level security;
grant select on public.avisos_app to authenticated;
drop policy if exists avisos_app_mios on public.avisos_app;
create policy avisos_app_mios on public.avisos_app
  for select to authenticated using (user_id = auth.uid());

-- Encolar para cada dueño del negocio. Repetir la misma clave no hace nada,
-- que es justo lo que se quiere: el aviso sale una vez.
create or replace function public.cadencia_encolar_aviso(
  p_negocio uuid, p_tipo text, p_titulo text, p_cuerpo text, p_ruta text, p_clave text)
returns int
language plpgsql security definer set search_path = public, extensions as $$
declare v_n int;
begin
  insert into public.avisos_app (user_id, negocio_id, tipo, titulo, cuerpo, ruta, clave)
  select m.user_id, p_negocio, p_tipo, p_titulo, p_cuerpo, p_ruta, p_clave
    from public.miembros m
   where m.negocio_id = p_negocio and m.rol = 'dueno'
     -- A un negocio apagado no se le avisa de nada: no está operando.
     and exists (select 1 from public.negocios n where n.id = p_negocio and n.activo)
  on conflict (user_id, clave) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke execute on function public.cadencia_encolar_aviso(uuid, text, text, text, text, text) from public, anon, authenticated;

-- --- 1. La opinión mala ------------------------------------------------------
-- En cuanto entra. Es el único de los dos donde los minutos cambian el
-- resultado: un cliente molesto que todavía está en el local se recupera.
create or replace function public.cadencia_aviso_de_opinion()
returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; v_umbral int; v_quien text;
begin
  select * into n from public.negocios where id = new.negocio_id;
  if not found then return new; end if;
  v_umbral := coalesce(nullif(n.config->'reviews'->>'threshold', '')::int, 4);
  if new.calificacion >= v_umbral then return new; end if;

  select c.nombre into v_quien from public.clientes c where c.id = new.cliente_id;

  perform public.cadencia_encolar_aviso(
    n.id, 'opinion',
    format('%s · %s de 5', n.nombre, new.calificacion),
    case
      when coalesce(trim(new.comentario), '') <> '' then left(trim(new.comentario), 160)
      when v_quien is not null then format('%s dejó una opinión baja y no ha dicho por qué.', v_quien)
      else 'Alguien dejó una opinión baja y no dijo por qué.'
    end,
    '/panel/opiniones',
    'opinion:' || new.id::text);
  return new;
end;
$$;

drop trigger if exists cadencia_opinion_avisa on public.opiniones;
create trigger cadencia_opinion_avisa after insert on public.opiniones
for each row execute function public.cadencia_aviso_de_opinion();

-- --- 2. El empleado fuera de lo normal ---------------------------------------
-- Esto no va pegado a `registrar_visita` a propósito: sellar es el camino
-- caliente del negocio y no se le cuelga trabajo de más. Se mira cada hora,
-- que para una señal de este tipo llega de sobra.
create or replace function public.cadencia_revisar_empleados(p_ahora timestamptz default now())
returns int
language plpgsql security definer set search_path = public, extensions as $$
declare r record; v_n int := 0;
begin
  for r in
    with hoy as (
      select v.negocio_id, v.personal_nombre as quien, count(*) as hoy
        from public.visitas v join public.negocios n on n.id = v.negocio_id
       where v.deshecha_en is null and n.activo
         and (v.en at time zone n.zona_horaria)::date = (p_ahora at time zone n.zona_horaria)::date
       group by 1, 2
    ),
    antes as (
      select v.negocio_id, v.personal_nombre as quien,
             count(*)::numeric
               / nullif(count(distinct (v.en at time zone n.zona_horaria)::date), 0) as promedio
        from public.visitas v join public.negocios n on n.id = v.negocio_id
       where v.deshecha_en is null
         and v.en > p_ahora - interval '30 days'
         and (v.en at time zone n.zona_horaria)::date < (p_ahora at time zone n.zona_horaria)::date
       group by 1, 2
    )
    select h.negocio_id, h.quien, h.hoy, a.promedio,
           coalesce(nullif(n.reglas->>'alertaFactor', '')::numeric, 3) as factor,
           n.nombre
      from hoy h
      join antes a on a.negocio_id = h.negocio_id and a.quien = h.quien
      join public.negocios n on n.id = h.negocio_id
     -- El piso de cinco: ver el comentario de arriba.
     where h.hoy >= 5 and a.promedio > 0
       and h.hoy > a.promedio * coalesce(nullif(n.reglas->>'alertaFactor', '')::numeric, 3)
  loop
    v_n := v_n + public.cadencia_encolar_aviso(
      r.negocio_id, 'empleado',
      format('%s · revisa a %s', r.nombre, r.quien),
      format('Lleva %s hoy y su promedio son %s al día.', r.hoy, round(r.promedio, 1)),
      '/panel/analisis',
      format('empleado:%s:%s', r.quien, (p_ahora at time zone 'America/Hermosillo')::date));
  end loop;
  return v_n;
end;
$$;
revoke execute on function public.cadencia_revisar_empleados(timestamptz) from public, anon, authenticated;

-- --- Lo que el sitio se lleva y lo que devuelve ------------------------------
-- La llave del reloj la valida la base, igual que en los avisos de la cartera:
-- el sitio no la guarda, solo la pasa.
create or replace function public.avisos_app_pendientes(p_clave text)
returns table (id uuid, token text, plataforma text, titulo text, cuerpo text, ruta text)
language sql security definer set search_path = public, extensions as $$
  select a.id, ap.token, ap.plataforma, a.titulo, a.cuerpo, a.ruta
    from public.avisos_app a
    join public.aparatos ap on ap.user_id = a.user_id
   where public.cadencia_cron_ok(p_clave)
     and a.enviado_en is null
     -- Un aviso que lleva dos días en la cola ya no es noticia.
     and a.creado_en > now() - interval '2 days'
   order by a.creado_en
   limit 200;
$$;
revoke execute on function public.avisos_app_pendientes(text) from public;
grant execute on function public.avisos_app_pendientes(text) to anon, authenticated;

create or replace function public.avisos_app_enviados(p_clave text, p_ids uuid[], p_error text default null)
returns int
language plpgsql security definer set search_path = public, extensions as $$
declare v_n int;
begin
  if not public.cadencia_cron_ok(p_clave) then return 0; end if;
  update public.avisos_app
     set enviado_en = now(), error = nullif(trim(coalesce(p_error, '')), '')
   where id = any(p_ids) and enviado_en is null;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke execute on function public.avisos_app_enviados(text, uuid[], text) from public;
grant execute on function public.avisos_app_enviados(text, uuid[], text) to anon, authenticated;

-- Apple contesta 410 cuando el teléfono ya no tiene la app: ese token se borra
-- para no estar tocándole la puerta a nadie para siempre.
create or replace function public.avisos_app_olvidar(p_clave text, p_tokens text[])
returns int
language plpgsql security definer set search_path = public, extensions as $$
declare v_n int;
begin
  if not public.cadencia_cron_ok(p_clave) then return 0; end if;
  delete from public.aparatos where token = any(p_tokens);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke execute on function public.avisos_app_olvidar(text, text[]) from public;
grant execute on function public.avisos_app_olvidar(text, text[]) to anon, authenticated;

-- --- El reloj ----------------------------------------------------------------
-- Cada hora: primero se revisa a los empleados, después se le pide al sitio
-- que mande lo que haya. Si no hay nada, el sitio contesta cero.
select cron.unschedule('cadencia-avisos-app') where exists (
  select 1 from cron.job where jobname = 'cadencia-avisos-app');
select cron.schedule(
  'cadencia-avisos-app',
  '37 * * * *',
  $cron$
  select public.cadencia_revisar_empleados();
  select net.http_post(
    url := 'https://www.appcadencia.com/api/cron/avisos-app',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cadencia-cron', (select valor from public.ajustes_privados where clave = 'cron_clave')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $cron$
);

comment on table public.avisos_app is
  'Cola de avisos para la app del dueño. La base decide qué avisar; el sitio los manda a Apple.';
