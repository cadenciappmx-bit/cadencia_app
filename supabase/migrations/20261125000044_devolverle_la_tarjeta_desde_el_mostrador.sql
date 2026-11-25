-- Devolverle la tarjeta a un cliente, desde el mostrador y no desde internet.
--
-- Hasta hoy, quien perdía su tarjeta la recuperaba solo: escribía su celular
-- en "¿Ya tienes tarjeta?" y el sistema le pedía un código de seis dígitos.
-- Como no hay servicio de SMS, ese código se le enseñaba en la pantalla. O
-- sea: cualquiera que supiera el número de un cliente podía escribirlo, leer
-- el código en su propia pantalla y entrar a la tarjeta de esa persona —ver su
-- nombre, su saldo y sus visitas, y enseñar su código para canjear su premio—.
-- Y lo mismo pasaba por "Unirme": si el número ya tenía tarjeta, el alta caía
-- en la misma verificación.
--
-- El camino nuevo no se puede recorrer desde fuera del local. El personal
-- abre al cliente en el panel, pone su PIN, y la pantalla enseña un código QR.
-- El cliente lo escanea con su teléfono y ahí recupera su tarjeta. Quien no
-- está frente al mostrador no tiene cómo pedirlo.
--
-- La entrega dura diez minutos y sirve una sola vez. Una foto de la pantalla
-- del mostrador vale para esos diez minutos y para nadie más: después, nada.

-- ---------------------------------------------------------------------------
-- 1. Las entregas
-- ---------------------------------------------------------------------------

create table if not exists public.entregas_tarjeta (
  codigo_hash text primary key,
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  por         text,                      -- quién la dio, para el registro
  creada_en   timestamptz not null default now(),
  vence_en    timestamptz not null,
  usada_en    timestamptz
);

create index if not exists entregas_tarjeta_cliente on public.entregas_tarjeta (cliente_id);
create index if not exists entregas_tarjeta_vence on public.entregas_tarjeta (vence_en);

-- Sin políticas a propósito: nadie lee ni escribe esta tabla directamente.
-- Solo entran y salen por las dos funciones de abajo, que sí saben quién pide.
alter table public.entregas_tarjeta enable row level security;
revoke all on table public.entregas_tarjeta from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. El personal la crea
-- ---------------------------------------------------------------------------

