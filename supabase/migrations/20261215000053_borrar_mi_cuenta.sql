-- Borrar mi cuenta, con dos semanas de arrepentimiento.
--
-- Apple lo exige a toda app donde se crea cuenta (regla 5.1.1 v), pero el
-- requisito no es lo interesante: lo interesante es que borrar la cuenta de un
-- dueño apaga el negocio de alguien que vive de él, y de paso las tarjetas de
-- sus clientes, que no pidieron nada. Un botón que borra en el acto, en un
-- celular que se quedó abierto sobre el mostrador, es una tragedia de un toque.
--
-- Por eso la baja tiene dos tiempos:
--
--   1. Se pide, y el negocio se apaga de inmediato. Deja de sellar, de
--      canjear y de inscribir, y su página cierra: desde afuera ya se acabó.
--      Pero no se borra ni un renglón.
--   2. Catorce días después, una tarea nocturna borra de verdad. En ese plazo
--      el dueño entra a su panel, ve cuánto le queda y lo cancela con un
--      toque, y todo vuelve exactamente a como estaba.
--
-- Dos cosas que esto cuida y que no son obvias:
--
--   · Un negocio con más de un dueño NO se va. Solo se borran los negocios
--     donde quien se da de baja es el único dueño; de los demás nada más sale
--     él. Hoy no hay ninguno compartido, pero el esquema lo permite y el día
--     que lo haya, borrar la cuenta de un socio no puede llevarse el local.
--   · Al cancelar, el negocio vuelve al estado que tenía, no a "encendido".
--     Si estaba pausado por falta de pago antes de pedir la baja, sigue
--     pausado después: cancelar una baja no es una forma de reactivarse solo.

create table if not exists public.cuentas_baja (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  pedida_en    timestamptz not null default now(),
  borra_en     timestamptz not null,
  motivo       text,
  cancelada_en timestamptz
);
create index if not exists cuentas_baja_pendientes on public.cuentas_baja (borra_en) where cancelada_en is null;

alter table public.cuentas_baja enable row level security;
grant select on public.cuentas_baja to authenticated;
drop policy if exists cuentas_baja_mia on public.cuentas_baja;
create policy cuentas_baja_mia on public.cuentas_baja
  for select to authenticated using (user_id = auth.uid());

-- Qué estado tenía el negocio antes de la baja, para poder devolvérselo.
alter table public.negocios add column if not exists baja_en timestamptz;
alter table public.negocios add column if not exists baja_activo_antes boolean;

-- Los negocios que se irían con esta cuenta: aquellos donde es el único dueño.
create or replace function public.cadencia_negocios_de_baja(p_user uuid)
returns setof uuid
language sql stable security definer set search_path = public as $$
  select n.id
    from public.negocios n
    join public.miembros m on m.negocio_id = n.id and m.user_id = p_user and m.rol = 'dueno'
   where not exists (
     select 1 from public.miembros o
      where o.negocio_id = n.id and o.rol = 'dueno' and o.user_id <> p_user);
$$;

-- Lo que hay que saber antes de apretar: qué se va, y con cuánto adentro.
-- Se calcula igual aquí que al ejecutar, así que lo que la pantalla enseña es
-- exactamente lo que va a pasar.
create or replace function public.mi_baja()
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_user uuid := auth.uid(); b public.cuentas_baja; v_negs jsonb;
begin
  if v_user is null then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', n.id, 'nombre', n.nombre, 'slug', n.slug,
           'clientes', (select count(*) from public.clientes c where c.negocio_id = n.id),
           'visitas', (select count(*) from public.visitas v where v.negocio_id = n.id and v.deshecha_en is null))
         order by n.nombre), '[]'::jsonb)
    into v_negs
    from public.negocios n
   where n.id in (select public.cadencia_negocios_de_baja(v_user));

  select * into b from public.cuentas_baja where user_id = v_user and cancelada_en is null;
  return jsonb_build_object(
    'pedida', found,
    'pedida_en', b.pedida_en,
    'borra_en', b.borra_en,
    -- Días completos que faltan. Se comparan días, no instantes: si no, "en
    -- 13 días y 23 horas" diría 13 y el dueño pensaría que perdió uno.
    'dias', case when found then greatest(0, ceil(extract(epoch from (b.borra_en - now())) / 86400)::int) end,
    'negocios', v_negs);
