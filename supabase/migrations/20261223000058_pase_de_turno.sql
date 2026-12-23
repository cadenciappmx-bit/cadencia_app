-- El turno aguanta las recargas.
--
-- El problema, reportado desde un mostrador: el turno vivía SOLO en memoria.
-- Cualquier cosa lo borraba —recargar, abrir el link en otra pestaña, o que
-- Safari del iPhone tire la pestaña por falta de memoria, que es justo lo que
-- pasa mientras la cámara está abierta—. Un dueño contó que tiene que meter
-- el perfil del operador "una, dos, hasta tres veces" por venta, con el
-- cliente esperando en la caja.
--
-- La salida fácil sería guardar el PIN en el teléfono. No: un PIN en texto
-- plano en un aparato compartido del mostrador deja de ser un PIN.
--
-- Aquí se emite un PASE: el servidor da una cadena al azar, el navegador
-- guarda el pase y no el PIN, y el pase se puede caducar y cerrar desde la
-- base. Caduca a las 14 horas sin usarse, y cada movimiento lo renueva: eso
-- cubre un día de trabajo completo y se apaga en la noche, que es lo correcto
-- para un turno.
--
-- El pase viaja en `p_pin`, en el lugar donde iba el PIN. Se distinguen por su
-- forma —el PIN son 4 dígitos, el pase 64 hexadecimales— y así NINGUNA de las
-- doce funciones que sellan, canjean, deshacen o entregan cambia de firma.

create table if not exists public.turnos (
  token_hash  text primary key,
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  personal_id uuid not null references public.personal(id) on delete cascade,
  creado_en   timestamptz not null default now(),
  ultima_en   timestamptz not null default now(),
  vence_en    timestamptz not null
);
create index if not exists turnos_personal on public.turnos (personal_id);
create index if not exists turnos_vence on public.turnos (vence_en);

-- Nadie la toca de fuera: ni select. Solo las funciones de aquí abajo, que
-- corren como dueñas. Sin grants no hay API que la exponga.
alter table public.turnos enable row level security;

-- Abrir un pase. De paso barre los vencidos, que es la única limpieza que
-- esta tabla necesita.
create or replace function public.cadencia_nuevo_turno(p_negocio uuid, p_personal uuid)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from public.turnos where vence_en < now();
  insert into public.turnos (token_hash, negocio_id, personal_id, vence_en)
  values (public.cadencia_sha(v_token), p_negocio, p_personal, now() + interval '14 hours');
  return v_token;
end;
$$;
revoke execute on function public.cadencia_nuevo_turno(uuid, uuid) from public, anon, authenticated;

