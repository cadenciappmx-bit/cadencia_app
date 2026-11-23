-- Que por omisión mande el dueño.
--
-- `cadencia_es_miembro` aceptaba dueño o gerente sin que nadie lo dijera, y
-- veintiún funciones la llamaban así, a secas. Mientras no había gerentes eso
-- daba igual. Ahora que los hay, "me olvidé de revisar el rol" dejaría de ser
-- un descuido para convertirse en un agujero.
--
-- Se invierte: por omisión, solo el dueño. Las trece funciones del mostrador
-- —sellar, canjear, deshacer, vender un paquete, entregar un código, avisarle
-- a un cliente— dicen en voz alta que el gerente también. Si mañana alguien
-- agrega una función y olvida el rol, el gerente se queda fuera y se nota;
-- antes habría entrado sin que nadie lo viera.
--
-- Lo que queda solo para el dueño: cambiar el programa, dar de alta personal,
-- la promo general a todos, correr los vencimientos y, por la regla de la
-- tabla, cualquier cambio en Ajustes.

create or replace function public.cadencia_es_miembro(p_negocio uuid, p_roles text[] default array['dueno'])
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.miembros m
    where m.negocio_id = p_negocio and m.user_id = auth.uid() and m.rol = any (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.anotar_aviso_personal(p_cliente uuid, p_google text, p_apple integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_negocio uuid;
begin
  select negocio_id into v_negocio from public.clientes where id = p_cliente;
  if not found or not public.cadencia_es_miembro(v_negocio, array['dueno','gerente']) then return false; end if;
  update public.avisos_personales set google = p_google, apple = coalesce(p_apple, 0)
   where id = (select id from public.avisos_personales where cliente_id = p_cliente order by enviado_en desc limit 1);
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.apple_depurar(p_cliente uuid, p_dispositivos text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare c public.clientes; v_borrados int;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin-cliente'); end if;
  if not public.cadencia_es_miembro(c.negocio_id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  delete from public.pases_apple
   where cliente_id = p_cliente and dispositivo = any(coalesce(p_dispositivos, '{}'));
  get diagnostics v_borrados = row_count;
  return jsonb_build_object('ok', true, 'borrados', v_borrados);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.cambiar_telefono(p_cliente uuid, p_telefono text, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare c public.clientes; v_quien record; v_tel text; n public.negocios;
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos a ese cliente.'); end if;
  if not public.cadencia_es_miembro(c.negocio_id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(c.negocio_id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;

  select * into n from public.negocios where id = c.negocio_id;
  v_tel := public.cadencia_tel(p_telefono, public.cadencia_lada(n));

  if length(v_tel) < 8 then return jsonb_build_object('ok', false, 'motivo', 'Ese número está incompleto.'); end if;
  if v_tel = c.telefono then return jsonb_build_object('ok', false, 'motivo', 'Ese ya es su número.'); end if;
  if exists (select 1 from public.clientes o where o.negocio_id = c.negocio_id and o.telefono = v_tel and o.id <> c.id) then
    return jsonb_build_object('ok', false, 'motivo', 'Otro cliente ya tiene ese número.');
  end if;

  update public.clientes
     set telefono = v_tel,
         telefono_anterior = c.telefono,
         telefono_cambiado_en = now(),
         telefono_cambiado_por = v_quien.nombre
   where id = c.id;

  -- Las sesiones, las llaves de sus pases y los códigos del número viejo
  -- dejan de servir.
  delete from public.sesiones_cliente where cliente_id = c.id;
  delete from public.pases_token where cliente_id = c.id;
  delete from public.pases_apple where cliente_id = c.id;
  delete from public.codigos_verificacion where negocio_id = c.negocio_id and telefono = c.telefono;

  return jsonb_build_object('ok', true, 'telefono_final', right(v_tel, 4), 'atendio', v_quien.nombre);
end;
$function$
;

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
$function$
;

CREATE OR REPLACE FUNCTION public.carteras_al_dia(p_cliente uuid, p_clave text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_negocio uuid; v_aviso jsonb;
begin
  select negocio_id, aviso into v_negocio, v_aviso from public.clientes where id = p_cliente;
  if not found then return false; end if;
  if not (public.cadencia_cron_ok(p_clave) or public.cadencia_es_miembro(v_negocio, array['dueno','gerente'])) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;

  update public.clientes
     set carteras_en = now(),
         aviso = case
           when coalesce(v_aviso->>'texto', '') <> ''
            and (v_aviso->>'hasta')::timestamptz <= now()
            and v_aviso->>'limpiado' is null
           then v_aviso || jsonb_build_object('limpiado', now())
           else aviso
         end
   where id = p_cliente;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.descontar_sesion(p_paquete_cliente uuid, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare pc public.paquetes_cliente; v_quien record;
begin
  select * into pc from public.paquetes_cliente where id = p_paquete_cliente for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Paquete no encontrado.'); end if;
  if not public.cadencia_es_miembro(pc.negocio_id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(pc.negocio_id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;
  if pc.restantes <= 0 then return jsonb_build_object('ok', false, 'motivo', 'El paquete ya no tiene sesiones.'); end if;
  if pc.vence_en < now() then return jsonb_build_object('ok', false, 'motivo', 'El paquete ya venció.'); end if;
  update public.paquetes_cliente set restantes = restantes - 1 where id = pc.id returning * into pc;
  insert into public.visitas (negocio_id, cliente_id, ganado, personal_id, personal_nombre, paquete_cliente_id)
  values (pc.negocio_id, pc.cliente_id, 0, v_quien.personal_id, v_quien.nombre, pc.id);
  return jsonb_build_object('ok', true, 'restantes', pc.restantes);
end;
$function$
;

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
  if not public.cadencia_es_miembro(n.id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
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
$function$
;

CREATE OR REPLACE FUNCTION public.deshacer_visita(p_visita uuid, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v public.visitas;
  n public.negocios;
  v_quien record;
begin
  select * into v from public.visitas where id = p_visita for update;
  if not found or v.deshecha_en is not null then return jsonb_build_object('ok', false, 'motivo', 'Ese movimiento ya no existe.'); end if;
  select * into n from public.negocios where id = v.negocio_id;
  if not public.cadencia_es_miembro(n.id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;
  if now() - v.en > make_interval(mins => coalesce((n.reglas->>'deshacerMinutos')::int, 15)) then
    return jsonb_build_object('ok', false, 'motivo', format('Solo se puede deshacer en los primeros %s minutos.', n.reglas->>'deshacerMinutos'));
  end if;

  update public.visitas set deshecha_en = now(), deshecha_por = v_quien.nombre where id = v.id;
  if v.paquete_cliente_id is not null then
    update public.paquetes_cliente set restantes = least(total, restantes + 1) where id = v.paquete_cliente_id;
  elsif n.lealtad->>'mecanica' = 'cashback' then
    update public.clientes set saldo_centavos = greatest(0, saldo_centavos - v.ganado) where id = v.cliente_id;
  else
    update public.clientes set saldo = greatest(0, saldo - v.ganado) where id = v.cliente_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.entregar_codigo(p_cliente uuid, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare c public.clientes; v_quien record; v_codigo text;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos a ese cliente.'); end if;
  if not public.cadencia_es_miembro(c.negocio_id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(c.negocio_id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;

  v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
  insert into public.codigos_verificacion (negocio_id, telefono, codigo_hash, enviado_en, vence_en, intentos, bloqueado_hasta)
  values (c.negocio_id, c.telefono, public.cadencia_sha(c.negocio_id::text || ':' || v_codigo), now(), now() + interval '15 minutes', 0, null)
  on conflict (negocio_id, telefono) do update
    set codigo_hash = excluded.codigo_hash, enviado_en = excluded.enviado_en, vence_en = excluded.vence_en,
        intentos = 0, bloqueado_hasta = null;

  -- El código viaja solo en esta respuesta; en la base queda únicamente su hash.
  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'minutos', 15,
                            'telefono_final', right(c.telefono, 4), 'atendio', v_quien.nombre);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.enviar_aviso_personal(p_negocio uuid, p_clientes uuid[], p_texto text, p_dias integer DEFAULT 7, p_motivo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_texto text := trim(coalesce(p_texto, ''));
  v_hasta timestamptz;
  v_quien text;
  v_cli uuid;
  v_enviados uuid[] := '{}';
  v_esperando uuid[] := '{}';
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if length(v_texto) < 3 then return jsonb_build_object('ok', false, 'motivo', 'Escribe el aviso.'); end if;
  if length(v_texto) > 180 then return jsonb_build_object('ok', false, 'motivo', 'El aviso es muy largo; déjalo en 180 letras.'); end if;
  if coalesce(array_length(p_clientes, 1), 0) = 0 then return jsonb_build_object('ok', false, 'motivo', 'Elige a quién avisarle.'); end if;
  if array_length(p_clientes, 1) > 200 then return jsonb_build_object('ok', false, 'motivo', 'Son demasiados de un golpe; máximo 200.'); end if;

  v_hasta := now() + make_interval(days => greatest(1, least(coalesce(p_dias, 7), 60)));
  select coalesce(nullif(trim(raw_user_meta_data->>'name'), ''), email) into v_quien from auth.users where id = auth.uid();

  foreach v_cli in array p_clientes loop
    -- Que sea suyo, y que no lo hayan buscado esta semana.
    if not exists (select 1 from public.clientes c where c.id = v_cli and c.negocio_id = p_negocio) then
      continue;
    end if;
    if exists (
      select 1 from public.avisos_personales a
       where a.cliente_id = v_cli and a.enviado_en > now() - interval '7 days'
    ) then
      v_esperando := v_esperando || v_cli;
      continue;
    end if;

    update public.clientes
       set aviso = jsonb_build_object('texto', v_texto, 'hasta', v_hasta, 'enviado', now())
     where id = v_cli;

    insert into public.avisos_personales (negocio_id, cliente_id, texto, hasta, enviado_por, motivo)
    values (p_negocio, v_cli, v_texto, v_hasta, v_quien, nullif(trim(coalesce(p_motivo, '')), ''));

    v_enviados := v_enviados || v_cli;
  end loop;

  return jsonb_build_object('ok', true, 'enviados', to_jsonb(v_enviados), 'esperando', to_jsonb(v_esperando),
                            'hasta', v_hasta);
end;
$function$
;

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
$function$
;

CREATE OR REPLACE FUNCTION public.vender_paquete(p_cliente uuid, p_paquete_id text, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare c public.clientes; n public.negocios; d jsonb; v_quien record; v_id uuid;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found then raise exception 'Cliente no encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = c.negocio_id;
  if not public.cadencia_es_miembro(n.id, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(n.id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;
  select x into d from jsonb_array_elements(n.paquetes) x where x->>'id' = p_paquete_id;
  if d is null then return jsonb_build_object('ok', false, 'motivo', 'Ese paquete ya no existe.'); end if;
  insert into public.paquetes_cliente (negocio_id, cliente_id, paquete_id, nombre, total, restantes, vence_en)
  values (n.id, c.id, p_paquete_id, d->>'name', (d->>'sessions')::int, (d->>'sessions')::int,
          now() + make_interval(days => (d->>'validDays')::int))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'paquete_cliente_id', v_id, 'nombre', d->>'name', 'total', (d->>'sessions')::int);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.verificar_pin(p_negocio uuid, p_personal uuid, p_pin text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v record;
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v from public.cadencia_quien_atiende(p_negocio, p_personal, p_pin);
  if v.error is not null then return jsonb_build_object('ok', false, 'motivo', v.error); end if;
  return jsonb_build_object('ok', true, 'nombre', v.nombre);
end;
$function$
;

-- Leer es de los dos. Lo que cada uno ve ya lo acota su sucursal.
drop policy if exists negocios_leer on public.negocios;
create policy negocios_leer on public.negocios
  for select to authenticated using (public.cadencia_es_miembro(id, array['dueno','gerente']));

drop policy if exists miembros_leer on public.miembros;
create policy miembros_leer on public.miembros
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

drop policy if exists sucursales_leer on public.sucursales;
create policy sucursales_leer on public.sucursales
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

drop policy if exists clientes_leer on public.clientes;
create policy clientes_leer on public.clientes
  for select to authenticated using (
    public.cadencia_es_miembro(negocio_id, array['dueno','gerente'])
    and (
      public.cadencia_mi_sucursal(negocio_id) is null
      or sucursal_id = public.cadencia_mi_sucursal(negocio_id)
      or (public.cadencia_regla_cliente(negocio_id) = 'ambas'
          and public.cadencia_cliente_paso_por(id, public.cadencia_mi_sucursal(negocio_id)))
    )
  );

drop policy if exists visitas_leer on public.visitas;
create policy visitas_leer on public.visitas
  for select to authenticated using (
    public.cadencia_es_miembro(negocio_id, array['dueno','gerente'])
    and (public.cadencia_mi_sucursal(negocio_id) is null or sucursal_id = public.cadencia_mi_sucursal(negocio_id))
  );

drop policy if exists canjes_leer on public.canjes;
create policy canjes_leer on public.canjes
  for select to authenticated using (
    public.cadencia_es_miembro(negocio_id, array['dueno','gerente'])
    and (public.cadencia_mi_sucursal(negocio_id) is null or sucursal_id = public.cadencia_mi_sucursal(negocio_id))
  );

drop policy if exists personal_leer on public.personal;
create policy personal_leer on public.personal
  for select to authenticated using (
    public.cadencia_es_miembro(negocio_id, array['dueno','gerente'])
    and (public.cadencia_mi_sucursal(negocio_id) is null or sucursal_id is null or sucursal_id = public.cadencia_mi_sucursal(negocio_id))
  );