end;
$$;
revoke execute on function public.mi_baja() from public, anon;
grant execute on function public.mi_baja() to authenticated;

create or replace function public.pedir_baja(p_motivo text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_user uuid := auth.uid(); v_borra timestamptz; v_cuantos int;
begin
  if v_user is null then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  -- La cuenta de la plataforma no se borra desde aquí: sin ella no hay a quién
  -- darle de alta, y un descuido ahí se lleva el negocio de todos.
  if public.cadencia_es_admin() then
    return jsonb_build_object('ok', false, 'motivo', 'Esta cuenta administra la plataforma; esa no se borra desde aquí.');
  end if;

  v_borra := date_trunc('minute', now()) + interval '14 days';

  insert into public.cuentas_baja (user_id, borra_en, motivo)
  values (v_user, v_borra, nullif(trim(coalesce(p_motivo, '')), ''))
  on conflict (user_id) do update
    set pedida_en = now(), borra_en = excluded.borra_en,
        motivo = excluded.motivo, cancelada_en = null;

  -- El negocio se apaga ya. Se recuerda cómo estaba para poder devolvérselo.
  update public.negocios
     set baja_en = v_borra,
         baja_activo_antes = coalesce(baja_activo_antes, activo),
         activo = false
   where id in (select public.cadencia_negocios_de_baja(v_user));
  get diagnostics v_cuantos = row_count;

  return jsonb_build_object('ok', true, 'borra_en', v_borra, 'negocios', v_cuantos);
end;
$$;
revoke execute on function public.pedir_baja(text) from public, anon;
grant execute on function public.pedir_baja(text) to authenticated;

create or replace function public.cancelar_baja()
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  update public.cuentas_baja set cancelada_en = now()
   where user_id = v_user and cancelada_en is null;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No había ninguna baja pendiente.'); end if;

  -- Vuelve al estado que tenía, no a "encendido": si estaba pausado antes de
  -- pedir la baja, sigue pausado.
  update public.negocios
     set activo = coalesce(baja_activo_antes, activo),
         baja_en = null, baja_activo_antes = null
   where baja_en is not null
     and id in (select public.cadencia_negocios_de_baja(v_user));

  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.cancelar_baja() from public, anon;
grant execute on function public.cancelar_baja() to authenticated;

-- La que borra de verdad. Corre de noche; no la llama nadie desde la app.
create or replace function public.cadencia_ejecutar_bajas(p_ahora timestamptz default now())
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_negocios int := 0; v_cuentas int := 0; v_n int; b record;
begin
  for b in select * from public.cuentas_baja
            where cancelada_en is null and borra_en <= p_ahora
  loop
    -- Primero los negocios: al irse se llevan en cascada sus clientes, sus
    -- visitas, sus canjes, sus pases y todo lo que cuelga de ellos.
    delete from public.negocios
     where id in (select public.cadencia_negocios_de_baja(b.user_id));
    get diagnostics v_n = row_count;
    v_negocios := v_negocios + v_n;

    -- Y después la cuenta. Al irse se lleva su renglón de `miembros`, así que
    -- un negocio compartido se queda sin él pero sigue de pie.
    delete from auth.users where id = b.user_id;
    v_cuentas := v_cuentas + 1;
  end loop;
  return jsonb_build_object('ok', true, 'cuentas', v_cuentas, 'negocios', v_negocios);
end;
$$;
revoke execute on function public.cadencia_ejecutar_bajas(timestamptz) from public, anon, authenticated;

-- Todas las noches, después de los vencimientos.
select cron.unschedule('cadencia-bajas-diarias') where exists (
  select 1 from cron.job where jobname = 'cadencia-bajas-diarias');
select cron.schedule(
  'cadencia-bajas-diarias',
  '25 10 * * *',
  $$ select public.cadencia_ejecutar_bajas(); $$
);

comment on table public.cuentas_baja is
  'Bajas de cuenta pedidas por el dueño. Se ejecutan 14 días después; mientras tanto el negocio está apagado y se puede cancelar.';
