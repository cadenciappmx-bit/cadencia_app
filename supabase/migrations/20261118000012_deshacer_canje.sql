-- Deshacer un canje.
--
-- Hasta ahora solo se podían deshacer visitas. Un canje mal hecho —el premio
-- que no era, el cliente equivocado— dejaba al cliente sin sus sellos y sin
-- forma de recuperarlos. Va con PIN, con la misma ventana de minutos que las
-- visitas y queda registrado quién lo deshizo.

alter table public.canjes
  add column if not exists deshecha_en  timestamptz,
  add column if not exists deshecha_por text;

-- `canjear` ahora anota siempre cuántas unidades consumió, no solo en puntos:
-- sin ese dato no se puede devolver lo correcto.
create or replace function public.canjear(p_cliente uuid, p_cantidad integer DEFAULT NULL::integer, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  c public.clientes; n public.negocios; l jsonb; v_quien record;
  v_usar int; v_desc text; v_puntos int; v_centavos int;
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then raise exception 'Cliente no encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = c.negocio_id;
  if not public.cadencia_es_miembro(n.id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;
  l := n.lealtad;

  if l->>'mecanica' = 'cashback' then
    if c.saldo_centavos <= 0 or c.saldo_centavos < coalesce((l->>'minSaldoUsoCentavos')::int, 0) then
      return jsonb_build_object('ok', false, 'motivo', 'Todavía no le alcanza para usar su saldo.');
    end if;
    v_usar := least(c.saldo_centavos, greatest(coalesce((l->>'minSaldoUsoCentavos')::int, 0), coalesce(p_cantidad, c.saldo_centavos)));
    update public.clientes set saldo_centavos = saldo_centavos - v_usar where id = c.id returning * into c;
    v_desc := format('Saldo usado: $%s', to_char(v_usar / 100.0, 'FM999990.00'));
    v_centavos := v_usar;
  elsif l->>'mecanica' = 'puntos' and l->>'canje' = 'descuento' then
    if c.saldo <= 0 or c.saldo < coalesce((l->>'minPuntosCanje')::int, 0) then
      return jsonb_build_object('ok', false, 'motivo', 'Todavía no le alcanzan los puntos.');
    end if;
    v_usar := least(c.saldo, greatest(coalesce((l->>'minPuntosCanje')::int, 0), coalesce(p_cantidad, c.saldo)));
    update public.clientes set saldo = saldo - v_usar where id = c.id returning * into c;
    v_puntos := v_usar;
    v_centavos := v_usar * coalesce((l->>'valorPuntoCentavos')::int, 0);
    v_desc := format('Descuento de $%s', to_char(v_centavos / 100.0, 'FM999990.00'));
  else
    if c.saldo < (l->>'goal')::int then
      return jsonb_build_object('ok', false, 'motivo', 'Todavía no completa su tarjeta.');
    end if;
    update public.clientes set saldo = saldo - (l->>'goal')::int where id = c.id returning * into c;
    v_desc := l->>'reward';
    v_puntos := (l->>'goal')::int; -- lo consumido, para poder devolverlo al deshacer
  end if;

  insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, centavos, personal_nombre)
  values (n.id, c.id, v_desc, v_puntos, v_centavos, v_quien.nombre);
  return jsonb_build_object('ok', true, 'descripcion', v_desc, 'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos);
end;
$function$;

create or replace function public.deshacer_canje(p_canje uuid, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare k public.canjes; n public.negocios; v_quien record; v_cash boolean; v_devuelto int;
begin
  select * into k from public.canjes where id = p_canje for update;
  if not found or k.deshecha_en is not null then
    return jsonb_build_object('ok', false, 'motivo', 'Ese movimiento ya no existe.');
  end if;
  if k.tipo <> 'canje' then
    return jsonb_build_object('ok', false, 'motivo', 'Los vencimientos no se deshacen desde aquí.');
  end if;
  select * into n from public.negocios where id = k.negocio_id;
  if not public.cadencia_es_miembro(n.id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;
  if now() - k.en > make_interval(mins => coalesce((n.reglas->>'deshacerMinutos')::int, 15)) then
    return jsonb_build_object('ok', false, 'motivo',
      format('Solo se puede deshacer en los primeros %s minutos.', coalesce(n.reglas->>'deshacerMinutos', '15')));
  end if;

  v_cash := n.lealtad->>'mecanica' = 'cashback';
  v_devuelto := coalesce(case when v_cash then k.centavos else k.puntos end, 0);
  update public.canjes set deshecha_en = now(), deshecha_por = v_quien.nombre where id = k.id;
  if v_cash then
    update public.clientes set saldo_centavos = saldo_centavos + v_devuelto where id = k.cliente_id;
  else
    update public.clientes set saldo = saldo + v_devuelto where id = k.cliente_id;
  end if;

  return jsonb_build_object('ok', true, 'devuelto', v_devuelto, 'atendio', v_quien.nombre);
end;
$$;

revoke execute on function public.deshacer_canje(uuid, uuid, text) from public, anon;
grant execute on function public.deshacer_canje(uuid, uuid, text) to authenticated;
