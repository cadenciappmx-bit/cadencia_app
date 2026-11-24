-- El pase no se enteraba de que el negocio cambió de color.
--
-- Qué pasaba, exactamente:
--
--   1. El dueño cambia el color en Ajustes. Se guarda bien en la base.
--   2. La app manda el aviso a los iPhones: "vengan por el pase nuevo".
--   3. El iPhone despierta y pregunta, con un `If-Modified-Since` que lleva la
--      fecha del pase que ya tiene.
--   4. El servidor compara contra `apple_tarjeta`, que devolvía como fecha de
--      cambio la del **cliente** (o la del último aviso enviado). Cambiar el
--      color no mueve ninguna de las dos.
--   5. El servidor contesta 304 "no cambió nada". El iPhone se queda con el
--      pase viejo. Para siempre.
--
-- Por eso cambiar la mecánica sí llegaba (convertir saldos toca a cada
-- cliente) y cambiar el color no llegaba nunca: nada en la fila del cliente
-- se movía.
--
-- El arreglo: el negocio también lleva cuándo cambió, y la fecha del pase es
-- la más reciente de las dos. Y la red de la hora —que solo miraba a los
-- clientes— ahora también recoge las tarjetas cuyo negocio cambió.

-- ---------------------------------------------------------------------------
-- 1. El negocio lleva cuándo cambió lo que se ve en la tarjeta
-- ---------------------------------------------------------------------------

alter table public.negocios add column if not exists actualizado_en timestamptz not null default now();

-- Solo lo que de verdad sale en el pase. Si moviera la fecha con cualquier
-- cambio, editar el menú despertaría todos los teléfonos del local, y con
-- cinco mil clientes eso tapa la red de la hora durante días.
--
-- Esta lista es hermana de `huellaTarjeta` en src/lib/huella-tarjeta.ts, que
-- hace la misma pregunta del lado de la app. Si crece una, crece la otra.
-- (El `aviso` no está: las promos ya tienen su propia fecha, `enviado`.)
create or replace function public.cadencia_negocio_tocado()
returns trigger
language plpgsql as $$
begin
  if (new.nombre, new.lealtad,
      new.config->'brand', new.config->'avisoFijo', new.config->'textoCerca',
      new.config->'coords', new.config->'address', new.config->'phoneWhatsApp',
      new.config->'hours')
     is distinct from
     (old.nombre, old.lealtad,
      old.config->'brand', old.config->'avisoFijo', old.config->'textoCerca',
      old.config->'coords', old.config->'address', old.config->'phoneWhatsApp',
      old.config->'hours')
  then
    new.actualizado_en := now();
  end if;
  return new;
end;
$$;

drop trigger if exists negocios_actualizado_en on public.negocios;
create trigger negocios_actualizado_en
  before update on public.negocios
  for each row execute function public.cadencia_negocio_tocado();

-- ---------------------------------------------------------------------------
-- 2. La fecha del pase es la más reciente de las dos
-- ---------------------------------------------------------------------------
-- Partiendo de la versión viva, no de la migración original.

create or replace function public.apple_tarjeta(p_token text, p_serial text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record; c public.clientes; n public.negocios; v_cambio timestamptz;
begin
  select * into v from public.cadencia_pase_cliente(p_token, p_serial);
  if not found then return null; end if;
  select * into c from public.clientes where id = v.cliente_id;
  select * into n from public.negocios where id = v.negocio_id;

  insert into public.pases_token (token_hash, cliente_id)
  values (public.cadencia_sha(p_token), c.id)
  on conflict (token_hash) do update set usado_en = now();

  -- Lo que se ve en el pase cambia por tres caminos: el cliente (un sello),
  -- el negocio (el color, el premio, el logo) y la promo que se envió. La
  -- fecha que mandamos tiene que ser la más nueva de las tres, o el iPhone
  -- pregunta, le decimos "nada cambió" y se queda con lo de antes.
  v_cambio := greatest(
    c.actualizado_en,
    n.actualizado_en,
    coalesce((n.config->'aviso'->>'enviado')::timestamptz, c.actualizado_en)
  );

  return jsonb_build_object('id', c.id, 'negocio_id', c.negocio_id, 'codigo', c.codigo, 'nombre', c.nombre,
                            'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos, 'actualizado_en', v_cambio,
                            'premios_usados', to_jsonb(c.premios_usados), 'aviso', c.aviso);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. La red de la hora también recoge lo que cambió en el negocio
-- ---------------------------------------------------------------------------
-- Dice además *por qué* está pendiente: si fue el negocio, hay que tocar
-- también el programa de Google, donde viven los colores. Si fue solo el
-- saldo, con la tarjeta basta.

drop function if exists public.tarjetas_pendientes(text, int);

create or replace function public.tarjetas_pendientes(p_clave text, p_cuantas int default 50)
returns table (cliente_id uuid, slug text, codigo text, nombre text, saldo int,
               saldo_centavos int, premios_usados int[], negocio_cambio boolean)
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_cron_ok(p_clave) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  return query
    select c.id, n.slug, c.codigo, c.nombre, c.saldo, c.saldo_centavos, c.premios_usados,
           (c.carteras_en is null or c.carteras_en < n.actualizado_en) as negocio_cambio
      from public.clientes c
      join public.negocios n on n.id = c.negocio_id
     where n.activo
       and (
         (c.carteras_en is null or c.carteras_en < c.actualizado_en)
         or (c.carteras_en is null or c.carteras_en < n.actualizado_en)
         or (coalesce(c.aviso->>'texto', '') <> ''
             and (c.aviso->>'hasta')::timestamptz <= now()
             and c.aviso->>'limpiado' is null)
       )
     order by greatest(c.actualizado_en, n.actualizado_en)
     limit greatest(1, least(coalesce(p_cuantas, 50), 200));
end;
$$;
revoke execute on function public.tarjetas_pendientes(text, int) from public;
grant execute on function public.tarjetas_pendientes(text, int) to anon, authenticated;

-- Las tarjetas que ya están en la calle con un color viejo quedan pendientes
-- a propósito: la red de la hora las va a recoger. Es justo lo que no pasó
-- cuando el dueño cambió el color de CENPOD.
update public.negocios set actualizado_en = now();
