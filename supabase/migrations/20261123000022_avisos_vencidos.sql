-- Cuando un aviso se vence, hay que ir a apagarlo.
--
-- Esto era un hueco de verdad: el pase de Apple es un archivo que vive en el
-- teléfono del cliente. Nosotros no decidimos qué dice; decidimos qué dice la
-- próxima vez que el teléfono venga por él. Y el teléfono solo viene si le
-- avisamos. Así que una promo que se vencía el domingo seguía escrita en la
-- tarjeta —y saliendo en la pantalla de bloqueo al pasar cerca del local—
-- hasta que a ese cliente le tocara una visita nueva. Días, o semanas.
--
-- Vencer no es un evento: es una fecha que pasa sin que nadie haga nada. Por
-- eso hace falta alguien que mire el reloj. Lo hace pg_cron cada hora: le pide
-- al sitio que limpie, y el sitio es el que puede hablarle a Apple y a Google.

create extension if not exists pg_net with schema extensions;

-- La llave con la que el reloj se identifica ante el sitio. Nadie más la lee:
-- ni anon ni los dueños tienen permiso sobre esta tabla.
create table if not exists public.ajustes_privados (
  clave text primary key,
  valor text not null
);
alter table public.ajustes_privados enable row level security;
revoke all on public.ajustes_privados from public, anon, authenticated;

insert into public.ajustes_privados (clave, valor)
values ('cron_clave', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (clave) do nothing;

-- El sitio no guarda la llave en ningún lado: la recibe del reloj y la pasa
-- aquí tal cual. Si no es la buena, estas funciones no enseñan ni tocan nada.
-- Van con permiso para anon porque las rutas del sitio hablan con la base con
-- la llave publicable, igual que el navegador; lo que protege esto es la llave
-- del reloj, que solo viven en la base y en el trabajo de pg_cron.
create or replace function public.cadencia_cron_ok(p_clave text)
returns boolean
language sql security definer set search_path = public, extensions as $$
  select exists (
    select 1 from public.ajustes_privados
     where clave = 'cron_clave' and valor = coalesce(p_clave, '')
  );
$$;
revoke execute on function public.cadencia_cron_ok(text) from public;
grant execute on function public.cadencia_cron_ok(text) to anon, authenticated;

-- Los negocios con un aviso ya vencido que todavía no se ha ido a apagar.
drop function if exists public.avisos_vencidos();
create or replace function public.avisos_vencidos(p_clave text)
returns table (id uuid, slug text, texto text)
language sql security definer set search_path = public, extensions as $$
  select n.id, n.slug, n.config->'aviso'->>'texto'
    from public.negocios n
   where public.cadencia_cron_ok(p_clave)
     and coalesce(n.config->'aviso'->>'texto', '') <> ''
     and (n.config->'aviso'->>'hasta')::timestamptz <= now()
     and n.config->'aviso'->>'limpiado' is null
   order by n.creado_en
   limit 50;
$$;
revoke execute on function public.avisos_vencidos(text) from public;
grant execute on function public.avisos_vencidos(text) to anon, authenticated;

-- Apagarlo: la fecha se mueve a ahora para que el iPhone acepte que la tarjeta
-- cambió (si quedara más vieja, contestaría "no hay nada nuevo" y el cliente
-- se seguiría viendo la promo), y queda marcado para no volver a pasar por él.
-- Con p_listo en false se desmarca, para volver a intentarlo a la hora
-- siguiente si a alguna cartera no se le pudo avisar.
drop function if exists public.limpiar_aviso_vencido(uuid, boolean);
create or replace function public.limpiar_aviso_vencido(p_clave text, p_negocio uuid, p_listo boolean default true)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_texto text;
begin
  if not public.cadencia_cron_ok(p_clave) then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  select config->'aviso'->>'texto' into v_texto from public.negocios where id = p_negocio;
  if v_texto is null then return jsonb_build_object('ok', false); end if;

  update public.negocios
     set config = jsonb_set(coalesce(config, '{}'::jsonb), '{aviso}',
                            jsonb_build_object('texto', v_texto, 'hasta', now(), 'enviado', now())
                            || case when p_listo then jsonb_build_object('limpiado', now()) else '{}'::jsonb end)
   where id = p_negocio;

  return jsonb_build_object('ok', true, 'texto', v_texto);
end;
$$;
revoke execute on function public.limpiar_aviso_vencido(text, uuid, boolean) from public;
grant execute on function public.limpiar_aviso_vencido(text, uuid, boolean) to anon, authenticated;

-- Quitar a mano ya avisa a las carteras en ese momento, así que ese aviso no
-- tiene que volver a pasar por la limpieza de la hora.
create or replace function public.quitar_aviso(p_negocio uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_texto text; v_cuantos int;
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  select config->'aviso'->>'texto' into v_texto from public.negocios where id = p_negocio;

  update public.negocios
     set config = jsonb_set(coalesce(config, '{}'::jsonb), '{aviso}',
                            jsonb_build_object('texto', coalesce(v_texto, ''), 'hasta', now(),
                                               'enviado', now(), 'limpiado', now()))
   where id = p_negocio;

  update public.avisos set hasta = now() where negocio_id = p_negocio and hasta > now();
  get diagnostics v_cuantos = row_count;

  return jsonb_build_object('ok', true, 'texto', v_texto, 'avisos_cerrados', v_cuantos);
end;
$$;

revoke execute on function public.quitar_aviso(uuid) from public, anon;
grant execute on function public.quitar_aviso(uuid) to authenticated;

-- A quién hay que avisarle. El reloj no es dueño de ningún negocio, así que no
-- puede leer la tabla de pases por las reglas de siempre: la pide por aquí,
-- con su llave, y solo los de ese negocio.
create or replace function public.avisos_pases(p_clave text, p_negocio uuid)
returns table (dispositivo text, push_token text)
language sql security definer set search_path = public, extensions as $$
  select p.dispositivo, p.push_token
    from public.pases_apple p
   where public.cadencia_cron_ok(p_clave) and p.negocio_id = p_negocio;
$$;
revoke execute on function public.avisos_pases(text, uuid) from public;
grant execute on function public.avisos_pases(text, uuid) to anon, authenticated;

-- El reloj. Cada hora le pide al sitio que apague lo que ya venció; la llave
-- viaja en el encabezado y nunca sale de aquí. Si no hay nada vencido, el
-- sitio contesta "cero" y no se habla con ninguna cartera.
select cron.schedule(
  'cadencia-avisos-vencidos',
  '17 * * * *',
  $cron$
  select net.http_post(
    url := 'https://www.appcadencia.com/api/cron/avisos',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cadencia-cron', (select valor from public.ajustes_privados where clave = 'cron_clave')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $cron$
);
