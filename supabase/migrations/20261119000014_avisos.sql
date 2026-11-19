-- Avisos por la cartera: las promos que el negocio manda a la tarjeta que sus
-- clientes ya guardaron (Buen Fin, martes de 3x2, lo que sea).
--
-- Aquí solo vive el registro y el freno. El envío lo hacen las carteras:
-- Google por su endpoint de mensajes, Apple actualizando el pase.
--
-- El freno importa: un negocio que manda avisos a diario quema su lista, y
-- Google puede marcar al emisor. Uno al día y seis al mes es de sobra.

create table if not exists public.avisos (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  texto       text not null check (length(trim(texto)) between 3 and 180),
  hasta       timestamptz not null,
  enviado_en  timestamptz not null default now(),
  enviado_por text,
  -- Qué contestaron las carteras, para poder revisar después.
  google      text,
  apple       int not null default 0
);

create index if not exists avisos_negocio on public.avisos (negocio_id, enviado_en desc);

alter table public.avisos enable row level security;

grant select on public.avisos to authenticated;

drop policy if exists avisos_dueno on public.avisos;
create policy avisos_dueno on public.avisos
  for select to authenticated using (public.cadencia_es_miembro(negocio_id));

-- Cuánto falta para poder mandar otro.
create or replace function public.cadencia_espera_aviso(p_negocio uuid)
returns table (puede boolean, motivo text)
language plpgsql security definer set search_path = public, extensions as $$
declare v_ultimo timestamptz; v_mes int;
begin
  select max(enviado_en) into v_ultimo from public.avisos where negocio_id = p_negocio;
  select count(*) into v_mes from public.avisos where negocio_id = p_negocio and enviado_en > now() - interval '30 days';

  if v_ultimo is not null and v_ultimo > now() - interval '20 hours' then
    return query select false, 'Ya mandaste un aviso hoy. Puedes mandar otro mañana.';
  elsif v_mes >= 6 then
    return query select false, 'Llevas 6 avisos este mes. Es el tope, para no cansar a tus clientes.';
  else
    return query select true, null::text;
  end if;
end;
$$;

-- Guardar el aviso: aplica el freno y lo deja escrito en el negocio, que es de
-- donde la tarjeta de Apple lo toma al volver a armarse.
create or replace function public.enviar_aviso(p_negocio uuid, p_texto text, p_dias int default 7)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_puede record; v_texto text := trim(coalesce(p_texto, '')); v_hasta timestamptz; v_id uuid; v_quien text;
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if length(v_texto) < 3 then return jsonb_build_object('ok', false, 'motivo', 'Escribe el aviso.'); end if;
  if length(v_texto) > 180 then return jsonb_build_object('ok', false, 'motivo', 'El aviso es muy largo; déjalo en 180 letras.'); end if;

  select * into v_puede from public.cadencia_espera_aviso(p_negocio);
  if not v_puede.puede then return jsonb_build_object('ok', false, 'motivo', v_puede.motivo); end if;

  v_hasta := now() + make_interval(days => greatest(1, least(coalesce(p_dias, 7), 60)));
  select coalesce(nullif(trim(raw_user_meta_data->>'name'), ''), email) into v_quien from auth.users where id = auth.uid();

  insert into public.avisos (negocio_id, texto, hasta, enviado_por)
  values (p_negocio, v_texto, v_hasta, v_quien)
  returning id into v_id;

  -- El aviso vigente viaja en la configuración del negocio: de ahí lo lee el
  -- pase de Apple cada vez que el iPhone viene por la versión nueva.
  update public.negocios
     set config = jsonb_set(coalesce(config, '{}'::jsonb), '{aviso}',
                            jsonb_build_object('texto', v_texto, 'hasta', v_hasta, 'enviado', now()))
   where id = p_negocio;

  return jsonb_build_object('ok', true, 'id', v_id, 'hasta', v_hasta);
end;
$$;

-- Qué contestaron las carteras (lo llena el servidor después de mandar).
create or replace function public.anotar_aviso(p_id uuid, p_google text, p_apple int)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_negocio uuid;
begin
  select negocio_id into v_negocio from public.avisos where id = p_id;
  if v_negocio is null then return jsonb_build_object('ok', false); end if;
  if not public.cadencia_es_miembro(v_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  update public.avisos set google = left(coalesce(p_google, ''), 200), apple = greatest(0, coalesce(p_apple, 0)) where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- El pase de Apple tiene que considerar también cuándo cambió el aviso del
-- negocio: si no, el iPhone pide la versión nueva y le contestamos "no cambió".
create or replace function public.apple_tarjeta(p_token text, p_serial text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record; c public.clientes; n public.negocios; v_cambio timestamptz;
begin
  select * into v from public.cadencia_pase_cliente(p_token, p_serial);
  if not found then return null; end if;
  select * into c from public.clientes where id = v.cliente_id;
  select * into n from public.negocios where id = v.negocio_id;

  v_cambio := greatest(c.actualizado_en, coalesce((n.config->'aviso'->>'enviado')::timestamptz, c.actualizado_en));

  return jsonb_build_object('id', c.id, 'negocio_id', c.negocio_id, 'codigo', c.codigo, 'nombre', c.nombre,
                            'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos, 'actualizado_en', v_cambio);
end;
$$;

-- Y la lista de pases que cambiaron, igual: un aviso nuevo cambia todas las
-- tarjetas de ese negocio.
create or replace function public.apple_seriales(p_dispositivo text, p_desde timestamptz default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_seriales text[]; v_ultimo timestamptz;
begin
  if coalesce(p_dispositivo, '') !~ '^[A-Za-z0-9_.:-]{8,128}$' then return jsonb_build_object('seriales', '[]'::jsonb); end if;

  select array_agg(x.serial order by x.serial), max(x.cambio)
    into v_seriales, v_ultimo
    from (
      select p.serial,
             greatest(c.actualizado_en, coalesce((n.config->'aviso'->>'enviado')::timestamptz, c.actualizado_en)) as cambio
        from public.pases_apple p
        join public.clientes c on c.id = p.cliente_id
        join public.negocios n on n.id = p.negocio_id
       where p.dispositivo = p_dispositivo
    ) x
   where p_desde is null or x.cambio > p_desde;

  update public.pases_apple set visto_en = now() where dispositivo = p_dispositivo;

  return jsonb_build_object('seriales', coalesce(to_jsonb(v_seriales), '[]'::jsonb), 'ultimo', v_ultimo);
end;
$$;

revoke execute on function public.cadencia_espera_aviso(uuid) from public, anon;
revoke execute on function public.enviar_aviso(uuid, text, int) from public, anon;
revoke execute on function public.anotar_aviso(uuid, text, int) from public, anon;
grant execute on function public.cadencia_espera_aviso(uuid) to authenticated;
grant execute on function public.enviar_aviso(uuid, text, int) to authenticated;
grant execute on function public.anotar_aviso(uuid, text, int) to authenticated;
