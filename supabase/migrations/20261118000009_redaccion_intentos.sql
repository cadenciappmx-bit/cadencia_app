-- Redacción: en el último intento decía "Te quedan 1 intentos", tanto en el PIN
-- del personal como en el código del cliente.

create or replace function public.cadencia_intentos(p_quedan int)
returns text
language sql immutable set search_path = '' as $$
  select case when p_quedan = 1 then 'Te queda 1 intento.'
              else 'Te quedan ' || p_quedan || ' intentos.' end;
$$;

create or replace function public.cadencia_quien_atiende(p_negocio uuid, p_personal uuid, p_pin text)
returns table (personal_id uuid, nombre text, error text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  p public.personal;
  v_reglas jsonb;
begin
  if p_personal is null then
    select n.reglas into v_reglas from public.negocios n where n.id = p_negocio;
    if coalesce((v_reglas->>'pinObligatorio')::boolean, true) then
      return query select null::uuid, null::text, 'Elige quién atiende y escribe su PIN.'::text; return;
    end if;
    return query select null::uuid, (select m.nombre from public.miembros m where m.negocio_id = p_negocio and m.user_id = auth.uid()), null::text;
    return;
  end if;

  select * into p from public.personal where id = p_personal and negocio_id = p_negocio for update;
  if not found or not p.activo then
    return query select null::uuid, null::text, 'Ese empleado no está activo.'::text; return;
  end if;
  if p.bloqueado_hasta is not null and p.bloqueado_hasta > now() then
    return query select null::uuid, null::text,
      format('PIN bloqueado por intentos fallidos. Intenta en %s min.', ceil(extract(epoch from p.bloqueado_hasta - now()) / 60)::int); return;
  end if;
  if p_pin is null or p.pin_hash <> extensions.crypt(p_pin, p.pin_hash) then
    update public.personal
       set intentos_fallidos = intentos_fallidos + 1,
           bloqueado_hasta = case when intentos_fallidos + 1 >= 5 then now() + interval '10 minutes' end
     where id = p.id;
    return query select null::uuid, null::text,
      case when p.intentos_fallidos + 1 >= 5 then 'PIN bloqueado por 10 minutos tras 5 intentos.'
           else format('PIN incorrecto. %s', public.cadencia_intentos(5 - (p.intentos_fallidos + 1))) end;
    return;
  end if;
  update public.personal set intentos_fallidos = 0, bloqueado_hasta = null where id = p.id;
  return query select p.id, p.nombre, null::text;
end;
$$;

create or replace function public.verificar_codigo(p_slug text, p_telefono text, p_codigo text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; c public.clientes; k public.codigos_verificacion; v_tel text := right(regexp_replace(p_telefono, '\D', '', 'g'), 10);
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  select * into k from public.codigos_verificacion where negocio_id = n.id and telefono = v_tel for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'Pide un código primero.'); end if;
  if k.bloqueado_hasta is not null and k.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos. Espera unos minutos.');
  end if;
  if now() > k.vence_en then return jsonb_build_object('ok', false, 'motivo', 'El código venció. Pide uno nuevo.'); end if;
  if public.cadencia_sha(n.id::text || ':' || regexp_replace(coalesce(p_codigo, ''), '\D', '', 'g')) <> k.codigo_hash then
    update public.codigos_verificacion
       set intentos = intentos + 1,
           bloqueado_hasta = case when intentos + 1 >= 5 then now() + interval '10 minutes' end
     where negocio_id = n.id and telefono = v_tel;
    return jsonb_build_object('ok', false, 'motivo',
      case when k.intentos + 1 >= 5 then 'Demasiados intentos. Espera 10 minutos y pide otro código.'
           else format('Código incorrecto. %s', public.cadencia_intentos(5 - (k.intentos + 1))) end);
  end if;
  delete from public.codigos_verificacion where negocio_id = n.id and telefono = v_tel;
  select * into c from public.clientes where negocio_id = n.id and telefono = v_tel;
  return jsonb_build_object('ok', true, 'token', public.cadencia_nueva_sesion(c.id));
end;
$$;
