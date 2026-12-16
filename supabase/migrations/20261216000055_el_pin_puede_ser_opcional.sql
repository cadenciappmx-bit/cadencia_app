-- El PIN en el mostrador puede ser opcional.
--
-- La regla `pinObligatorio` ya existía desde la primera migración, pero solo
-- servía para un caso: cuando no se decía quién atendía, el movimiento se le
-- cargaba al dueño. Para un negocio con varios empleados eso no sirve, porque
-- se pierde el reporte por persona y la alerta por empleado.
--
-- Aquí se abre el caso que faltaba: decir QUIÉN atiende sin tener que escribir
-- su PIN. El candado sigue siendo la sesión del panel (`cadencia_es_miembro`,
-- que cada función revisa antes de llamar aquí); lo que se quita es el teclado
-- numérico en cada movimiento, que en la práctica estorba.
--
-- Con `pinObligatorio` prendido no cambia absolutamente nada: ese camino es el
-- mismo de siempre, con sus 5 intentos y su bloqueo de 10 minutos. Y como no
-- existe la llave en `reglas` de ningún negocio dado de alta hasta hoy, el
-- `coalesce(..., true)` deja a todos exactamente como están.

create or replace function public.cadencia_quien_atiende(p_negocio uuid, p_personal uuid, p_pin text)
returns table (personal_id uuid, nombre text, error text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  p public.personal;
  v_exige boolean;
begin
  -- Si el negocio no existe, se asume lo más estricto.
  select coalesce((n.reglas->>'pinObligatorio')::boolean, true) into v_exige
    from public.negocios n where n.id = p_negocio;
  v_exige := coalesce(v_exige, true);

  if p_personal is null then
    if v_exige then
      return query select null::uuid, null::text, 'Elige quién atiende y escribe su PIN.'::text; return;
    end if;
    return query select null::uuid, (select m.nombre from public.miembros m where m.negocio_id = p_negocio and m.user_id = auth.uid()), null::text;
    return;
  end if;

  select * into p from public.personal where id = p_personal and negocio_id = p_negocio for update;
  if not found or not p.activo then
    return query select null::uuid, null::text, 'Ese empleado no está activo.'::text; return;
  end if;

  -- El caso nuevo: se sabe quién atiende y el negocio no pide PIN. Se respeta
  -- que el empleado exista y esté activo, para que el reporte por persona y la
  -- alerta por empleado sigan cuadrando. No se tocan los contadores de
  -- intentos: aquí no hubo intento que contar.
  if not v_exige then
    return query select p.id, p.nombre, null::text; return;
  end if;

  if p.bloqueado_hasta is not null and p.bloqueado_hasta > now() then
    return query select null::uuid, null::text,
      format('PIN bloqueado por intentos fallidos. Intenta en %s min.', ceil(extract(epoch from p.bloqueado_hasta - now()) / 60)::int); return;
  end if;
  -- Venir sin PIN no es un intento de adivinar: no se cobra contra los 5.
  -- Pasa cuando el panel traía la regla apagada y aquí ya está prendida.
  if p_pin is null then
    return query select null::uuid, null::text, 'Escribe tu PIN para continuar.'::text; return;
  end if;
  if p.pin_hash <> extensions.crypt(p_pin, p.pin_hash) then
    update public.personal
       set intentos_fallidos = intentos_fallidos + 1,
           bloqueado_hasta = case when intentos_fallidos + 1 >= 5 then now() + interval '10 minutes' end
     where id = p.id;
    return query select null::uuid, null::text,
      case when p.intentos_fallidos + 1 >= 5 then 'PIN bloqueado por 10 minutos tras 5 intentos.'
           else format('PIN incorrecto. %s', public.cadencia_intentos(5 - (p.intentos_fallidos + 1))) end;
    return;
  end if;
  update public.personal set intentos_fallidos = 0, bloqueado_hasta = null where id = p.id;
  return query select p.id, p.nombre, null::text;
end;
$$;
