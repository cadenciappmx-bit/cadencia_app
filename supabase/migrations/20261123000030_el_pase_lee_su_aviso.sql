-- El pase tiene que poder leer el aviso de esa persona.
--
-- Tres funciones se lo llevan: la que arma el pase cuando el iPhone viene por
-- la versión nueva, la que lo arma desde la web, y la red de la hora, que
-- además es la que tiene que ir a apagarlo cuando se vence (un aviso que
-- llega a su fecha no avisa a nadie: alguien tiene que mirar el reloj).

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

  v_cambio := greatest(c.actualizado_en, coalesce((n.config->'aviso'->>'enviado')::timestamptz, c.actualizado_en));

  return jsonb_build_object('id', c.id, 'negocio_id', c.negocio_id, 'codigo', c.codigo, 'nombre', c.nombre,
                            'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos, 'actualizado_en', v_cambio,
                            'premios_usados', to_jsonb(c.premios_usados), 'aviso', c.aviso);
end;
$$;

create or replace function public.mi_tarjeta(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.sesiones_cliente; c public.clientes; v record;
begin
  select * into s from public.sesiones_cliente where token_hash = public.cadencia_sha(coalesce(p_token, ''));
  if not found then return null; end if;
  update public.sesiones_cliente set ultima_en = now() where token_hash = s.token_hash;
  select * into c from public.clientes where id = s.cliente_id;
  select * into v from public.cadencia_vencimiento(c.id);
  return jsonb_build_object(
    'cliente', jsonb_build_object('id', c.id, 'negocio_id', c.negocio_id, 'codigo', c.codigo, 'nombre', c.nombre,
                                  'telefono_final', right(c.telefono, 4), 'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos,
                                  'premios_usados', to_jsonb(c.premios_usados), 'aviso', c.aviso),
    'vence', case when v.proximo_en is not null then jsonb_build_object('monto', v.proximo_monto, 'en', v.proximo_en) end,
    'visitas', coalesce((select jsonb_agg(jsonb_build_object('en', x.en, 'ganado', x.ganado, 'paquete', x.paquete_cliente_id is not null) order by x.en desc)
                           from (select * from public.visitas where cliente_id = c.id and deshecha_en is null order by en desc limit 5) x), '[]'::jsonb),
    'paquetes', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'total', p.total, 'restantes', p.restantes, 'vence_en', p.vence_en) order by p.vence_en)
                            from public.paquetes_cliente p where p.cliente_id = c.id and p.restantes > 0 and p.vence_en > now()), '[]'::jsonb));
end;
$$;

-- La red de la hora recoge además las tarjetas cuyo aviso personal ya se
-- venció: el teléfono sigue enseñándolo hasta que le digamos que venga.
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
       and (
         (c.carteras_en is null or c.carteras_en < c.actualizado_en)
         or (coalesce(c.aviso->>'texto', '') <> ''
             and (c.aviso->>'hasta')::timestamptz <= now()
             and c.aviso->>'limpiado' is null)
       )
     order by c.actualizado_en
     limit greatest(1, least(coalesce(p_cuantas, 50), 200));
end;
$$;
revoke execute on function public.tarjetas_pendientes(text, int) from public;
grant execute on function public.tarjetas_pendientes(text, int) to anon, authenticated;

-- Al dar por avisada a una tarjeta, su aviso vencido queda marcado para no
-- volver a pasar por él. El texto no se borra: si se borrara, la fecha del
-- pase quedaría más vieja y el iPhone contestaría "no hay nada nuevo".
create or replace function public.carteras_al_dia(p_cliente uuid, p_clave text default null)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_negocio uuid; v_aviso jsonb;
begin
  select negocio_id, aviso into v_negocio, v_aviso from public.clientes where id = p_cliente;
  if not found then return false; end if;
  if not (public.cadencia_cron_ok(p_clave) or public.cadencia_es_miembro(v_negocio)) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;

  update public.clientes
     set carteras_en = now(),
         aviso = case
           when coalesce(v_aviso->>'texto', '') <> ''
            and (v_aviso->>'hasta')::timestamptz <= now()
            and v_aviso->>'limpiado' is null
           then v_aviso || jsonb_build_object('limpiado', now())
           else aviso
         end
   where id = p_cliente;
  return true;
end;
$$;
revoke execute on function public.carteras_al_dia(uuid, text) from public;
grant execute on function public.carteras_al_dia(uuid, text) to anon, authenticated;
