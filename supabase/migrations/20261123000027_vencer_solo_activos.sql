-- A un negocio en pausa no se le vencen los saldos de sus clientes.
--
-- El vencimiento castiga al cliente que no vuelve. Si el negocio está
-- desactivado —por falta de pago, o porque cerró unas semanas— el cliente no
-- puede volver aunque quiera: no hay quién le selle. Dejarle correr el reloj
-- es cobrarle a él una cuenta que no es suya, y además en silencio.
--
-- Y hay un agravante: a un negocio en pausa tampoco se le actualizan las
-- tarjetas guardadas (eso es a propósito), así que el saldo se vaciaba sin
-- que nadie, ni el cliente ni el dueño, se enterara hasta volver a abrir.

create or replace function public.aplicar_vencimientos(p_negocio uuid default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare r record; v_total int := 0; v_vencido int; v_cash boolean;
begin
  if auth.uid() is not null then
    if p_negocio is null or not public.cadencia_es_miembro(p_negocio) then
      raise exception 'Sin permiso.' using errcode = '42501';
    end if;
  end if;
  for r in
    select c.id, c.negocio_id, n.lealtad from public.clientes c join public.negocios n on n.id = c.negocio_id
     where (p_negocio is null or c.negocio_id = p_negocio)
       and n.activo
       and coalesce((n.lealtad->'vence'->>'activo')::boolean, false)
       and (c.saldo > 0 or c.saldo_centavos > 0)
  loop
    select vencido into v_vencido from public.cadencia_vencimiento(r.id);
    if v_vencido > 0 then
      v_cash := r.lealtad->>'mecanica' = 'cashback';
      if v_cash then
        update public.clientes set saldo_centavos = greatest(0, saldo_centavos - v_vencido) where id = r.id;
      else
        update public.clientes set saldo = greatest(0, saldo - v_vencido) where id = r.id;
      end if;
      insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, centavos, tipo)
      values (r.negocio_id, r.id,
              case when v_cash then format('Vencieron $%s', to_char(v_vencido / 100.0, 'FM999990.00'))
                   else format('Vencieron %s', v_vencido) end,
              case when v_cash then null else v_vencido end,
              case when v_cash then v_vencido end,
              'vencimiento');
      v_total := v_total + 1;
    end if;
  end loop;
  return v_total;
end;
$$;
