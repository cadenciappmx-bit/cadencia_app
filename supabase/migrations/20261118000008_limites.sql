-- Límite de solicitudes en las dos funciones abiertas a cualquiera: `unirse`
-- (crear tarjeta) y `pedir_codigo` (recuperar tarjeta desde otro teléfono).
-- Sin esto, un script puede llenar la base de tarjetas falsas o averiguar qué
-- teléfonos están registrados en un negocio.
--
-- Dos cubetas por acción:
--   1. por conexión y negocio → el freno de todos los días
--   2. por negocio            → red de seguridad si la IP viene falseada
-- Los topes son holgados a propósito: en un local con Wi-Fi compartido todos los
-- clientes pueden verse con la misma IP, y nadie debe quedarse sin su tarjeta.

create table if not exists public.limites (
  clave       text primary key,
  ventana_en  timestamptz not null default now(),
  conteo      int not null default 0
);
comment on table public.limites is 'Contadores de solicitudes por ventana. Solo los usan las funciones del servidor.';
alter table public.limites enable row level security;  -- sin políticas: nadie entra directo
revoke all on public.limites from anon, authenticated;

-- Quién llama, según los encabezados que deja el proxy de Supabase. Preferimos
-- los que el proxy sobrescribe; del encabezado encadenado tomamos el ÚLTIMO
-- elemento, que es el que agregó el proxy más cercano y el cliente no controla.
create or replace function public.cadencia_ip()
returns text
language plpgsql stable security definer set search_path = public as $$
declare h jsonb; v text; xff text;
begin
  h := coalesce(current_setting('request.headers', true)::jsonb, '{}'::jsonb);
  v := nullif(btrim(coalesce(h->>'cf-connecting-ip', '')), '');
  if v is not null then return v; end if;
  v := nullif(btrim(coalesce(h->>'x-real-ip', '')), '');
  if v is not null then return v; end if;
  xff := coalesce(h->>'x-forwarded-for', '');
  v := nullif(btrim(split_part(xff, ',', coalesce(array_length(string_to_array(xff, ','), 1), 1))), '');
  return coalesce(v, 'sin-ip');
exception when others then
  return 'sin-ip';
end;
$$;

-- Suma uno a la cubeta y dice si todavía cabe. Al vencer la ventana, se reinicia.
create or replace function public.cadencia_limite(p_clave text, p_max int, p_ventana interval)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_conteo int;
begin
  insert into public.limites as l (clave, ventana_en, conteo) values (p_clave, now(), 1)
  on conflict (clave) do update
     set conteo     = case when l.ventana_en < now() - p_ventana then 1 else l.conteo + 1 end,
         ventana_en = case when l.ventana_en < now() - p_ventana then now() else l.ventana_en end
  returning l.conteo into v_conteo;
  return v_conteo <= p_max;
end;
$$;

revoke execute on function public.cadencia_ip() from public, anon, authenticated;
revoke execute on function public.cadencia_limite(text, int, interval) from public, anon, authenticated;

-- Limpieza: las cubetas viejas no sirven de nada.
select cron.schedule(
  'cadencia-limpiar-limites',
  '20 10 * * *',
  $limpia$ delete from public.limites where ventana_en < now() - interval '2 days'; $limpia$
);

-- Las dos funciones, ahora con el freno.
create or replace function public.unirse(p_slug text, p_nombre text, p_telefono text, p_cumple text, p_acepta boolean)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; v_tel text := right(regexp_replace(p_telefono, '\D', '', 'g'), 10); v_codigo text;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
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

create or replace function public.pedir_codigo(p_slug text, p_telefono text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; k public.codigos_verificacion;
        v_tel text := right(regexp_replace(p_telefono, '\D', '', 'g'), 10); v_codigo text;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  -- Freno contra adivinar qué teléfonos están registrados (ver public.cadencia_limite).
  if not public.cadencia_limite('codigo:' || n.id::text || ':' || public.cadencia_ip(), 30, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos desde esta conexión. Prueba en un rato.');
  end if;
  if not public.cadencia_limite('codigo-negocio:' || n.id::text, 200, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'El sistema está recibiendo demasiadas solicitudes. Intenta en un rato.');
  end if;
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
