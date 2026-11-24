-- El pase se entera de que el negocio cambió.
--
-- Ojo con el reloj: dentro de una transacción, `now()` no avanza —es la hora
-- en que empezó—, así que no sirve para ver "antes y después". Lo que se hace
-- aquí es dejar la fecha en ayer a mano y mirar si el cambio la trae a hoy.
--
-- Todo dentro de una transacción que se revierte: no deja nada en la base.

begin;

do $$
declare
  v_negocio uuid; v_cliente uuid; v_fecha timestamptz; v_ayer timestamptz;
  v_clave text; v_pendientes int; v_porElNegocio boolean; t text := '';
  v_ok int := 0; v_mal int := 0; v_pase timestamptz; v_cli timestamptz;
begin
  v_ayer := now() - interval '1 day';

  insert into public.negocios (slug, nombre, giro, config, lealtad, reglas, paquetes)
  values ('prueba-pase-sabe', 'Prueba', 'cafeteria',
          jsonb_build_object('brand', jsonb_build_object('primary', '#111111', 'onPrimary', '#FFFFFF')),
          '{"mecanica":"sellos","goal":8,"reward":"un café","unidad":"sello"}'::jsonb, '{}'::jsonb, '[]'::jsonb)
  returning id into v_negocio;

  insert into public.clientes (negocio_id, codigo, nombre, telefono, saldo, cumple, acepta_privacidad)
  values (v_negocio, '999001', 'Quien Prueba', '5216620000001', 3, '03-15', true)
  returning id into v_cliente;

  -- Punto de partida: todo viejo y las carteras al día *de ayer*. La fecha
  -- de las carteras tiene que ser anterior al cambio, que es lo que pasa en
  -- la vida real: primero cambia el negocio, después se le avisa al teléfono.
  update public.negocios set actualizado_en = v_ayer where id = v_negocio;
  update public.clientes set actualizado_en = v_ayer, carteras_en = v_ayer where id = v_cliente;

  -- 1. Cambiar el color trae la fecha del negocio a hoy.
  update public.negocios
     set config = jsonb_set(config, '{brand,primary}', '"#E39B2E"')
   where id = v_negocio;
  select actualizado_en into v_fecha from public.negocios where id = v_negocio;
  if v_fecha > v_ayer then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: cambiar el color no movió la fecha del negocio\n'; end if;

  -- 2. Cambiar algo que no sale en la tarjeta la deja donde estaba.
  update public.negocios set actualizado_en = v_ayer where id = v_negocio;
  update public.negocios
     set config = jsonb_set(config, '{wifi}', '{"red":"Prueba","password":"x"}')
   where id = v_negocio;
  select actualizado_en into v_fecha from public.negocios where id = v_negocio;
  if v_fecha = v_ayer then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: cambiar el Wi-Fi despertó a los teléfonos de balde\n'; end if;

  -- 3. La fecha que se le manda al iPhone es la más nueva de las dos.
  --    Es el corazón del fallo: con la del cliente a secas, el servidor
  --    contestaba 304 y el pase se quedaba con el color viejo.
  update public.negocios
     set config = jsonb_set(config, '{brand,primary}', '"#0000FF"')
   where id = v_negocio;
  select c.actualizado_en, greatest(c.actualizado_en, n.actualizado_en)
    into v_cli, v_pase
    from public.clientes c join public.negocios n on n.id = c.negocio_id
   where c.id = v_cliente;
  if v_pase > v_cli then v_ok := v_ok + 1;
  else v_mal := v_mal + 1; t := t || E'MAL: la fecha del pase se quedó en la del cliente\n'; end if;

  -- 4. La red de la hora recoge esta tarjeta, y dice que fue por el negocio.
  select valor into v_clave from public.ajustes_privados where clave = 'cron_clave';
  if v_clave is null then
    t := t || E'(sin llave de reloj en esta base: no se probó la red)\n';
  else
    select count(*) into v_pendientes
      from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
    if v_pendientes = 1 then v_ok := v_ok + 1;
    else v_mal := v_mal + 1; t := t || E'MAL: la red no recogió la tarjeta del negocio que cambió\n'; end if;

    select p.negocio_cambio into v_porElNegocio
      from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
    if coalesce(v_porElNegocio, false) then v_ok := v_ok + 1;
    else v_mal := v_mal + 1; t := t || E'MAL: la red no avisó que el cambio fue del negocio\n'; end if;

    -- 5. Después de avisarle a la cartera, deja de estar pendiente.
    perform public.carteras_al_dia(v_cliente, v_clave);
    select count(*) into v_pendientes
      from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
    if v_pendientes = 0 then v_ok := v_ok + 1;
    else v_mal := v_mal + 1; t := t || E'MAL: sigue pendiente después de ponerla al día\n'; end if;

    -- 6. Y un negocio en pausa no despierta a nadie.
    update public.negocios set activo = false, actualizado_en = now() where id = v_negocio;
    select count(*) into v_pendientes
      from public.tarjetas_pendientes(v_clave, 200) p where p.cliente_id = v_cliente;
    if v_pendientes = 0 then v_ok := v_ok + 1;
    else v_mal := v_mal + 1; t := t || E'MAL: un negocio en pausa salió en la red\n'; end if;
  end if;

  raise exception 'RESULTADO %', format(E'\n%s revisiones bien, %s mal\n%s', v_ok, v_mal, t);
end $$;

rollback;
