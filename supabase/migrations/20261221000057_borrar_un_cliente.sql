-- Borrar a un cliente del negocio.
--
-- No existía. Un dueño que registró mal a alguien, o que hizo una prueba, no
-- tenía forma de quitarlo: ni botón en el panel ni función aquí. Y si alguien
-- pide que borren sus datos, el dueño no podía cumplirle.
--
-- Se borra de verdad, no se esconde. Un borrado suave dejaría el teléfono
-- ocupado por el índice único de `clientes`, y esa persona ya no se podría
-- volver a registrar nunca — que es justo lo contrario de lo que se pide.
--
-- Todo lo que cuelga del cliente se va solo, por las llaves foráneas: sus
-- visitas, sus canjes, su saldo, sus sesiones, su pase de Apple, sus avisos
-- personales y sus fechas especiales.
--
-- Es del DUEÑO, no del encargado. Sellar se deshace; esto no.

-- Lo que se va a perder, para poder enseñarlo ANTES de borrar. El panel solo
-- carga 400 días de visitas, así que sus números se quedarían cortos con un
-- cliente viejo: estas cuentas son las de verdad.
create or replace function public.resumen_cliente(p_cliente uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare c public.clientes;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found then return null; end if;
  if not public.cadencia_es_miembro(c.negocio_id, array['dueno', 'gerente']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'nombre', c.nombre,
    'telefono_final', right(c.telefono, 4),
    'inscrito_en', c.inscrito_en,
    'saldo', c.saldo,
    'saldo_centavos', c.saldo_centavos,
    'visitas', (select count(*) from public.visitas where cliente_id = c.id),
    'canjes', (select count(*) from public.canjes where cliente_id = c.id and deshecha_en is null),
    'fechas', (select count(*) from public.fechas_cliente where cliente_id = c.id),
    'paquetes', (select count(*) from public.paquetes_cliente where cliente_id = c.id and restantes > 0),
    'pases', (select count(*) from public.pases_apple where cliente_id = c.id));
end;
$$;
revoke execute on function public.resumen_cliente(uuid) from public, anon;
grant execute on function public.resumen_cliente(uuid) to authenticated;

create or replace function public.borrar_cliente(p_cliente uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.clientes; v_resumen jsonb;
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Ese cliente ya no está.'); end if;
  -- Solo el dueño. Un encargado puede sellar y corregir; borrar, no.
  if not public.cadencia_es_miembro(c.negocio_id, array['dueno']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;

  -- Se guarda el recuento antes de que desaparezca, para poder decir en la
  -- pantalla qué fue lo que se fue.
  v_resumen := public.resumen_cliente(c.id);
  delete from public.clientes where id = c.id;
  return jsonb_build_object('ok', true, 'borrado', v_resumen);
end;
$$;
revoke execute on function public.borrar_cliente(uuid) from public, anon;
grant execute on function public.borrar_cliente(uuid) to authenticated;
