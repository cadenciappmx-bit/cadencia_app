-- Corrección: antes, un PIN incorrecto lanzaba un error, y Postgres revertía
-- también el conteo de intentos fallidos, así que el bloqueo nunca se activaba.
-- Ahora cadencia_quien_atiende devuelve el motivo en una columna "error"
-- (sin lanzar), el conteo se guarda, y cada función responde {ok:false, motivo}.

drop function if exists public.cadencia_quien_atiende(uuid, uuid, text);

create function public.cadencia_quien_atiende(p_negocio uuid, p_personal uuid, p_pin text)
returns table (personal_id uuid, nombre text, error text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  p public.personal;
  v_reglas jsonb;
begin
  if p_personal is null then
    select n.reglas into v_reglas from public.negocios n where n.id = p_negocio;
    if coalesce((v_reglas->>'pinObligatorio')::boolean, true) then
      return query select null::uuid, null::text, 'Elige quién atiende y escribe su PIN.'::text; return;
    end if;
    return query select null::uuid, (select m.nombre from public.miembros m where m.negocio_id = p_negocio and m.user_id = auth.uid()), null::text;
    return;
  end if;

  select * into p from public.personal where id = p_personal and negocio_id = p_negocio for update;
  if not found or not p.activo then
    return query select null::uuid, null::text, 'Ese empleado no está activo.'::text; return;
  end if;
  if p.bloqueado_hasta is not null and p.bloqueado_hasta > now() then
    return query select null::uuid, null::text,
      format('PIN bloqueado por intentos fallidos. Intenta en %s min.', ceil(extract(epoch from p.bloqueado_hasta - now()) / 60)::int); return;
  end if;
  if p_pin is null or p.pin_hash <> extensions.crypt(p_pin, p.pin_hash) then
    update public.personal
       set intentos_fallidos = intentos_fallidos + 1,
           bloqueado_hasta = case when intentos_fallidos + 1 >= 5 then now() + interval '10 minutes' end
     where id = p.id;
    return query select null::uuid, null::text,
      case when p.intentos_fallidos + 1 >= 5 then 'PIN bloqueado por 10 minutos tras 5 intentos.'
           else format('PIN incorrecto. Te quedan %s intentos.', 5 - (p.intentos_fallidos + 1)) end;
    return;
  end if;
  update public.personal set intentos_fallidos = 0, bloqueado_hasta = null where id = p.id;
  return query select p.id, p.nombre, null::text;
end;
$$;
revoke execute on function public.cadencia_quien_atiende(uuid, uuid, text) from public, anon, authenticated;

-- Cada función del personal: si hubo error de PIN, responde {ok:false} sin lanzar.
do $$
declare f text; def text;
begin
  foreach f in array array[
    'public.registrar_visita(uuid,numeric,text,uuid,text)',
    'public.deshacer_visita(uuid,uuid,text)',
    'public.canjear(uuid,integer,uuid,text)',
    'public.vender_paquete(uuid,text,uuid,text)',
    'public.descontar_sesion(uuid,uuid,text)'
  ] loop
    def := pg_get_functiondef(f::regprocedure);
    def := regexp_replace(def,
      '(select \* into v_quien from public\.cadencia_quien_atiende\([^;]*\);)',
      E'\\1\n  if v_quien.error is not null then return jsonb_build_object(''ok'', false, ''motivo'', v_quien.error); end if;');
    execute def;
  end loop;
end $$;

create or replace function public.verificar_pin(p_negocio uuid, p_personal uuid, p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record;
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v from public.cadencia_quien_atiende(p_negocio, p_personal, p_pin);
  if v.error is not null then return jsonb_build_object('ok', false, 'motivo', v.error); end if;
  return jsonb_build_object('ok', true, 'nombre', v.nombre);
end;
$$;
