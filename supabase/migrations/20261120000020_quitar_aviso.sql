-- Quitar un aviso de las tarjetas antes de que se venza solo.
--
-- Lo que NO se puede: desenviar la notificación. Esa ya llegó al teléfono de
-- quien la recibió, igual que un mensaje mandado.
--
-- Lo que sí: que la promo deje de aparecer en la tarjeta. Y hay un detalle
-- que parece tontería y no lo es: no basta con borrar el aviso del negocio.
-- El iPhone decide si vale la pena traerse el pase nuevo comparando fechas,
-- y si al quitar el aviso la fecha quedara más vieja, contestaríamos "no
-- cambió nada" y el cliente se quedaría viendo una promo que ya no existe.
-- Por eso el aviso no se borra: se deja vencido y recién tocado.

create or replace function public.quitar_aviso(p_negocio uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_texto text; v_cuantos int;
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  select config->'aviso'->>'texto' into v_texto from public.negocios where id = p_negocio;

  update public.negocios
     set config = jsonb_set(coalesce(config, '{}'::jsonb), '{aviso}',
                            jsonb_build_object('texto', coalesce(v_texto, ''), 'hasta', now(), 'enviado', now()))
   where id = p_negocio;

  update public.avisos set hasta = now() where negocio_id = p_negocio and hasta > now();
  get diagnostics v_cuantos = row_count;

  return jsonb_build_object('ok', true, 'texto', v_texto, 'avisos_cerrados', v_cuantos);
end;
$$;

revoke execute on function public.quitar_aviso(uuid) from public, anon;
grant execute on function public.quitar_aviso(uuid) to authenticated;
