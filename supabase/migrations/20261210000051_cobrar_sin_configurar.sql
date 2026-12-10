-- Cobrar sin tener que configurar primero.
--
-- El modelo de abajo estaba bien, el de arriba pedía demasiado. Para anotar
-- que alguien pagó había que haberle puesto antes precio, fecha de arranque y
-- día de cobro; si faltaba uno, no existía el mes y no había dónde apretar.
-- El dueño de la plataforma cobra y después acomoda, no al revés.
--
-- Tres cambios, todos aquí:
--
--  1. El día de cobro deja de escribirse aparte. Es el día del mes en que
--     empezó a pagar, y punto. Un campo menos que llenar y uno menos con el
--     que contradecirse.
--  2. El tablero dice cuál es el próximo pago y qué mes es el que falta, para
--     que el botón de "pagó" sepa solo qué saldar.
--  3. Cambiar el precio corrige los meses que todavía no se cobran, de este
--     mes en adelante. Los de atrás se quedan como se cobraron, y los pagados
--     no se tocan nunca.

-- --- Guardar un negocio -----------------------------------------------------
create or replace function public.admin_guardar_negocio(p_negocio uuid, p_cambios jsonb)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n public.negocios; v_antes int;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;

  select plan_centavos into v_antes from public.negocios where id = p_negocio;

  update public.negocios set
    activo = coalesce((p_cambios->>'activo')::boolean, activo),
    plan_centavos = greatest(0, coalesce((p_cambios->>'plan_centavos')::int, plan_centavos)),
    arranque = coalesce((p_cambios->>'arranque')::date, arranque),
    -- El día del mes sale de la fecha de arranque. Sigue aceptándose aparte
    -- por si algún día hace falta separarlos, pero ya nadie lo manda.
    cobro_dia = least(28, greatest(1, coalesce(
      (p_cambios->>'cobro_dia')::int,
      extract(day from (p_cambios->>'arranque')::date)::int,
      cobro_dia))),
    notas_plataforma = coalesce(p_cambios->>'notas', notas_plataforma)
  where id = p_negocio
  returning * into n;

  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos ese negocio.'); end if;

  -- Los meses que aún no se cobran se acomodan a lo que acaba de quedar: la
  -- fecha de vencimiento siempre, y el monto solo de este mes en adelante.
  update public.cobros k
     set vence_en = public.cadencia_dia_de_cobro(k.periodo, n.cobro_dia),
         monto_centavos = case when k.periodo >= date_trunc('month', current_date)::date
                               then n.plan_centavos else k.monto_centavos end
   where k.negocio_id = n.id
     and k.estado = 'por_cobrar'
     and (k.vence_en <> public.cadencia_dia_de_cobro(k.periodo, n.cobro_dia)
          or (k.periodo >= date_trunc('month', current_date)::date and k.monto_centavos <> n.plan_centavos));

  -- Si acaba de estrenar precio, ya se le pueden generar los meses.
  if coalesce(v_antes, 0) = 0 and n.plan_centavos > 0 then perform public.cadencia_generar_cobros(); end if;

  return jsonb_build_object('ok', true, 'activo', n.activo, 'plan_centavos', n.plan_centavos, 'cobro_dia', n.cobro_dia);
end;
$$;
revoke execute on function public.admin_guardar_negocio(uuid, jsonb) from public, anon;
grant execute on function public.admin_guardar_negocio(uuid, jsonb) to authenticated;

