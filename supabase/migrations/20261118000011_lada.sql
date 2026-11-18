-- Teléfonos de cualquier país.
--
-- Antes la columna exigía 10 dígitos y todo daba por hecho México. Ahora se
-- guarda el número completo con su lada (formato internacional, solo dígitos:
-- 526621234567). Para no adivinar, la regla es simple: si el número viene con
-- "+" es internacional y se respeta; si no, se le pone la lada del negocio.
--
-- Hermosillo está a dos horas de la frontera: un cliente con número de Estados
-- Unidos no es un caso raro.

-- 1) Los números que ya existen son mexicanos (la regla vieja lo garantizaba).
alter table public.clientes drop constraint if exists clientes_telefono_check;
update public.clientes set telefono = '52' || telefono where telefono ~ '^[0-9]{10}$';
alter table public.clientes add constraint clientes_telefono_check check (telefono ~ '^[0-9]{8,15}$');

-- 2) La lada del negocio, con México por omisión.
create or replace function public.cadencia_lada(n public.negocios)
returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(regexp_replace(coalesce(n.config->>'lada', ''), '\D', '', 'g'), ''), '52');
$$;

-- 3) Normalizar lo que escribe la gente.
create or replace function public.cadencia_tel(p_tel text, p_lada text)
returns text
language plpgsql immutable set search_path = '' as $$
declare v_d text := regexp_replace(coalesce(p_tel, ''), '\D', '', 'g');
begin
  if v_d = '' then return ''; end if;
  -- Con "+" adelante, el número ya trae su lada.
  if btrim(coalesce(p_tel, '')) like '+%' then return left(v_d, 15); end if;
  return left(coalesce(p_lada, '52') || v_d, 15);
end;
$$;

revoke execute on function public.cadencia_lada(public.negocios) from public, anon;
revoke execute on function public.cadencia_tel(text, text) from public, anon;

-- 4) Las funciones que reciben teléfonos, ahora con la lada del negocio.
--    Se parten de las versiones vigentes, para no deshacer el freno por IP
--    ni la redacción de los intentos.

create or replace function public.unirse(p_slug text, p_nombre text, p_telefono text, p_cumple text, p_acepta boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare n public.negocios; c public.clientes; v_tel text; v_codigo text;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  v_tel := public.cadencia_tel(p_telefono, public.cadencia_lada(n));
  -- Freno contra registros masivos (ver public.cadencia_limite).
  if not public.cadencia_limite('unirse:' || n.id::text || ':' || public.cadencia_ip(), 60, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'Hubo demasiados registros desde esta conexión. Pídele ayuda a quien te atiende.');
  end if;
  if not public.cadencia_limite('unirse-negocio:' || n.id::text, 300, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'El sistema está recibiendo demasiados registros. Intenta en un rato.');
  end if;
  if not coalesce(p_acepta, false) then return jsonb_build_object('ok', false, 'motivo', 'Necesitamos tu permiso para guardar tu tarjeta.'); end if;
  if exists (select 1 from public.clientes where negocio_id = n.id and telefono = v_tel) then
    return jsonb_build_object('ok', false, 'existe', true);
  end if;
  loop
    v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from public.clientes where negocio_id = n.id and codigo = v_codigo);
  end loop;
  insert into public.clientes (negocio_id, codigo, nombre, telefono, cumple, acepta_privacidad)
  values (n.id, v_codigo, trim(p_nombre), v_tel, p_cumple, true)
  returning * into c;
  insert into public.toques (negocio_id, boton) values (n.id, 'unirme');
  return jsonb_build_object('ok', true, 'token', public.cadencia_nueva_sesion(c.id));
end;
$function$;


create or replace function public.pedir_codigo(p_slug text, p_telefono text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare n public.negocios; c public.clientes; k public.codigos_verificacion;
        v_tel text; v_codigo text;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  v_tel := public.cadencia_tel(p_telefono, public.cadencia_lada(n));
  -- Freno contra adivinar qué teléfonos están registrados (ver public.cadencia_limite).
  if not public.cadencia_limite('codigo:' || n.id::text || ':' || public.cadencia_ip(), 30, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos desde esta conexión. Prueba en un rato.');
  end if;
  if not public.cadencia_limite('codigo-negocio:' || n.id::text, 200, interval '1 hour') then
    return jsonb_build_object('ok', false, 'motivo', 'El sistema está recibiendo demasiadas solicitudes. Intenta en un rato.');
  end if;
  select * into c from public.clientes where negocio_id = n.id and telefono = v_tel;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'notfound'); end if;
  select * into k from public.codigos_verificacion where negocio_id = n.id and telefono = v_tel;
  if found and k.bloqueado_hasta is not null and k.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos. Prueba de nuevo en unos minutos.');
  end if;
  if found and now() - k.enviado_en < interval '30 seconds' then
    return jsonb_build_object('ok', false, 'motivo', 'Espera unos segundos para pedir otro código.');
  end if;
  v_codigo := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
  insert into public.codigos_verificacion (negocio_id, telefono, codigo_hash, enviado_en, vence_en, intentos, bloqueado_hasta)
  values (n.id, v_tel, public.cadencia_sha(n.id::text || ':' || v_codigo), now(), now() + interval '10 minutes', 0, null)
  on conflict (negocio_id, telefono) do update
    set codigo_hash = excluded.codigo_hash, enviado_en = excluded.enviado_en, vence_en = excluded.vence_en,
        intentos = 0, bloqueado_hasta = null;
  return jsonb_build_object('ok', true, 'nombre', split_part(c.nombre, ' ', 1),
                            'enmascarado', '•••• ' || right(v_tel, 4))
         || case when coalesce((n.config->>'modoDemo')::boolean, false) then jsonb_build_object('codigo_demo', v_codigo) else '{}'::jsonb end;
end;
$function$;


create or replace function public.verificar_codigo(p_slug text, p_telefono text, p_codigo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare n public.negocios; c public.clientes; k public.codigos_verificacion; v_tel text;
begin
  select * into n from public.negocios where slug = lower(p_slug);
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos este local.'); end if;
  v_tel := public.cadencia_tel(p_telefono, public.cadencia_lada(n));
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
$function$;


create or replace function public.cambiar_telefono(p_cliente uuid, p_telefono text, p_personal uuid DEFAULT NULL::uuid, p_pin text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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

  -- Las sesiones y los códigos del número viejo dejan de servir.
  delete from public.sesiones_cliente where cliente_id = c.id;
  delete from public.codigos_verificacion where negocio_id = c.negocio_id and telefono = c.telefono;

  return jsonb_build_object('ok', true, 'telefono_final', right(v_tel, 4), 'atendio', v_quien.nombre);
end;
$function$;

