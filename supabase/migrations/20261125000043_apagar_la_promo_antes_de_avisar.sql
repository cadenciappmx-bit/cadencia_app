-- La promo vencida se apagaba *después* de avisarle al teléfono.
--
-- El orden importa y estaba al revés. Cuando se vence una promo, la red de la
-- hora hacía esto:
--
--   1. le avisa al iPhone que venga por el pase,
--   2. y después apaga la promo en la base.
--
-- Entre el paso 1 y el 2 pasan uno o dos segundos. Si el teléfono contesta
-- rápido —y contestan rápido: se ha medido en dos y en tres segundos—, llega
-- cuando la promo todavía está puesta. Pregunta con la fecha del pase que ya
-- tiene, esa fecha no se ha movido todavía, le contestamos 304 "no cambió
-- nada", y se queda con la promo vencida escrita en la tarjeta hasta la hora
-- siguiente.
--
-- Pasó de verdad el 25 de noviembre: la promo de una clienta venció a las
-- 05:57, la red la recogió a las 06:17:04, la apagó a las 06:17:05 y su
-- teléfono llegó a las 06:17:07. Se salvó por dos segundos.
--
-- El arreglo es decir cuáles vienen por una promo vencida, para que la app las
-- apague antes de tocar la puerta y no después. La función solo agrega ese
-- dato; quien cambia el orden es `src/app/api/cron/avisos/route.ts`.

drop function if exists public.tarjetas_pendientes(text, int);

create or replace function public.tarjetas_pendientes(p_clave text, p_cuantas int default 50)
returns table (cliente_id uuid, slug text, codigo text, nombre text, saldo int,
               saldo_centavos int, premios_usados int[], negocio_cambio boolean,
               aviso_vencido boolean)
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_cron_ok(p_clave) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  return query
    select c.id, n.slug, c.codigo, c.nombre, c.saldo, c.saldo_centavos, c.premios_usados,
           (c.carteras_en is null or c.carteras_en < n.actualizado_en) as negocio_cambio,
           (coalesce(c.aviso->>'texto', '') <> ''
            and (c.aviso->>'hasta')::timestamptz <= now()
            and c.aviso->>'limpiado' is null) as aviso_vencido
      from public.clientes c
      join public.negocios n on n.id = c.negocio_id
     where n.activo
       and (
         (c.carteras_en is null or c.carteras_en < c.actualizado_en)
         or (c.carteras_en is null or c.carteras_en < n.actualizado_en)
         or (coalesce(c.aviso->>'texto', '') <> ''
             and (c.aviso->>'hasta')::timestamptz <= now()
             and c.aviso->>'limpiado' is null)
         -- Un iPhone registrado que todavía no ha venido por el pase nuevo.
         -- Haberle avisado no cuenta: cuenta que haya bajado el archivo, que
         -- es lo único que escribe `bajado_en`.
         or exists (
              select 1
                from public.pases_apple p
               where p.cliente_id = c.id
                 and greatest(c.actualizado_en, n.actualizado_en) > now() - interval '3 days'
                 and (p.bajado_en is null
                      or p.bajado_en < greatest(c.actualizado_en, n.actualizado_en))
            )
       )
     order by greatest(c.actualizado_en, n.actualizado_en)
     limit greatest(1, least(coalesce(p_cuantas, 50), 200));
end;
$$;
revoke execute on function public.tarjetas_pendientes(text, int) from public;
grant execute on function public.tarjetas_pendientes(text, int) to anon, authenticated;
