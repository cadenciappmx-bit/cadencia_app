-- Un encargado no le puede avisar a los clientes de la otra sucursal.
--
-- La regla de lectura ya le esconde esos clientes, pero esta función recibe
-- ids: sin esto, bastaría con saberse uno. Lo que se ve y lo que se puede
-- tocar tienen que decir lo mismo.

create or replace function public.cadencia_veo_cliente(p_cliente uuid, p_negocio uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.cadencia_mi_sucursal(p_negocio) is null
      or exists (select 1 from public.clientes c
                  where c.id = p_cliente and c.sucursal_id = public.cadencia_mi_sucursal(p_negocio))
      or (public.cadencia_regla_cliente(p_negocio) = 'ambas'
          and public.cadencia_cliente_paso_por(p_cliente, public.cadencia_mi_sucursal(p_negocio)));
$$;

CREATE OR REPLACE FUNCTION public.enviar_aviso_personal(p_negocio uuid, p_clientes uuid[], p_texto text, p_dias integer DEFAULT 7, p_motivo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_texto text := trim(coalesce(p_texto, ''));
  v_hasta timestamptz;
  v_quien text;
  v_cli uuid;
  v_enviados uuid[] := '{}';
  v_esperando uuid[] := '{}';
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if length(v_texto) < 3 then return jsonb_build_object('ok', false, 'motivo', 'Escribe el aviso.'); end if;
  if length(v_texto) > 180 then return jsonb_build_object('ok', false, 'motivo', 'El aviso es muy largo; déjalo en 180 letras.'); end if;
  if coalesce(array_length(p_clientes, 1), 0) = 0 then return jsonb_build_object('ok', false, 'motivo', 'Elige a quién avisarle.'); end if;
  if array_length(p_clientes, 1) > 200 then return jsonb_build_object('ok', false, 'motivo', 'Son demasiados de un golpe; máximo 200.'); end if;

  v_hasta := now() + make_interval(days => greatest(1, least(coalesce(p_dias, 7), 60)));
  select coalesce(nullif(trim(raw_user_meta_data->>'name'), ''), email) into v_quien from auth.users where id = auth.uid();

  foreach v_cli in array p_clientes loop
    -- Que sea suyo, y que no lo hayan buscado esta semana.
    -- Que sea de este negocio y, si quien manda es el encargado de una
    -- sucursal, que sea de las suyas. Si no, podría avisarle a cualquiera
    -- sabiéndose el id, que es justo lo que la regla de lectura impide.
    if not exists (select 1 from public.clientes c where c.id = v_cli and c.negocio_id = p_negocio) then
      continue;
    end if;
    if not public.cadencia_veo_cliente(v_cli, p_negocio) then
      continue;
    end if;
    if exists (
      select 1 from public.avisos_personales a
       where a.cliente_id = v_cli and a.enviado_en > now() - interval '7 days'
    ) then
      v_esperando := v_esperando || v_cli;
      continue;
    end if;

    update public.clientes
       set aviso = jsonb_build_object('texto', v_texto, 'hasta', v_hasta, 'enviado', now())
     where id = v_cli;

    insert into public.avisos_personales (negocio_id, cliente_id, texto, hasta, enviado_por, motivo)
    values (p_negocio, v_cli, v_texto, v_hasta, v_quien, nullif(trim(coalesce(p_motivo, '')), ''));

    v_enviados := v_enviados || v_cli;
  end loop;

  return jsonb_build_object('ok', true, 'enviados', to_jsonb(v_enviados), 'esperando', to_jsonb(v_esperando),
                            'hasta', v_hasta);
end;
$function$
;
