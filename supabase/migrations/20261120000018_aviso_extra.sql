-- Un permiso para mandar un aviso extra.
--
-- El freno (uno al día, seis al mes) está bien para el día a día, pero hay
-- momentos en que estorba: una demostración delante de un cliente, un aviso
-- que salió con un error. La plataforma puede dar un permiso que salta el
-- freno UNA vez y se gasta al usarse.

alter table public.negocios add column if not exists aviso_extra_hasta timestamptz;

CREATE OR REPLACE FUNCTION public.cadencia_espera_aviso(p_negocio uuid)
 RETURNS TABLE(puede boolean, motivo text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_ultimo timestamptz; v_mes int; v_permiso timestamptz;
begin
  -- Un permiso de la plataforma salta el freno una vez (una demostración, un
  -- aviso que salió mal). Se gasta al mandar.
  select aviso_extra_hasta into v_permiso from public.negocios where id = p_negocio;
  if v_permiso is not null and v_permiso > now() then
    -- `return query` no termina la función: sin este `return` se devolverían
    -- dos renglones y quien lea el segundo creería que no se puede.
    return query select true, null::text;
    return;
  end if;

  select max(enviado_en) into v_ultimo from public.avisos where negocio_id = p_negocio;
  select count(*) into v_mes from public.avisos where negocio_id = p_negocio and enviado_en > now() - interval '30 days';

  if v_ultimo is not null and v_ultimo > now() - interval '20 hours' then
    return query select false, 'Ya mandaste un aviso hoy. Puedes mandar otro mañana.';
  elsif v_mes >= 6 then
    return query select false, 'Llevas 6 avisos este mes. Es el tope, para no cansar a tus clientes.';
  else
    return query select true, null::text;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.enviar_aviso(p_negocio uuid, p_texto text, p_dias integer DEFAULT 7)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_puede record; v_texto text := trim(coalesce(p_texto, '')); v_hasta timestamptz; v_id uuid; v_quien text;
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if length(v_texto) < 3 then return jsonb_build_object('ok', false, 'motivo', 'Escribe el aviso.'); end if;
  if length(v_texto) > 180 then return jsonb_build_object('ok', false, 'motivo', 'El aviso es muy largo; déjalo en 180 letras.'); end if;

  select * into v_puede from public.cadencia_espera_aviso(p_negocio);
  if not v_puede.puede then return jsonb_build_object('ok', false, 'motivo', v_puede.motivo); end if;

  v_hasta := now() + make_interval(days => greatest(1, least(coalesce(p_dias, 7), 60)));
  select coalesce(nullif(trim(raw_user_meta_data->>'name'), ''), email) into v_quien from auth.users where id = auth.uid();

  insert into public.avisos (negocio_id, texto, hasta, enviado_por)
  values (p_negocio, v_texto, v_hasta, v_quien)
  returning id into v_id;

  -- Si venía con permiso de la plataforma, se gasta aquí.
  update public.negocios set aviso_extra_hasta = null
   where id = p_negocio and aviso_extra_hasta is not null;

  -- El aviso vigente viaja en la configuración del negocio: de ahí lo lee el
  -- pase de Apple cada vez que el iPhone viene por la versión nueva.
  update public.negocios
     set config = jsonb_set(coalesce(config, '{}'::jsonb), '{aviso}',
                            jsonb_build_object('texto', v_texto, 'hasta', v_hasta, 'enviado', now()))
   where id = p_negocio;

  return jsonb_build_object('ok', true, 'id', v_id, 'hasta', v_hasta);
end;
$function$;

/** La plataforma concede un aviso extra a un negocio. Vale 12 horas o hasta
 *  que se use, lo que pase primero. */
create or replace function public.admin_aviso_extra(p_negocio uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  update public.negocios set aviso_extra_hasta = now() + interval '12 hours' where id = p_negocio;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos ese negocio.'); end if;
  return jsonb_build_object('ok', true, 'hasta', now() + interval '12 hours');
end;
$$;

revoke execute on function public.admin_aviso_extra(uuid) from public, anon;
grant execute on function public.admin_aviso_extra(uuid) to authenticated;
