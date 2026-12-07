-- Pausar una cuenta: que deje de operar, sin borrar nada.
--
-- El botón "Desactivar" de /plataforma ya existía, y apagaba el lado del
-- cliente: la página del local deja de abrir, las carteras dejan de
-- actualizarse y no se generan cobros. Pero el dueño seguía entrando a su
-- panel y sellando como si nada, así que como palanca de cobro no servía:
-- lo decía hasta el texto de ayuda de esa pantalla.
--
-- Esto cierra lo que faltaba. Con la cuenta en pausa no se puede sellar, no
-- se puede canjear y no se puede inscribir gente nueva. Todo lo demás sigue
-- en pie: entra a su panel, ve sus clientes, sus números y su historial. No
-- se borra una sola fila, y al reactivar sigue exactamente donde estaba.
--
-- Se revisa en la base y no en la pantalla a propósito: una pantalla se
-- esquiva, una función no.
--
-- Las tres funciones van completas y tal como estaban, con dos líneas
-- añadidas cada una. Se sacaron de la base para no perder nada al tocarlas.

CREATE OR REPLACE FUNCTION public.registrar_visita(p_cliente uuid, p_gasto numeric DEFAULT NULL::numeric, p_ticket text DEFAULT NULL::text, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  c public.clientes;
  n public.negocios;
  l jsonb; r jsonb;
  v_quien record;
  v_hoy int;
  v_ganado int;
  v_tope int;
  v_cap boolean := false;
  v_ticket text := nullif(trim(coalesce(p_ticket, '')), '');
  v_id uuid;
  v_suc uuid;
  v_regla text;
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then raise exception 'Cliente no encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = c.negocio_id;
  -- Cuenta en pausa: se mira aquí y no solo en la pantalla, porque lo que
  -- detiene de verdad un negocio es que la base diga que no.
  if not n.activo then
    return jsonb_build_object('ok', false, 'motivo', 'Esta cuenta está en pausa. Escríbenos para reactivarla; no se ha borrado nada.');
  end if;

  if not public.cadencia_es_miembro(n.id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;
  l := n.lealtad; r := n.reglas;

  -- En qué sucursal pasa esto, y si ahí pueden atender a esta persona. La
  -- regla la elige el dueño: una cadena propia dirá que cualquiera atiende a
  -- cualquiera; una franquicia con dueños distintos, que no.
  v_suc := public.cadencia_sucursal_de(v_quien.personal_id);
  v_regla := coalesce(n.config->'sucursal'->>'sellar', 'todas');
  if v_regla = 'propias' and v_suc is not null and c.sucursal_id is not null and c.sucursal_id <> v_suc then
    return jsonb_build_object('ok', false, 'motivo',
      format('Esa tarjeta es de %s. Aquí no se le puede sellar.',
             coalesce((select nombre from public.sucursales where id = c.sucursal_id), 'otra sucursal')));
  end if;

  select count(*) into v_hoy from public.visitas v
   where v.cliente_id = c.id and v.paquete_cliente_id is null and v.deshecha_en is null
     and (v.en at time zone n.zona_horaria)::date = (now() at time zone n.zona_horaria)::date;
  if v_hoy >= coalesce((r->>'maxVisitasDia')::int, 1) then
    return jsonb_build_object('ok', false, 'motivo', 'Ya sumó su visita de hoy.');
  end if;
  if r->>'ticket' = 'obligatorio' and v_ticket is null then
    return jsonb_build_object('ok', false, 'motivo', 'Escribe el número de ticket.');
  end if;
  if v_ticket is not null and coalesce((r->>'ticketUnico')::boolean, true) and exists (
       select 1 from public.visitas v where v.negocio_id = n.id and v.deshecha_en is null and lower(v.ticket) = lower(v_ticket)) then
    return jsonb_build_object('ok', false, 'motivo', format('El ticket %s ya se usó.', v_ticket));
  end if;
  if public.cadencia_requiere_monto(l, r) and p_gasto is null then
    return jsonb_build_object('ok', false, 'motivo', 'Escribe cuánto gastó.');
  end if;
  if p_gasto is not null and coalesce((r->>'montoMinimo')::numeric, 0) > 0 and p_gasto < (r->>'montoMinimo')::numeric then
    return jsonb_build_object('ok', false, 'motivo', format('La compra mínima para sumar es de $%s.', r->>'montoMinimo'));
  end if;
  if p_gasto is not null and coalesce((r->>'montoMaximo')::numeric, 0) > 0 and p_gasto > (r->>'montoMaximo')::numeric then
    return jsonb_build_object('ok', false, 'motivo', format('El monto pasa del tope de $%s. Revísalo con el encargado.', r->>'montoMaximo'));
  end if;

  v_ganado := public.cadencia_ganancia(l, p_gasto);
  v_tope := coalesce((r->>'topeGananciaVisita')::int, 0);
  if l->>'mecanica' in ('puntos', 'cashback') and v_tope > 0 and v_ganado > v_tope then
    v_ganado := v_tope; v_cap := true;
  end if;
  if v_ganado <= 0 then
    return jsonb_build_object('ok', false, 'motivo', 'Este monto no alcanza para sumar.');
  end if;

  insert into public.visitas (negocio_id, cliente_id, gasto, ganado, personal_id, personal_nombre, ticket, sucursal_id)
  values (n.id, c.id, p_gasto, v_ganado, v_quien.personal_id, v_quien.nombre, v_ticket, v_suc)
  returning id into v_id;

  -- Dónde lo atendieron la primera vez. Solo se escribe una vez: después ya
  -- es un dato del cliente, no del día.
  if c.sucursal_id is null and v_suc is not null then
    update public.clientes set sucursal_id = v_suc where id = c.id;
  end if;

  if l->>'mecanica' = 'cashback' then
    update public.clientes set saldo_centavos = saldo_centavos + v_ganado where id = c.id returning * into c;
  else
    update public.clientes set saldo = saldo + v_ganado where id = c.id returning * into c;
  end if;

  return jsonb_build_object('ok', true, 'visita_id', v_id, 'ganado', v_ganado, 'tope', v_cap,
                            'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos, 'atendio', v_quien.nombre);
end;
$function$;


CREATE OR REPLACE FUNCTION public.canjear(p_cliente uuid, p_cantidad integer DEFAULT NULL::integer, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text, p_premio integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  c public.clientes; n public.negocios; l jsonb; v_quien record;
  v_usar int; v_desc text; v_puntos int; v_centavos int; v_antes int[]; v_suc uuid;
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then raise exception 'Cliente no encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = c.negocio_id;
  -- Cuenta en pausa: se mira aquí y no solo en la pantalla, porque lo que
  -- detiene de verdad un negocio es que la base diga que no.
  if not n.activo then
    return jsonb_build_object('ok', false, 'motivo', 'Esta cuenta está en pausa. Escríbenos para reactivarla; no se ha borrado nada.');
  end if;

  if not public.cadencia_es_miembro(n.id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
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
    insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, personal_nombre, tipo, tramo, sucursal_id)
    values (n.id, c.id, v_desc, 0, v_quien.nombre, 'tramo', p_premio, public.cadencia_sucursal_de(v_quien.personal_id));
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

  -- Qué sucursal regaló el premio. Es la pregunta que llega cuando alguien
  -- junta en un local y canjea en otro.
  insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, centavos, personal_nombre, tramos_previos, sucursal_id)
  values (n.id, c.id, v_desc, v_puntos, v_centavos, v_quien.nombre, v_antes, public.cadencia_sucursal_de(v_quien.personal_id));
  return jsonb_build_object('ok', true, 'descripcion', v_desc, 'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos);
end;
$function$;


CREATE OR REPLACE FUNCTION public.unirse(p_slug text, p_nombre text, p_telefono text, p_cumple text, p_acepta boolean, p_sucursal text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare n public.negocios; c public.clientes; v_tel text; v_codigo text; v_suc uuid;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  -- Cuenta en pausa: se mira aquí y no solo en la pantalla, porque lo que
  -- detiene de verdad un negocio es que la base diga que no.
  if not n.activo then
    return jsonb_build_object('ok', false, 'motivo', 'Este negocio no está recibiendo registros por ahora.');
  end if;

  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  v_tel := public.cadencia_tel(p_telefono, public.cadencia_lada(n));
  -- Freno contra registros masivos (ver public.cadencia_limite).
  if not public.cadencia_limite('unirse:' || n.id::text || ':' || public.cadencia_ip(), 60, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'Hubo demasiados registros desde esta conexión. Pídele ayuda a quien te atiende.');
  end if;
  if not public.cadencia_limite('unirse-negocio:' || n.id::text, 300, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'El sistema está recibiendo demasiados registros. Intenta en un rato.');
  end if;
  if not coalesce(p_acepta, false) then return jsonb_build_object('ok', false, 'motivo', 'Necesitamos tu permiso para guardar tu tarjeta.'); end if;
  if exists (select 1 from public.clientes where negocio_id = n.id and telefono = v_tel) then
    return jsonb_build_object('ok', false, 'existe', true);
  end if;

  -- El stand del que vino, si el enlace lo traía y es de este negocio. Una
  -- clave inventada no inventa sucursal: se queda sin ella, como antes.
  if nullif(trim(coalesce(p_sucursal, '')), '') is not null then
    select id into v_suc from public.sucursales
     where negocio_id = n.id and clave = lower(trim(p_sucursal)) and activa;
  end if;

  loop
    v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from public.clientes where negocio_id = n.id and codigo = v_codigo);
  end loop;
  insert into public.clientes (negocio_id, codigo, nombre, telefono, cumple, acepta_privacidad, sucursal_id)
  values (n.id, v_codigo, trim(p_nombre), v_tel, p_cumple, true, v_suc)
  returning * into c;
  insert into public.toques (negocio_id, boton) values (n.id, 'unirme');
  return jsonb_build_object('ok', true, 'token', public.cadencia_nueva_sesion(c.id));
end;
$function$;
