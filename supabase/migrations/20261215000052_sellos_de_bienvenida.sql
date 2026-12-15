-- La tarjeta puede nacer con sellos puestos.
--
-- Cuesta más empezar de cero que seguir: una tarjeta que nace en 2 de 12 se
-- siente empezada, y el cliente vuelve. El negocio decide cuántos regala —uno,
-- dos, tres— y a partir de ese momento cada tarjeta nueva nace así.
--
-- Tres cosas que esta función cuida, porque son justo las que romperían algo:
--
--   1. Solo alcanza a quien se inscribe DESPUÉS. A nadie que ya tenga tarjeta
--      se le toca el saldo; esto vive en `unirse` y en ningún otro lado, así
--      que no hay manera de que le llegue a los de antes.
--   2. Nunca llega a la meta. Con el regalo igual a la meta, alguien se
--      inscribiría con el premio ya ganado. El tope es un sello menos.
--   3. Solo en mecánicas de sellos. En puntos o en cashback un regalo de
--      bienvenida sería dinero, y eso es otra decisión.
--
-- No se registra como visita a propósito: nadie vino. Los reportes del dueño
-- y el promedio de cada empleado siguen contando lo que de verdad pasó. El
-- vencimiento ya sabía tratar un saldo sin visita que lo explique —lo fecha
-- con la inscripción—, así que los sellos de regalo caducan como los demás.

create or replace function public.cadencia_bienvenida(p_lealtad jsonb)
returns int
language sql immutable as $$
  select case
    when coalesce(p_lealtad->>'mecanica', '') not in ('sellos', 'paquetes') then 0
    -- El valor viene de la pantalla de ajustes, pero esto no se fía: cualquier
    -- cosa que no sea un entero cuenta como cero.
    when coalesce(p_lealtad->>'sellosBienvenida', '') !~ '^[0-9]+$' then 0
    else greatest(0, least(
      (p_lealtad->>'sellosBienvenida')::int,
      greatest(0, coalesce(nullif(p_lealtad->>'goal', '')::int, 0) - 1)))
  end;
$$;

create or replace function public.unirse(p_slug text, p_nombre text, p_telefono text, p_cumple text, p_acepta boolean,
                                         p_sucursal text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; v_tel text; v_codigo text; v_suc uuid;
begin
  select * into n from public.negocios where slug = lower(p_slug);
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
  insert into public.clientes (negocio_id, codigo, nombre, telefono, cumple, acepta_privacidad, sucursal_id, saldo)
  values (n.id, v_codigo, trim(p_nombre), v_tel, p_cumple, true, v_suc, public.cadencia_bienvenida(n.lealtad))
  returning * into c;
  insert into public.toques (negocio_id, boton) values (n.id, 'unirme');
  return jsonb_build_object('ok', true, 'token', public.cadencia_nueva_sesion(c.id));
end;
$$;
revoke execute on function public.unirse(text, text, text, text, boolean, text) from public;
grant execute on function public.unirse(text, text, text, text, boolean, text) to anon, authenticated;

comment on function public.cadencia_bienvenida(jsonb) is
  'Con cuántos sellos nace una tarjeta nueva. Acotado a un sello menos que la meta y solo en mecánicas de sellos.';
