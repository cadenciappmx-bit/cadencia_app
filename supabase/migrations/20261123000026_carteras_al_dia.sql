-- Una red para toda esta familia de fallas.
--
-- El patrón se repitió tres veces hoy: algo cambia en la base, la tarjeta
-- guardada en el celular debería cambiar, y nadie va a avisarle. Cada vez lo
-- arreglamos en el lugar donde faltaba. Eso no escala: el día que alguien
-- agregue una pantalla nueva que toque el saldo, va a volver a pasar.
--
-- Y hay un caso que ningún parche de esos cubre: el vencimiento de saldos lo
-- corre pg_cron de madrugada, dentro de la base. Ahí no hay navegador que
-- avise a nadie. Al cliente se le vence el saldo y su tarjeta sigue enseñando
-- los sellos de antes hasta que vuelva al local.
--
-- La red: cada cliente lleva cuándo se le avisó por última vez a su cartera.
-- Si su tarjeta cambió después de eso, está pendiente, y la limpieza de la
-- hora lo recoge. No importa quién lo cambió ni desde dónde.

alter table public.clientes add column if not exists carteras_en timestamptz;
create index if not exists clientes_carteras_pendientes
  on public.clientes (actualizado_en)
  where carteras_en is null or carteras_en < actualizado_en;

-- Ya le avisamos a su cartera. Lo marca el escáner (con la sesión del dueño)
-- y la limpieza de la hora (con la llave del reloj).
create or replace function public.carteras_al_dia(p_cliente uuid, p_clave text default null)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_negocio uuid;
begin
  select negocio_id into v_negocio from public.clientes where id = p_cliente;
  if not found then return false; end if;
  if not (public.cadencia_cron_ok(p_clave) or public.cadencia_es_miembro(v_negocio)) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  update public.clientes set carteras_en = now() where id = p_cliente;
  return true;
end;
$$;
revoke execute on function public.carteras_al_dia(uuid, text) from public;
grant execute on function public.carteras_al_dia(uuid, text) to anon, authenticated;

-- Las tarjetas que cambiaron y cuya cartera no se enteró. Devuelve lo que hace
-- falta para ponerlas al día y nada más. Solo con la llave del reloj: sin ella
-- no contesta, no es que conteste vacío.
create or replace function public.tarjetas_pendientes(p_clave text, p_cuantas int default 50)
returns table (cliente_id uuid, slug text, codigo text, nombre text, saldo int,
               saldo_centavos int, premios_usados int[])
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_cron_ok(p_clave) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  return query
    select c.id, n.slug, c.codigo, c.nombre, c.saldo, c.saldo_centavos, c.premios_usados
      from public.clientes c
      join public.negocios n on n.id = c.negocio_id
     where n.activo
       and (c.carteras_en is null or c.carteras_en < c.actualizado_en)
     order by c.actualizado_en
     limit greatest(1, least(coalesce(p_cuantas, 50), 200));
end;
$$;
revoke execute on function public.tarjetas_pendientes(text, int) from public;
grant execute on function public.tarjetas_pendientes(text, int) to anon, authenticated;

-- Los iPhones de un cliente, para avisarles. Misma llave, mismo cuidado.
create or replace function public.pases_del_cliente(p_clave text, p_cliente uuid)
returns table (dispositivo text, push_token text)
language sql security definer set search_path = public, extensions as $$
  select p.dispositivo, p.push_token
    from public.pases_apple p
   where public.cadencia_cron_ok(p_clave) and p.cliente_id = p_cliente;
$$;
revoke execute on function public.pases_del_cliente(text, uuid) from public;
grant execute on function public.pases_del_cliente(text, uuid) to anon, authenticated;

-- Para no salir a avisarle a todo el mundo la primera vez: lo de hoy ya está
-- al día (acabamos de empujar sus pases a mano), y de aquí en adelante la red
-- hace su trabajo.
update public.clientes set carteras_en = now() where carteras_en is null;

-- Si el negocio está en pausa, su tarjeta no se murió.
--
-- `pagina_publica` no contesta por un negocio desactivado, y la ruta del pase
-- leía ese silencio como "este pase no es tuyo": 401. Apple, ante un 401, da
-- de baja el pase del teléfono para siempre. O sea que desactivar un negocio
-- un día por falta de pago le rompía la tarjeta a todos sus clientes, sin
-- vuelta atrás. Ahora la ruta puede distinguir y contestar "ahorita no" (503),
-- que Apple sí vuelve a intentar.
create or replace function public.negocio_en_pausa(p_slug text)
returns boolean
language sql security definer set search_path = public, extensions as $$
  select exists (select 1 from public.negocios where slug = lower(p_slug) and not activo);
$$;
revoke execute on function public.negocio_en_pausa(text) from public;
grant execute on function public.negocio_en_pausa(text) to anon, authenticated;
-- Apple avisa cuando un teléfono ya no existe (410): hay que borrar ese
-- registro o se le sigue tocando la puerta a nadie, cada hora, para siempre.
-- El escáner ya lo hacía con la sesión del dueño; la limpieza de la hora no
-- tiene dueño, así que va con la llave del reloj.
create or replace function public.apple_olvidar(p_clave text, p_dispositivos text[])
returns int
language plpgsql security definer set search_path = public, extensions as $$
declare v_cuantos int;
begin
  if not public.cadencia_cron_ok(p_clave) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  delete from public.pases_apple where dispositivo = any(coalesce(p_dispositivos, '{}'));
  get diagnostics v_cuantos = row_count;
  return v_cuantos;
end;
$$;
revoke execute on function public.apple_olvidar(text, text[]) from public;
grant execute on function public.apple_olvidar(text, text[]) to anon, authenticated;
