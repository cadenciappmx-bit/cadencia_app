-- La red de la hora le insiste al teléfono que no vino.
--
-- Lo que se comprueba es la diferencia entre "ya le avisamos" y "ya vino": una
-- tarjeta cuyo iPhone no ha bajado el pase nuevo tiene que seguir pendiente
-- aunque la app ya la haya marcado como atendida.
--
-- Ojo con el reloj: dentro de una transacción `now()` no avanza, así que las
-- fechas de "antes" se ponen a mano.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  v_negocio uuid; v_cliente uuid; v_clave text; v_ayer timestamptz;
  v_pend int; t text := ''; v_ok int := 0; v_mal int := 0; v_vencido boolean;
begin
  v_ayer := now() - interval '1 day';

  select valor into v_clave from public.ajustes_privados where clave = 'cron_clave';
  if v_clave is null then
    raise exception 'RESULTADO %', E'\n(sin llave de reloj en esta base: no se pudo probar)';
  end if;

  insert into public.negocios (slug, nombre, giro, config, lealtad, reglas, paquetes)
  values ('prueba-insistir', 'Prueba', 'cafeteria', '{}'::jsonb,
          '{"mecanica":"sellos","goal":6,"reward":"un café","unidad":"sello"}'::jsonb, '{}'::jsonb, '[]'::jsonb)
  returning id into v_negocio;

  insert into public.clientes (negocio_id, codigo, nombre, telefono, saldo, cumple, acepta_privacidad)
  values (v_negocio, '999101', 'Quien Prueba', '5216620000011', 2, '03-15', true)
  returning id into v_cliente;

  -- Punto de partida: todo viejo y al día. Nada pendiente.
  update public.negocios set actualizado_en = v_ayer where id = v_negocio;
  update public.clientes set actualizado_en = v_ayer, carteras_en = v_ayer where id = v_cliente;

  select count(*) into v_pend
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if v_pend = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: salió pendiente sin tener nada pendiente\n'; end if;

  -- 1. Sin iPhone registrado, nada cambia: quien no tiene pase no espera nada.
  update public.clientes set saldo = 3 where id = v_cliente;   -- el disparador mueve actualizado_en
  update public.clientes set carteras_en = now() where id = v_cliente;   -- "ya le avisamos"
  select count(*) into v_pend
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if v_pend = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: sin pase de Apple siguió pendiente\n'; end if;

  -- 2. Con un iPhone registrado que bajó el pase *antes* del cambio, la
  --    tarjeta sigue pendiente aunque ya se le haya avisado. Esto es el fallo.
  insert into public.pases_apple (cliente_id, negocio_id, serial, dispositivo, push_token, bajado_en)
  values (v_cliente, v_negocio, 'prueba-insistir-999101', 'aparato-de-prueba', 'token-de-prueba', v_ayer);
  select count(*) into v_pend
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if v_pend = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: el iPhone no bajó el pase y nadie volvió a intentarlo\n'; end if;

  -- 3. Un pase registrado que nunca bajó nada tampoco se da por atendido.
  update public.pases_apple set bajado_en = null where cliente_id = v_cliente;
  select count(*) into v_pend
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if v_pend = 1 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: un pase sin bajar nunca no quedó pendiente\n'; end if;

  -- 4. Cuando el iPhone de verdad viene, deja de estar pendiente.
  update public.pases_apple set bajado_en = now() where cliente_id = v_cliente;
  select count(*) into v_pend
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if v_pend = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: siguió pendiente después de que el teléfono vino\n'; end if;

  -- 5. No se insiste para siempre: un cambio de hace una semana ya no cuenta.
  update public.pases_apple set bajado_en = null where cliente_id = v_cliente;
  update public.negocios set actualizado_en = now() - interval '7 days' where id = v_negocio;
  update public.clientes set actualizado_en = now() - interval '7 days',
                             carteras_en = now() - interval '7 days' where id = v_cliente;
  select count(*) into v_pend
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if v_pend = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: siguió tocándole la puerta una semana después\n'; end if;

  -- 6. Y un negocio en pausa no despierta a nadie, aunque falte por bajar.
  update public.clientes set actualizado_en = now(), carteras_en = now() where id = v_cliente;
  update public.negocios set activo = false where id = v_negocio;
  select count(*) into v_pend
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if v_pend = 0 then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: un negocio en pausa salió en la red\n'; end if;

  -- 7. La red dice cuáles vienen por una promo vencida, para que la app la
  --    apague antes de tocarle la puerta al teléfono y no después.
  update public.negocios set activo = true where id = v_negocio;
  update public.clientes
     set aviso = jsonb_build_object('texto', 'ya pasó', 'hasta', now() - interval '1 hour',
                                    'enviado', now() - interval '2 days')
   where id = v_cliente;
  select p.aviso_vencido into v_vencido
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if coalesce(v_vencido, false) then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: no avisó que esta venía por una promo vencida\n'; end if;

  -- 8. Y una que todavía está vigente no viene marcada así.
  update public.clientes
     set aviso = jsonb_build_object('texto', 'sigue', 'hasta', now() + interval '1 day', 'enviado', now())
   where id = v_cliente;
  select p.aviso_vencido into v_vencido
    from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
  if not coalesce(v_vencido, true) then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: dio por vencida una promo vigente\n'; end if;

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
