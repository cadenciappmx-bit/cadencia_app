-- Dos cosas que el personal necesita en el mostrador, las dos con PIN:
--
-- 1. Entregar un código para que el cliente entre a su tarjeta desde otro
--    teléfono. Hasta que exista envío por SMS o WhatsApp, esta es la única
--    forma de reconectarlo; el código se dice de viva voz y solo se guarda
--    su hash, igual que los que pide el cliente.
-- 2. Cambiar el número de un cliente. Si cambia de número y nadie puede
--    corregirlo, esa persona pierde para siempre el acceso a su tarjeta,
--    aunque sus sellos sigan ahí. Queda registrado quién lo cambió.

alter table public.clientes
  add column if not exists telefono_anterior   text,
  add column if not exists telefono_cambiado_en timestamptz,
  add column if not exists telefono_cambiado_por text;

-- 1) Código entregado en el mostrador -------------------------------------
create or replace function public.entregar_codigo(p_cliente uuid, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.clientes; v_quien record; v_codigo text;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos a ese cliente.'); end if;
  if not public.cadencia_es_miembro(c.negocio_id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(c.negocio_id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;

  v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
  insert into public.codigos_verificacion (negocio_id, telefono, codigo_hash, enviado_en, vence_en, intentos, bloqueado_hasta)
  values (c.negocio_id, c.telefono, public.cadencia_sha(c.negocio_id::text || ':' || v_codigo), now(), now() + interval '15 minutes', 0, null)
  on conflict (negocio_id, telefono) do update
    set codigo_hash = excluded.codigo_hash, enviado_en = excluded.enviado_en, vence_en = excluded.vence_en,
        intentos = 0, bloqueado_hasta = null;

  -- El código viaja solo en esta respuesta; en la base queda únicamente su hash.
  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'minutos', 15,
                            'telefono_final', right(c.telefono, 4), 'atendio', v_quien.nombre);
end;
$$;

-- 2) Cambiar el número de un cliente ---------------------------------------
create or replace function public.cambiar_telefono(p_cliente uuid, p_telefono text, p_personal uuid default null, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.clientes; v_quien record; v_tel text := right(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), 10);
begin
  select * into c from public.clientes where id = p_cliente for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos a ese cliente.'); end if;
  if not public.cadencia_es_miembro(c.negocio_id) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v_quien from public.cadencia_quien_atiende(c.negocio_id, p_personal, p_pin);
  if v_quien.error is not null then return jsonb_build_object('ok', false, 'motivo', v_quien.error); end if;

  if length(v_tel) <> 10 then return jsonb_build_object('ok', false, 'motivo', 'El celular debe tener 10 dígitos.'); end if;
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

  -- Las sesiones y los códigos del número viejo dejan de servir.
  delete from public.sesiones_cliente where cliente_id = c.id;
  delete from public.codigos_verificacion where negocio_id = c.negocio_id and telefono = c.telefono;

  return jsonb_build_object('ok', true, 'telefono_final', right(v_tel, 4), 'atendio', v_quien.nombre);
end;
$$;

revoke execute on function public.entregar_codigo(uuid, uuid, text) from public, anon;
revoke execute on function public.cambiar_telefono(uuid, text, uuid, text) from public, anon;
grant execute on function public.entregar_codigo(uuid, uuid, text) to authenticated;
grant execute on function public.cambiar_telefono(uuid, text, uuid, text) to authenticated;