-- --- El tablero -------------------------------------------------------------
create or replace function public.admin_negocios()
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v jsonb; v_mes date := date_trunc('month', now())::date;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  perform public.cadencia_generar_cobros();

  select coalesce(jsonb_agg(x order by x->>'nombre'), '[]'::jsonb) into v from (
    select jsonb_build_object(
      'id', n.id, 'slug', n.slug, 'nombre', n.nombre, 'giro', n.giro,
      'activo', n.activo, 'plan_centavos', n.plan_centavos, 'cobro_dia', n.cobro_dia,
      'arranque', coalesce(n.arranque, n.creado_en::date), 'creado_en', n.creado_en,
      'notas', n.notas_plataforma,
      'dueno', (select m.nombre from public.miembros m where m.negocio_id = n.id and m.rol = 'dueno' order by m.creado_en limit 1),
      -- El correo con el que entra, que es con el que hay que hablarle y el
      -- que hace falta para recuperarle la contraseña. El nombre de arriba
      -- es el que escribió al darse de alta y sirve para poco.
      'correo', (select u.email from public.miembros m join auth.users u on u.id = m.user_id
                  where m.negocio_id = n.id and m.rol = 'dueno' order by m.creado_en limit 1),
      'clientes', (select count(*) from public.clientes c where c.negocio_id = n.id),
      'visitas30', (select count(*) from public.visitas vi where vi.negocio_id = n.id and vi.en > now() - interval '30 days' and vi.deshecha_en is null),
      -- Cuántas filas se va a tener que traer el panel de este dueño. El
      -- panel carga las visitas de 400 días para que Análisis pueda enseñar
      -- "año" y "todo"; pasadas unas diez mil, eso se nota al abrir. No es
      -- un error, es peso: sirve para avisar antes de que moleste.
      'visitas400', (select count(*) from public.visitas vi where vi.negocio_id = n.id and vi.en > now() - interval '400 days' and vi.deshecha_en is null),
      'ultima_visita', (select max(vi.en) from public.visitas vi where vi.negocio_id = n.id and vi.deshecha_en is null),
      'pagado_este_mes', exists (select 1 from public.cobros k where k.negocio_id = n.id and k.periodo = v_mes and k.estado <> 'por_cobrar'),
      -- Lo que debe, en pesos y en meses, y desde cuándo.
      'debe_centavos', coalesce((select sum(k.monto_centavos) from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar'), 0),
      'meses_debiendo', (select count(*) from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar'),
      'debe_desde', (select min(k.vence_en) from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar'),
      'vencido', exists (select 1 from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar' and k.vence_en < current_date),
      -- El mes que toca saldar: el más viejo sin pagar. Con esto el botón de
      -- "pagó" no tiene que preguntar nada.
      'mes_por_cobrar', (select min(k.periodo) from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar'),
      -- Y la fecha del próximo pago: la del mes que debe, o —si está al
      -- corriente— la del mes que sigue. Cuando todavía no arranca, la de su
      -- primer mes, que es el día en que se le acaba la prueba.
      'proximo_cobro', coalesce(
        (select min(k.vence_en) from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar'),
        public.cadencia_dia_de_cobro(
          greatest(
            date_trunc('month', coalesce(n.arranque, n.creado_en::date))::date,
            ((coalesce((select max(k.periodo) from public.cobros k where k.negocio_id = n.id), v_mes)) + interval '1 month')::date
          ), n.cobro_dia)),
      'ultimo_pago', (select jsonb_build_object('periodo', k.periodo, 'monto_centavos', k.monto_centavos, 'pagado_en', k.pagado_en)
                        from public.cobros k where k.negocio_id = n.id and k.estado = 'pagado' order by k.periodo desc limit 1),
      'meses_pagados', (select count(*) from public.cobros k where k.negocio_id = n.id and k.estado = 'pagado')
    ) as x
      from public.negocios n
  ) t;
  return v;
end;
$$;
revoke execute on function public.admin_negocios() from public, anon;
grant execute on function public.admin_negocios() to authenticated;

-- Los que ya están dados de alta traían el día de cobro a mano, casi todos en
-- 1 porque fue el que quedó por omisión. Se pone el de su fecha de arranque,
-- que es la regla de ahora, y se corrigen las fechas de los meses sin cobrar.
update public.negocios
   set cobro_dia = least(28, greatest(1, extract(day from coalesce(arranque, creado_en::date))::int))
 where cobro_dia is distinct from least(28, greatest(1, extract(day from coalesce(arranque, creado_en::date))::int));

update public.cobros k
   set vence_en = public.cadencia_dia_de_cobro(k.periodo, n.cobro_dia)
  from public.negocios n
 where n.id = k.negocio_id
   and k.estado = 'por_cobrar'
   and k.vence_en <> public.cadencia_dia_de_cobro(k.periodo, n.cobro_dia);

comment on column public.negocios.cobro_dia is
  'El día del mes en que se le cobra. Sale solo del día de `arranque`; el tablero ya no lo pide aparte.';
