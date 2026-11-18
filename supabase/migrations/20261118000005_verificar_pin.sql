-- El personal escribe su PIN una vez al empezar su turno en el escáner.
-- La app lo guarda solo en memoria y lo manda con cada movimiento
-- (el servidor lo vuelve a validar siempre).
create or replace function public.verificar_pin(p_negocio uuid, p_personal uuid, p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record;
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  begin
    select * into v from public.cadencia_quien_atiende(p_negocio, p_personal, p_pin);
    return jsonb_build_object('ok', true, 'nombre', v.nombre);
  exception when sqlstate 'P0001' then
    return jsonb_build_object('ok', false, 'motivo', sqlerrm);
  end;
end;
$$;
revoke execute on function public.verificar_pin(uuid, uuid, text) from public, anon;
grant execute on function public.verificar_pin(uuid, uuid, text) to authenticated;
