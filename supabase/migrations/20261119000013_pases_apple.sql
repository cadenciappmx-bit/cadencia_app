-- El pase de Apple Wallet se actualiza solo: el iPhone registra el pase en
-- nuestro servidor, nosotros le avisamos cuando el saldo cambia y él viene por
-- la versión nueva. Esto guarda esos registros.
--
-- Quién puede qué:
--   · El iPhone se identifica con el token de la sesión del cliente, el mismo
--     que ya usa `mi_tarjeta`: el pase lo lleva adentro. Así no hay una llave
--     nueva que cuidar y, si al cliente le cambian el número, sus pases viejos
--     dejan de actualizarse igual que sus sesiones.
--   · La lista de pases de un aparato la pide Apple sin identificarse (así lo
--     define), y solo devuelve los de ese aparato.
--   · El dueño ve los registros de su negocio para poder mandar el aviso.

-- Cuándo cambió la tarjeta, para no mandar al iPhone por un pase igual.
alter table public.clientes add column if not exists actualizado_en timestamptz not null default now();

create or replace function public.cadencia_marcar_cambio()
returns trigger language plpgsql as $$
begin
  if (new.saldo, new.saldo_centavos, new.nombre, new.codigo) is distinct from
     (old.saldo, old.saldo_centavos, old.nombre, old.codigo) then
    new.actualizado_en := now();
  end if;
  return new;
end;
$$;

drop trigger if exists clientes_marcar_cambio on public.clientes;
create trigger clientes_marcar_cambio before update on public.clientes
  for each row execute function public.cadencia_marcar_cambio();

create table if not exists public.pases_apple (
  dispositivo text not null,          -- el identificador que manda el iPhone
  serial      text not null,          -- "local-codigo", el del pase
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  push_token  text not null,          -- a dónde se manda el aviso
  creado_en   timestamptz not null default now(),
  visto_en    timestamptz not null default now(),
  primary key (dispositivo, serial)
);

create index if not exists pases_apple_cliente on public.pases_apple (cliente_id);

alter table public.pases_apple enable row level security;

-- Solo lectura, y solo de su negocio: escribir es cosa de las funciones.
grant select on public.pases_apple to authenticated;

drop policy if exists pases_apple_dueno on public.pases_apple;
create policy pases_apple_dueno on public.pases_apple
  for select to authenticated using (public.cadencia_es_miembro(negocio_id));

-- Cliente y serial de un token, si cuadran. Devuelve nada si no.
create or replace function public.cadencia_pase_cliente(p_token text, p_serial text)
returns table (cliente_id uuid, negocio_id uuid)
language sql security definer set search_path = public, extensions as $$
  select c.id, c.negocio_id
    from public.sesiones_cliente s
    join public.clientes c on c.id = s.cliente_id
    join public.negocios n on n.id = c.negocio_id
   where s.token_hash = public.cadencia_sha(coalesce(p_token, ''))
     and n.slug || '-' || c.codigo = p_serial;
$$;

-- 1) El iPhone registra el pase ------------------------------------------
create or replace function public.apple_registrar(p_token text, p_serial text, p_dispositivo text, p_push text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record; v_nuevo boolean;
begin
  if coalesce(p_dispositivo, '') !~ '^[A-Za-z0-9_.:-]{8,128}$' then return jsonb_build_object('ok', false, 'motivo', 'aparato'); end if;
  if coalesce(p_push, '') !~ '^[A-Za-z0-9_.:-]{8,200}$' then return jsonb_build_object('ok', false, 'motivo', 'aviso'); end if;

  select * into v from public.cadencia_pase_cliente(p_token, p_serial);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin-tarjeta'); end if;

  v_nuevo := not exists (select 1 from public.pases_apple where dispositivo = p_dispositivo and serial = p_serial);
  insert into public.pases_apple (dispositivo, serial, cliente_id, negocio_id, push_token)
  values (p_dispositivo, p_serial, v.cliente_id, v.negocio_id, p_push)
  on conflict (dispositivo, serial) do update
    set push_token = excluded.push_token, cliente_id = excluded.cliente_id,
        negocio_id = excluded.negocio_id, visto_en = now();

  return jsonb_build_object('ok', true, 'nuevo', v_nuevo);
end;
$$;

-- 2) El iPhone borra el pase ---------------------------------------------
create or replace function public.apple_borrar(p_token text, p_serial text, p_dispositivo text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record;
begin
  select * into v from public.cadencia_pase_cliente(p_token, p_serial);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin-tarjeta'); end if;
  delete from public.pases_apple where dispositivo = p_dispositivo and serial = p_serial;
  return jsonb_build_object('ok', true);
end;
$$;

-- 3) Qué pases de este aparato cambiaron ---------------------------------
create or replace function public.apple_seriales(p_dispositivo text, p_desde timestamptz default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_seriales text[]; v_ultimo timestamptz;
begin
  if coalesce(p_dispositivo, '') !~ '^[A-Za-z0-9_.:-]{8,128}$' then return jsonb_build_object('seriales', '[]'::jsonb); end if;

  select array_agg(p.serial order by p.serial), max(c.actualizado_en)
    into v_seriales, v_ultimo
    from public.pases_apple p
    join public.clientes c on c.id = p.cliente_id
   where p.dispositivo = p_dispositivo
     and (p_desde is null or c.actualizado_en > p_desde);

  -- Que el aparato no se quede esperando: si vino preguntando, ya lo vimos.
  update public.pases_apple set visto_en = now() where dispositivo = p_dispositivo;

  return jsonb_build_object(
    'seriales', coalesce(to_jsonb(v_seriales), '[]'::jsonb),
    'ultimo', v_ultimo);
end;
$$;

-- 4) La tarjeta para armar el pase de nuevo (igual que mi_tarjeta, pero
--    amarrada al serial del pase).
create or replace function public.apple_tarjeta(p_token text, p_serial text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record; c public.clientes;
begin
  select * into v from public.cadencia_pase_cliente(p_token, p_serial);
  if not found then return null; end if;
  select * into c from public.clientes where id = v.cliente_id;
  return jsonb_build_object('id', c.id, 'negocio_id', c.negocio_id, 'codigo', c.codigo, 'nombre', c.nombre,
                            'saldo', c.saldo, 'saldo_centavos', c.saldo_centavos, 'actualizado_en', c.actualizado_en);
end;
$$;

-- 5) Limpiar los registros que Apple ya no reconoce (lo pide el negocio al
--    mandar el aviso: si el iPhone borró el pase, el aparato sale de la lista).
create or replace function public.apple_depurar(p_cliente uuid, p_dispositivos text[])
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.clientes; v_borrados int;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin-cliente'); end if;
  if not public.cadencia_es_miembro(c.negocio_id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  delete from public.pases_apple
   where cliente_id = p_cliente and dispositivo = any(coalesce(p_dispositivos, '{}'));
  get diagnostics v_borrados = row_count;
  return jsonb_build_object('ok', true, 'borrados', v_borrados);
end;
$$;

revoke execute on function public.cadencia_pase_cliente(text, text) from public, anon, authenticated;
revoke execute on function public.apple_depurar(uuid, text[]) from public, anon;
grant execute on function public.apple_depurar(uuid, text[]) to authenticated;
grant execute on function public.apple_registrar(text, text, text, text) to anon, authenticated;
grant execute on function public.apple_borrar(text, text, text) to anon, authenticated;
grant execute on function public.apple_seriales(text, timestamptz) to anon, authenticated;
grant execute on function public.apple_tarjeta(text, text) to anon, authenticated;
