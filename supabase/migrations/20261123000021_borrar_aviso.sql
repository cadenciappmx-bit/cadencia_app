-- Borrar un aviso de la lista del dueño.
--
-- Son dos cosas distintas y conviene no confundirlas:
--   · quitarlo de las tarjetas  → deja de verse en el celular del cliente
--     (eso lo hace quitar_aviso, y solo aplica mientras siga vigente);
--   · borrarlo de la lista      → desaparece del historial del panel.
--
-- Esto hace las dos: si el aviso todavía se ve, primero lo quita de las
-- tarjetas, y luego lo esconde de la lista. No se borra el renglón, se marca:
-- el tope de seis al mes tiene que seguir contándolo, porque la notificación
-- ya salió y los clientes ya la recibieron. Un botón de borrar que además
-- regalara avisos sería una puerta para quemarle la lista al negocio.

alter table public.avisos add column if not exists oculto timestamptz;

create or replace function public.borrar_aviso(p_aviso uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_negocio uuid; v_hasta timestamptz; v_quitado boolean := false;
begin
  select negocio_id, hasta into v_negocio, v_hasta from public.avisos where id = p_aviso;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Ese aviso ya no está.'); end if;
  if not public.cadencia_es_miembro(v_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  -- Si todavía está en las tarjetas, sale de ahí antes de salir de la lista.
  if v_hasta > now() then
    perform public.quitar_aviso(v_negocio);
    v_quitado := true;
  end if;

  update public.avisos set oculto = now() where id = p_aviso;

  return jsonb_build_object('ok', true, 'quitado', v_quitado, 'negocio', v_negocio);
end;
$$;

revoke execute on function public.borrar_aviso(uuid) from public, anon;
grant execute on function public.borrar_aviso(uuid) to authenticated;
