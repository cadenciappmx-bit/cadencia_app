-- El aviso se mandaba una vez, y si el teléfono no estaba, se perdía.
--
-- Qué pasaba, con nombre y hora. El 25 de noviembre a la 01:05:59 se le mandó
-- un aviso personal a una clienta de CENPOD. Apple contestó 200 —el aviso
-- salió— y en la base quedó escrito `apple: 1`. Su pase, sin embargo, se quedó
-- con `bajado_en` a la 01:04:12: el iPhone nunca volvió por la versión nueva.
--
-- Son dos fallas, una encima de la otra:
--
--   1. El aviso a Apple iba con `apns-expiration: 0`. Un cero ahí no quiere
--      decir "sin vencimiento", quiere decir *un intento y si no se puede, se
--      tira*. A la una de la mañana el teléfono está apagado, sin señal o
--      ahorrando batería, y el aviso se perdía para siempre. Eso se arregla en
--      la app (src/lib/wallet/apple-push.ts), no aquí.
--
--   2. Aun así tendría que haberlo recogido la red de la hora. No lo hizo: al
--      mandar el aviso, la app marca la tarjeta como atendida
--      (`carteras_al_dia`), y esa marca dice "ya le avisamos", no "ya vino".
--      Como la tarjeta dejaba de estar pendiente, nadie volvía a intentarlo.
--
-- Lo de aquí es lo segundo: la red deja de creerle al aviso y le cree al
-- teléfono. Mientras un iPhone registrado no haya bajado el pase posterior al
-- cambio, la tarjeta sigue pendiente y se le vuelve a tocar la puerta cada
-- hora.
--
-- Dos frenos, para no tocarla para siempre:
--   · Se insiste solo tres días. Pasado eso, el cambio ya no vale el ruido; el
--     siguiente sello o la siguiente promo volverán a avisarle.
--   · Un teléfono que ya no tiene el pase lo dice Apple con un 410, y su
--     registro se borra (`apple_olvidar`): sin registro, no hay a quién
--     insistirle.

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
