-- Varias recompensas en la misma tarjeta: "a la tercera un descuento, a la
-- sexta el premio". Los premios de en medio no gastan sellos —si los gastaran,
-- nadie llegaría a la meta—; se entregan una vez por tarjeta y se reinician
-- cuando la tarjeta se cierra.
--
-- Los premios viven en el programa del negocio (lealtad.premios), así:
--   [{"en": 3, "que": "20% de descuento"}, {"en": 5, "que": "Un café gratis"}]

alter table public.clientes add column if not exists premios_usados int[] not null default '{}';
alter table public.canjes   add column if not exists tramo int;
alter table public.canjes   add column if not exists tramos_previos int[];

alter table public.canjes drop constraint if exists canjes_tipo_check;
alter table public.canjes add constraint canjes_tipo_check check (tipo in ('canje', 'vencimiento', 'tramo'));

CREATE OR REPLACE FUNCTION public.canjear(p_cliente uuid, p_cantidad integer DEFAULT NULL::integer, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text, p_premio integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  c public.clientes; n public.negocios; l jsonb; v_quien record;
  v_usar int; v_desc text; v_puntos int; v_centavos int; v_antes int[];
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then raise exception 'Cliente no encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = c.negocio_id;
  if not public.cadencia_es_miembro(n.id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;
  l := n.lealtad;

  -- Premio de tramo ("a la tercera visita, un descuento"): se entrega una vez
  -- por tarjeta y NO gasta sellos, porque si los gastara nadie llegaría a la
  -- meta. Lo que se guarda es que ya se dio.
  if p_premio is not null then
    select t->>'que' into v_desc
      from jsonb_array_elements(coalesce(l->'premios', '[]'::jsonb)) t
     where (t->>'en')::int = p_premio;
    if v_desc is null then
      return jsonb_build_object('ok', false, 'motivo', 'Ese premio no está en tu programa.');
    end if;
    if c.saldo < p_premio then
      return jsonb_build_object('ok', false, 'motivo', 'Todavía no llega a esa visita.');
    end if;
    if p_premio = any(c.premios_usados) then
      return jsonb_build_object('ok', false, 'motivo', 'Ese premio ya se lo diste en esta tarjeta.');
    end if;

    update public.clientes set premios_usados = array_append(premios_usados, p_premio)
     where id = c.id returning * into c;
    insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, personal_nombre, tipo, tramo)
    values (n.id, c.id, v_desc, 0, v_quien.nombre, 'tramo', p_premio);
    return jsonb_build_object('ok', true, 'descripcion', v_desc, 'tramo', p_premio,
                              'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos);
  end if;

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
    -- Al cerrar la tarjeta se reinician los premios de tramo: la siguiente
    -- vuelta empieza limpia. Se guarda cuáles iban, por si se deshace.
    v_antes := c.premios_usados;
    update public.clientes set saldo = saldo - (l->>'goal')::int, premios_usados = '{}'
     where id = c.id returning * into c;
    v_desc := l->>'reward';
    v_puntos := (l->>'goal')::int; -- lo consumido, para poder devolverlo al deshacer
  end if;

  insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, centavos, personal_nombre, tramos_previos)
  values (n.id, c.id, v_desc, v_puntos, v_centavos, v_quien.nombre, v_antes);
  return jsonb_build_object('ok', true, 'descripcion', v_desc, 'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos);
end;
$function$;

CREATE OR REPLACE FUNCTION public.deshacer_canje(p_canje uuid, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare k public.canjes; n public.negocios; v_quien record; v_cash boolean; v_devuelto int;
begin
  select * into k from public.canjes where id = p_canje for update;
  if not found or k.deshecha_en is not null then
    return jsonb_build_object('ok', false, 'motivo', 'Ese movimiento ya no existe.');
  end if;
  if k.tipo not in ('canje', 'tramo') then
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

  -- Un premio de tramo no gastó saldo: lo que se deshace es la marca de que
  -- ya se había dado.
  if k.tipo = 'tramo' then
    update public.canjes set deshecha_en = now(), deshecha_por = v_quien.nombre where id = k.id;
    update public.clientes set premios_usados = array_remove(premios_usados, k.tramo) where id = k.cliente_id;
    return jsonb_build_object('ok', true, 'devuelto', 0, 'atendio', v_quien.nombre);
  end if;

  v_cash := n.lealtad->>'mecanica' = 'cashback';
  v_devuelto := coalesce(case when v_cash then k.centavos else k.puntos end, 0);
  update public.canjes set deshecha_en = now(), deshecha_por = v_quien.nombre where id = k.id;
  if v_cash then
    update public.clientes set saldo_centavos = saldo_centavos + v_devuelto where id = k.cliente_id;
  else
    -- Vuelven el saldo y los premios de tramo que se habían reiniciado.
    update public.clientes
       set saldo = saldo + v_devuelto,
           premios_usados = coalesce(k.tramos_previos, premios_usados)
     where id = k.cliente_id;
  end if;

  return jsonb_build_object('ok', true, 'devuelto', v_devuelto, 'atendio', v_quien.nombre);
end;
$function$;

-- La firma cambió (un parámetro más), así que la vieja se queda sin permisos
-- y se retira para que nadie la llame por error.
drop function if exists public.canjear(uuid, int, uuid, text);
revoke execute on function public.canjear(uuid, int, uuid, text, int) from public, anon;
grant execute on function public.canjear(uuid, int, uuid, text, int) to authenticated;


-- La tarjeta del cliente ahora también dice qué premios del camino ya le
-- dieron: lo necesitan el pase de la cartera y su página para marcarlos.
CREATE OR REPLACE FUNCTION public.mi_tarjeta(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.sesiones_cliente; c public.clientes; v record;
begin
  select * into s from public.sesiones_cliente where token_hash = public.cadencia_sha(coalesce(p_token, ''));
  if not found then return null; end if;
  update public.sesiones_cliente set ultima_en = now() where token_hash = s.token_hash;
  select * into c from public.clientes where id = s.cliente_id;
  select * into v from public.cadencia_vencimiento(c.id);
  return jsonb_build_object(
    'cliente', jsonb_build_object('id', c.id, 'negocio_id', c.negocio_id, 'codigo', c.codigo, 'nombre', c.nombre,
                                  'telefono_final', right(c.telefono, 4), 'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos,
                                  'premios_usados', to_jsonb(c.premios_usados)),
    'vence', case when v.proximo_en is not null then jsonb_build_object('monto', v.proximo_monto, 'en', v.proximo_en) end,
    'visitas', coalesce((select jsonb_agg(jsonb_build_object('en', x.en, 'ganado', x.ganado, 'paquete', x.paquete_cliente_id is not null) order by x.en desc)
                           from (select * from public.visitas where cliente_id = c.id and deshecha_en is null order by en desc limit 5) x), '[]'::jsonb),
    'paquetes', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'total', p.total, 'restantes', p.restantes, 'vence_en', p.vence_en) order by p.vence_en)
                            from public.paquetes_cliente p where p.cliente_id = c.id and p.restantes > 0 and p.vence_en > now()), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.apple_tarjeta(p_token text, p_serial text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v record; c public.clientes; n public.negocios; v_cambio timestamptz;
begin
  select * into v from public.cadencia_pase_cliente(p_token, p_serial);
  if not found then return null; end if;
  select * into c from public.clientes where id = v.cliente_id;
  select * into n from public.negocios where id = v.negocio_id;

  v_cambio := greatest(c.actualizado_en, coalesce((n.config->'aviso'->>'enviado')::timestamptz, c.actualizado_en));

  return jsonb_build_object('id', c.id, 'negocio_id', c.negocio_id, 'codigo', c.codigo, 'nombre', c.nombre,
                            'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos, 'actualizado_en', v_cambio,
                            'premios_usados', to_jsonb(c.premios_usados));
end;
$function$;
