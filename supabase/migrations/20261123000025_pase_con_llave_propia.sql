-- El pase de la cartera no puede depender de la sesión del navegador.
--
-- Así estaba: el pase lleva dentro el mismo token con el que el cliente ve su
-- tarjeta en la web, y ese token vive en `sesiones_cliente`. Si la sesión se
-- borraba —y se borra al cerrar sesión— el iPhone pedía la versión nueva, le
-- contestábamos 401, y el pase se quedaba congelado para siempre en lo que
-- decía ese día. Sin ruido, sin aviso, sin manera de notarlo.
--
-- Fue justo lo que pasó: una tarjeta se quedó con una promo de hace días
-- mientras las otras tres se actualizaban bien.
--
-- Desde aquí, el pase tiene su propia llave. Es el mismo token, pero guardado
-- aparte: cerrar sesión en el navegador ya no lo toca. Lo que sí lo tumba es
-- cambiarle el teléfono al cliente, que es cuando de verdad queremos que la
-- tarjeta vieja deje de servir.

create table if not exists public.pases_token (
  token_hash text primary key,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  creado_en  timestamptz not null default now(),
  usado_en   timestamptz not null default now()
);
create index if not exists pases_token_cliente on public.pases_token (cliente_id);
alter table public.pases_token enable row level security;
revoke all on public.pases_token from public, anon, authenticated;

-- Quién es el dueño de este pase: su sesión de la web, o la llave del pase.
create or replace function public.cadencia_pase_cliente(p_token text, p_serial text)
returns table (cliente_id uuid, negocio_id uuid)
language sql security definer set search_path = public, extensions as $$
  select c.id, c.negocio_id
    from public.clientes c
    join public.negocios n on n.id = c.negocio_id
   where n.slug || '-' || c.codigo = p_serial
     and (
       exists (select 1 from public.sesiones_cliente s
                where s.cliente_id = c.id and s.token_hash = public.cadencia_sha(coalesce(p_token, '')))
       or
       exists (select 1 from public.pases_token t
                where t.cliente_id = c.id and t.token_hash = public.cadencia_sha(coalesce(p_token, '')))
     );
$$;

-- Al armar el pase se guarda su llave. Pasa cada vez que el iPhone viene por
-- la versión nueva, así que las tarjetas que hoy funcionan quedan a salvo sin
-- que nadie haga nada.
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
                            'premios_usados', to_jsonb(c.premios_usados));
end;
$$;

-- Y al registrar el pase también, que es lo primero que hace el iPhone.
create or replace function public.apple_registrar(p_token text, p_serial text, p_dispositivo text, p_push text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record; v_nuevo boolean;
begin
  if coalesce(p_dispositivo, '') !~ '^[A-Za-z0-9_.:-]{8,128}$' then return jsonb_build_object('ok', false, 'motivo', 'aparato'); end if;
  if coalesce(p_push, '') !~ '^[A-Za-z0-9_.:-]{8,200}$' then return jsonb_build_object('ok', false, 'motivo', 'aviso'); end if;

  select * into v from public.cadencia_pase_cliente(p_token, p_serial);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin-tarjeta'); end if;

  insert into public.pases_token (token_hash, cliente_id)
  values (public.cadencia_sha(p_token), v.cliente_id)
  on conflict (token_hash) do update set usado_en = now();

  v_nuevo := not exists (select 1 from public.pases_apple where dispositivo = p_dispositivo and serial = p_serial);
  insert into public.pases_apple (dispositivo, serial, cliente_id, negocio_id, push_token)
  values (p_dispositivo, p_serial, v.cliente_id, v.negocio_id, p_push)
  on conflict (dispositivo, serial) do update
    set push_token = excluded.push_token, cliente_id = excluded.cliente_id,
        negocio_id = excluded.negocio_id, visto_en = now();

  return jsonb_build_object('ok', true, 'nuevo', v_nuevo);
end;
$$;

-- Cambiarle el teléfono a un cliente sí tumba su pase: la tarjeta que trae el
-- número viejo deja de servir, que era la idea desde el principio.
create or replace function public.cambiar_telefono(p_cliente uuid, p_telefono text, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.clientes; v_quien record; v_tel text; n public.negocios;
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos a ese cliente.'); end if;
  if not public.cadencia_es_miembro(c.negocio_id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(c.negocio_id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;

  select * into n from public.negocios where id = c.negocio_id;
  v_tel := public.cadencia_tel(p_telefono, public.cadencia_lada(n));

  if length(v_tel) < 8 then return jsonb_build_object('ok', false, 'motivo', 'Ese número está incompleto.'); end if;
  if v_tel = c.telefono then return jsonb_build_object('ok', false, 'motivo', 'Ese ya es su número.'); end if;
  if exists (select 1 from public.clientes o where o.negocio_id = c.negocio_id and o.telefono = v_tel and o.id <> c.id) then
    return jsonb_build_object('ok', false, 'motivo', 'Otro cliente ya tiene ese número.');
  end if;

  update public.clientes
     set telefono = v_tel,
         telefono_anterior = c.telefono,
         telefono_cambiado_en = now(),
         telefono_cambiado_por = v_quien.nombre
   where id = c.id;

  -- Las sesiones, las llaves de sus pases y los códigos del número viejo
  -- dejan de servir.
  delete from public.sesiones_cliente where cliente_id = c.id;
  delete from public.pases_token where cliente_id = c.id;
  delete from public.pases_apple where cliente_id = c.id;
  delete from public.codigos_verificacion where negocio_id = c.negocio_id and telefono = c.telefono;

  return jsonb_build_object('ok', true, 'telefono_final', right(v_tel, 4), 'atendio', v_quien.nombre);
end;
$$;

-- Guardar la llave desde el momento en que se arma el pase, no hasta que el
-- iPhone lo registra. Entre una cosa y otra pasan segundos, pero si en esos
-- segundos el cliente cierra sesión, el pase nacía muerto.
create or replace function public.apple_llave(p_token text, p_serial text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v record;
begin
  select * into v from public.cadencia_pase_cliente(p_token, p_serial);
  if not found then return false; end if;
  insert into public.pases_token (token_hash, cliente_id)
  values (public.cadencia_sha(p_token), v.cliente_id)
  on conflict (token_hash) do update set usado_en = now();
  return true;
end;
$$;
revoke execute on function public.apple_llave(text, text) from public;
grant execute on function public.apple_llave(text, text) to anon, authenticated;