create or replace function public.cadencia_quien_atiende(p_negocio uuid, p_personal uuid, p_pin text)
returns table (personal_id uuid, nombre text, error text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  p public.personal;
  tu public.turnos;
  v_exige boolean;
begin
  -- ¿Es un pase de turno y no un PIN? Se sabe por la forma, y así los que
  -- llaman aquí no se enteran del cambio.
  if p_pin ~ '^[0-9a-f]{64}$' then
    select * into tu from public.turnos where token_hash = public.cadencia_sha(p_pin);
    if not found or tu.vence_en < now() or tu.negocio_id <> p_negocio then
      return query select null::uuid, null::text, 'Tu turno se cerró. Vuelve a elegir quién atiende.'::text; return;
    end if;
    -- El pase manda sobre quién atiende; si además vino un nombre, tiene que
    -- ser el mismo. Nadie sella a nombre de otro con un pase prestado.
    if p_personal is not null and p_personal <> tu.personal_id then
      return query select null::uuid, null::text, 'Ese pase no es de esa persona.'::text; return;
    end if;
    select * into p from public.personal where id = tu.personal_id and negocio_id = p_negocio;
    if not found or not p.activo then
      delete from public.turnos where token_hash = tu.token_hash;
      return query select null::uuid, null::text, 'Ese empleado no está activo.'::text; return;
    end if;
    -- Cada movimiento lo renueva: en un día de trabajo nunca se vence.
    update public.turnos set ultima_en = now(), vence_en = now() + interval '14 hours'
     where token_hash = tu.token_hash;
    return query select p.id, p.nombre, null::text; return;
  end if;

  -- ---------------------------------------------- de aquí abajo, lo de antes
  select coalesce((n.reglas->>'pinObligatorio')::boolean, true) into v_exige
    from public.negocios n where n.id = p_negocio;
  v_exige := coalesce(v_exige, true);

  if p_personal is null then
    if v_exige then
      return query select null::uuid, null::text, 'Elige quién atiende y escribe su PIN.'::text; return;
    end if;
    return query select null::uuid, (select m.nombre from public.miembros m where m.negocio_id = p_negocio and m.user_id = auth.uid()), null::text;
    return;
  end if;

  select * into p from public.personal where id = p_personal and negocio_id = p_negocio for update;
  if not found or not p.activo then
    return query select null::uuid, null::text, 'Ese empleado no está activo.'::text; return;
  end if;

  if not v_exige then
    return query select p.id, p.nombre, null::text; return;
  end if;

  if p.bloqueado_hasta is not null and p.bloqueado_hasta > now() then
    return query select null::uuid, null::text,
      format('PIN bloqueado por intentos fallidos. Intenta en %s min.', ceil(extract(epoch from p.bloqueado_hasta - now()) / 60)::int); return;
  end if;
  if p_pin is null then
    return query select null::uuid, null::text, 'Escribe tu PIN para continuar.'::text; return;
  end if;
  if p.pin_hash <> extensions.crypt(p_pin, p.pin_hash) then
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

-- Empezar turno: valida como siempre y además entrega el pase.
CREATE OR REPLACE FUNCTION public.verificar_pin(p_negocio uuid, p_personal uuid, p_pin text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v record;
begin
  if not public.cadencia_es_miembro(p_negocio, array['dueno','gerente']) then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into v from public.cadencia_quien_atiende(p_negocio, p_personal, p_pin);
  if v.error is not null then return jsonb_build_object('ok', false, 'motivo', v.error); end if;
  return jsonb_build_object(
    'ok', true, 'nombre', v.nombre, 'personal_id', v.personal_id,
    -- Sin empleado (PIN apagado y atendiendo el dueño) no hay pase que dar.
    'turno', case when v.personal_id is not null then public.cadencia_nuevo_turno(p_negocio, v.personal_id) end);
end;
$function$;

-- Al abrir la página: ¿el pase guardado sigue vivo? Contesta sin emitir otro,
-- para no andar rotando pases en cada carga.
create or replace function public.turno_vigente(p_turno text)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare tu public.turnos; p public.personal;
begin
  if p_turno is null or p_turno !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false); end if;
  select * into tu from public.turnos where token_hash = public.cadencia_sha(p_turno);
  if not found or tu.vence_en < now() then return jsonb_build_object('ok', false); end if;
  if not public.cadencia_es_miembro(tu.negocio_id, array['dueno','gerente']) then
    return jsonb_build_object('ok', false);
  end if;
  select * into p from public.personal where id = tu.personal_id;
  if not found or not p.activo then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'nombre', p.nombre, 'personal_id', p.id, 'negocio_id', tu.negocio_id);
end;
$$;
revoke execute on function public.turno_vigente(text) from public, anon;
grant execute on function public.turno_vigente(text) to authenticated;

-- Cerrar turno de verdad: el pase deja de servir, no solo se olvida.
create or replace function public.cerrar_turno(p_turno text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare tu public.turnos;
begin
  if p_turno is null or p_turno !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', true); end if;
  select * into tu from public.turnos where token_hash = public.cadencia_sha(p_turno);
  if not found then return jsonb_build_object('ok', true); end if;
  if not public.cadencia_es_miembro(tu.negocio_id, array['dueno','gerente']) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  delete from public.turnos where token_hash = tu.token_hash;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.cerrar_turno(text) from public, anon;
grant execute on function public.cerrar_turno(text) to authenticated;
