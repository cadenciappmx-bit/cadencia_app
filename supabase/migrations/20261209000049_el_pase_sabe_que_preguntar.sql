-- Al deslizar el pase no pasaba nada, porque le decíamos que no había nada.
--
-- Cuando el iPhone recibe el aviso —o cuando alguien desliza el pase hacia
-- abajo— pregunta primero "¿cuáles de mis pases cambiaron?". Esa pregunta la
-- contesta `apple_seriales`, y comparaba la fecha del *cliente* contra la que
-- trae el teléfono. Cambiar la meta, el color o el premio no mueve la fila de
-- ningún cliente, así que la respuesta era 204: "ninguno". El teléfono se
-- quedaba con el pase viejo y no había manera de sacarlo de ahí.
--
-- Es exactamente el fallo que arregló `20261124000041_el_pase_sabe_que_el_
-- negocio_cambio`, en los otros dos lugares donde se hace la misma
-- comparación: la descarga del pase y la red de cada hora. Este tercero se
-- quedó fuera, y por eso los pases guardados antes de un cambio de diseño se
-- quedaban congelados aunque todo lo demás funcionara.
--
-- La lección, por si aparece un cuarto: la fecha de un pase nunca es la del
-- cliente a secas. Es la más reciente entre el cliente, su negocio y el aviso.

CREATE OR REPLACE FUNCTION public.apple_seriales(p_dispositivo text, p_desde timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_seriales text[]; v_ultimo timestamptz;
begin
  if coalesce(p_dispositivo, '') !~ '^[A-Za-z0-9_.:-]{8,128}$' then return jsonb_build_object('seriales', '[]'::jsonb); end if;

  select array_agg(x.serial order by x.serial), max(x.cambio)
    into v_seriales, v_ultimo
    from (
      select p.serial,
             -- La más reciente de las tres: el cliente, el negocio y el aviso.
             -- `n.actualizado_en` faltaba, y es la que importa cuando lo que
             -- cambió fue la tarjeta y no la persona.
             greatest(c.actualizado_en,
                      n.actualizado_en,
                      coalesce((n.config->'aviso'->>'enviado')::timestamptz, c.actualizado_en)) as cambio
        from public.pases_apple p
        join public.clientes c on c.id = p.cliente_id
        join public.negocios n on n.id = p.negocio_id
       where p.dispositivo = p_dispositivo
    ) x
   where p_desde is null or x.cambio > p_desde;

  update public.pases_apple set visto_en = now() where dispositivo = p_dispositivo;

  return jsonb_build_object('seriales', coalesce(to_jsonb(v_seriales), '[]'::jsonb), 'ultimo', v_ultimo);
end;
$function$
;
