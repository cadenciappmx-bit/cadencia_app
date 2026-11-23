-- Borrar un aviso de la lista debería dejar la tarjeta limpia, se haya vencido
-- o no.
--
-- Como estaba, solo se iba a las carteras si el aviso seguía vigente. Pero un
-- aviso vencido puede seguir escrito en el teléfono del cliente: el pase es un
-- archivo que solo cambia cuando le avisamos, y al llegar la fecha no le avisó
-- nadie. Así que el dueño borraba la promo de su lista y la seguía viendo en su
-- celular. Ahora, si el aviso que borra es el que está puesto en la tarjeta, se
-- limpia aunque la fecha ya haya pasado.
--
-- El cuidado está en "el que está puesto": si borra uno viejo del historial
-- mientras tiene otra promo corriendo, la de ahora no se toca.

create or replace function public.borrar_aviso(p_aviso uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_negocio uuid; v_texto text; v_puesto text; v_quitado boolean := false;
begin
  select negocio_id, texto into v_negocio, v_texto from public.avisos where id = p_aviso;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Ese aviso ya no está.'); end if;
  if not public.cadencia_es_miembro(v_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  select config->'aviso'->>'texto' into v_puesto from public.negocios where id = v_negocio;

  -- Si es el que traen las tarjetas, sale de ahí antes de salir de la lista.
  if coalesce(v_puesto, '') <> '' and v_puesto = v_texto then
    perform public.quitar_aviso(v_negocio);
    v_quitado := true;
  end if;

  update public.avisos set oculto = now() where id = p_aviso;

  return jsonb_build_object('ok', true, 'quitado', v_quitado, 'negocio', v_negocio);
end;
$$;

revoke execute on function public.borrar_aviso(uuid) from public, anon;
grant execute on function public.borrar_aviso(uuid) to authenticated;