create or replace function public.entregar_tarjeta(
  p_cliente uuid,
  p_personal uuid default null,
  p_pin text default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  c public.clientes; v_quien record; v_codigo text; v_vence timestamptz;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos a esa persona.'); end if;
  if not public.cadencia_es_miembro(c.negocio_id, array['dueno','gerente']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  -- Y, si quien pide es el encargado de una sucursal, que el cliente sea suyo:
  -- la misma regla con la que ve su lista.
  if not public.cadencia_veo_cliente(p_cliente, c.negocio_id) then
    return jsonb_build_object('ok', false, 'motivo', 'Esa persona no es de tu sucursal.');
  end if;

  -- El PIN, igual que para canjear: devolverle la tarjeta a alguien pesa lo
  -- mismo que entregarle un premio, y tiene que quedar a nombre de quien fue.
  select * into v_quien from public.cadencia_quien_atiende(c.negocio_id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;

  -- Una viva a la vez: pedir otra apaga la anterior. Si el personal se
  -- equivocó de cliente, el QR de hace un minuto deja de servir.
  delete from public.entregas_tarjeta where cliente_id = p_cliente and usada_en is null;

  v_codigo := encode(extensions.gen_random_bytes(16), 'hex');
  v_vence := now() + interval '10 minutes';
  insert into public.entregas_tarjeta (codigo_hash, cliente_id, negocio_id, por, vence_en)
  values (public.cadencia_sha(v_codigo), p_cliente, c.negocio_id, v_quien.nombre, v_vence);

  -- De paso, la limpieza: las viejas no tienen por qué quedarse guardadas.
  delete from public.entregas_tarjeta where vence_en < now() - interval '1 day';

  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'vence', v_vence,
                            'por', v_quien.nombre, 'nombre', split_part(c.nombre, ' ', 1));
end;
$$;
revoke execute on function public.entregar_tarjeta(uuid, uuid, text) from public, anon;
grant execute on function public.entregar_tarjeta(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. El cliente la recoge con su teléfono
-- ---------------------------------------------------------------------------

create or replace function public.recoger_tarjeta(p_slug text, p_codigo text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; e public.entregas_tarjeta; c public.clientes;
begin
  -- El código son 32 letras al azar, así que no se adivina; el freno es por si
  -- alguien decide intentarlo de todas formas.
  if not public.cadencia_limite('entrega:' || public.cadencia_ip(), 20, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos desde esta conexión. Prueba en un rato.');
  end if;

  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;

  select * into e from public.entregas_tarjeta
   where codigo_hash = public.cadencia_sha(coalesce(p_codigo, '')) and negocio_id = n.id
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'Este código ya no sirve. Pídele al personal que te la vuelva a dar.');
  end if;
  if e.usada_en is not null then
    return jsonb_build_object('ok', false, 'motivo', 'Este código ya se usó. Pídele al personal uno nuevo.');
  end if;
  if now() > e.vence_en then
    return jsonb_build_object('ok', false, 'motivo', 'Este código se venció. Pídele al personal uno nuevo.');
  end if;

  update public.entregas_tarjeta set usada_en = now() where codigo_hash = e.codigo_hash;
  select * into c from public.clientes where id = e.cliente_id;

  return jsonb_build_object('ok', true, 'token', public.cadencia_nueva_sesion(c.id),
                            'nombre', split_part(c.nombre, ' ', 1));
end;
$$;
revoke execute on function public.recoger_tarjeta(text, text) from public;
grant execute on function public.recoger_tarjeta(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Cerrar el camino viejo
-- ---------------------------------------------------------------------------
-- El agujero era `pedir_codigo`: cualquiera escribía el número de un cliente y
-- el sistema le enseñaba el código en su propia pantalla. Eso se cierra de dos
-- formas a la vez, porque una sola no basta:
--
--   · El código deja de salir en la respuesta, pase lo que pase en la
--     configuración del negocio. Una casilla que se puede encender por error
--     no es una defensa.
--   · Y nadie de fuera puede llamar a esa función. La que pide un código es la
--     que no debe existir hasta que haya por dónde mandarlo.
--
-- `verificar_codigo` se queda abierta, y no es un descuido: para usarla hace
-- falta un código, y los códigos ahora solo los puede crear el personal con su
-- PIN (`entregar_codigo`, el que ya se usaba desde el escáner). Ese es el
-- camino de respaldo para un teléfono que no puede leer un QR.
--
-- `pedir_codigo` se queda escrita, porque el día que haya SMS o WhatsApp es
-- exactamente lo que hace falta. Volver a abrirla ese día es un `grant`.

create or replace function public.pedir_codigo(p_slug text, p_telefono text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; k public.codigos_verificacion; v_tel text; v_codigo text;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  v_tel := public.cadencia_tel(p_telefono, public.cadencia_lada(n));
  if not public.cadencia_limite('codigo:' || n.id::text || ':' || public.cadencia_ip(), 30, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos desde esta conexión. Prueba en un rato.');
  end if;
  if not public.cadencia_limite('codigo-negocio:' || n.id::text, 200, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'El sistema está recibiendo demasiadas solicitudes. Intenta en un rato.');
  end if;
  select * into c from public.clientes where negocio_id = n.id and telefono = v_tel;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'notfound'); end if;
  select * into k from public.codigos_verificacion where negocio_id = n.id and telefono = v_tel;
  if found and k.bloqueado_hasta is not null and k.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos. Prueba de nuevo en unos minutos.');
  end if;
  if found and now() - k.enviado_en < interval '30 seconds' then
    return jsonb_build_object('ok', false, 'motivo', 'Espera unos segundos para pedir otro código.');
  end if;
  v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
  insert into public.codigos_verificacion (negocio_id, telefono, codigo_hash, enviado_en, vence_en, intentos, bloqueado_hasta)
  values (n.id, v_tel, public.cadencia_sha(n.id::text || ':' || v_codigo), now(), now() + interval '10 minutes', 0, null)
  on conflict (negocio_id, telefono) do update
    set codigo_hash = excluded.codigo_hash, enviado_en = excluded.enviado_en, vence_en = excluded.vence_en,
        intentos = 0, bloqueado_hasta = null;
  -- Sin `codigo_demo`: el código no sale de aquí hasta que haya por dónde
  -- mandárselo a su dueño.
  return jsonb_build_object('ok', true, 'nombre', split_part(c.nombre, ' ', 1),
                            'enmascarado', '•••• ' || right(v_tel, 4));
end;
$$;

revoke execute on function public.pedir_codigo(text, text) from public, anon, authenticated;
-- `verificar_codigo` sigue abierta a propósito: sin un código que solo el
-- personal puede crear, no sirve de nada.
grant execute on function public.verificar_codigo(text, text, text) to anon, authenticated;

-- Y la casilla de "modo prueba" se apaga en los negocios que la tuvieran: ya
-- no hace nada, y dejarla encendida haría creer que sí.
update public.negocios
   set config = config - 'modoDemo'
 where config ? 'modoDemo';
