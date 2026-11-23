-- Avisar a una persona, no a toda la lista.
--
-- Hasta aquí el aviso por la cartera era uno solo para todos: la promo del
-- Buen Fin le llega igual a quien viene cada semana que a quien se registró y
-- no volvió. Lo que de verdad mueve a alguien es lo suyo: "te falta un sello",
-- "tus puntos vencen el jueves", "feliz cumpleaños".
--
-- Las dos carteras lo permiten, cada una a su manera:
--   · Apple  — el pase es de esa persona; se le pone el aviso a su pase y se
--              le avisa a sus teléfonos. Nada de esto toca a los demás.
--   · Google — hay un endpoint por tarjeta (loyaltyObject/{id}/addMessage),
--              aparte del del programa. Guarda hasta 10 mensajes por tarjeta.
--
-- El freno aquí es distinto al de la promo general. Aquel protege a la lista
-- entera de que la quemen (uno al día, seis al mes). Este protege a cada
-- persona de que la persigan: una vez por semana, y no más.

alter table public.clientes add column if not exists aviso jsonb;

-- El pase cambia cuando cambia su aviso, igual que cuando cambia su saldo:
-- si la fecha no se moviera, el iPhone contestaría "no hay nada nuevo".
create or replace function public.cadencia_marcar_cambio()
returns trigger
language plpgsql as $$
begin
  if (new.saldo, new.saldo_centavos, new.nombre, new.codigo, new.aviso) is distinct from
     (old.saldo, old.saldo_centavos, old.nombre, old.codigo, old.aviso) then
    new.actualizado_en := now();
  end if;
  return new;
end;
$$;

create table if not exists public.avisos_personales (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  texto       text not null check (length(trim(texto)) between 3 and 180),
  hasta       timestamptz not null,
  enviado_en  timestamptz not null default now(),
  enviado_por text,
  motivo      text,
  google      text,
  apple       int not null default 0
);
create index if not exists avisos_personales_cliente on public.avisos_personales (cliente_id, enviado_en desc);
create index if not exists avisos_personales_negocio on public.avisos_personales (negocio_id, enviado_en desc);

alter table public.avisos_personales enable row level security;
grant select on public.avisos_personales to authenticated;
drop policy if exists avisos_personales_dueno on public.avisos_personales;
create policy avisos_personales_dueno on public.avisos_personales
  for select to authenticated using (public.cadencia_es_miembro(negocio_id));

-- Mandarlo. Acepta uno o varios clientes; a quien le toca esperar se queda
-- fuera y se dice quién fue, en vez de fallar todo el envío.
create or replace function public.enviar_aviso_personal(
  p_negocio uuid, p_clientes uuid[], p_texto text, p_dias int default 7, p_motivo text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_texto text := trim(coalesce(p_texto, ''));
  v_hasta timestamptz;
  v_quien text;
  v_cli uuid;
  v_enviados uuid[] := '{}';
  v_esperando uuid[] := '{}';
begin
  if not public.cadencia_es_miembro(p_negocio) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  if length(v_texto) < 3 then return jsonb_build_object('ok', false, 'motivo', 'Escribe el aviso.'); end if;
  if length(v_texto) > 180 then return jsonb_build_object('ok', false, 'motivo', 'El aviso es muy largo; déjalo en 180 letras.'); end if;
  if coalesce(array_length(p_clientes, 1), 0) = 0 then return jsonb_build_object('ok', false, 'motivo', 'Elige a quién avisarle.'); end if;
  if array_length(p_clientes, 1) > 200 then return jsonb_build_object('ok', false, 'motivo', 'Son demasiados de un golpe; máximo 200.'); end if;

  v_hasta := now() + make_interval(days => greatest(1, least(coalesce(p_dias, 7), 60)));
  select coalesce(nullif(trim(raw_user_meta_data->>'name'), ''), email) into v_quien from auth.users where id = auth.uid();

  foreach v_cli in array p_clientes loop
    -- Que sea suyo, y que no lo hayan buscado esta semana.
    if not exists (select 1 from public.clientes c where c.id = v_cli and c.negocio_id = p_negocio) then
      continue;
    end if;
    if exists (
      select 1 from public.avisos_personales a
       where a.cliente_id = v_cli and a.enviado_en > now() - interval '7 days'
    ) then
      v_esperando := v_esperando || v_cli;
      continue;
    end if;

    update public.clientes
       set aviso = jsonb_build_object('texto', v_texto, 'hasta', v_hasta, 'enviado', now())
     where id = v_cli;

    insert into public.avisos_personales (negocio_id, cliente_id, texto, hasta, enviado_por, motivo)
    values (p_negocio, v_cli, v_texto, v_hasta, v_quien, nullif(trim(coalesce(p_motivo, '')), ''));

    v_enviados := v_enviados || v_cli;
  end loop;

  return jsonb_build_object('ok', true, 'enviados', to_jsonb(v_enviados), 'esperando', to_jsonb(v_esperando),
                            'hasta', v_hasta);
end;
$$;
revoke execute on function public.enviar_aviso_personal(uuid, uuid[], text, int, text) from public, anon;
grant execute on function public.enviar_aviso_personal(uuid, uuid[], text, int, text) to authenticated;

-- Qué contestaron las carteras, para poder revisar después.
create or replace function public.anotar_aviso_personal(p_cliente uuid, p_google text, p_apple int)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_negocio uuid;
begin
  select negocio_id into v_negocio from public.clientes where id = p_cliente;
  if not found or not public.cadencia_es_miembro(v_negocio) then return false; end if;
  update public.avisos_personales set google = p_google, apple = coalesce(p_apple, 0)
   where id = (select id from public.avisos_personales where cliente_id = p_cliente order by enviado_en desc limit 1);
  return true;
end;
$$;
revoke execute on function public.anotar_aviso_personal(uuid, text, int) from public, anon;
grant execute on function public.anotar_aviso_personal(uuid, text, int) to authenticated;
