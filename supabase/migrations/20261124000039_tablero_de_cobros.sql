-- El tablero de cadencia, leyendo los cobros.
--
-- "¿Quién me debe y desde cuándo?" deja de ser una resta mental: es la suma
-- de sus cobros sin saldar y la fecha del más viejo.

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
      'clientes', (select count(*) from public.clientes c where c.negocio_id = n.id),
      'visitas30', (select count(*) from public.visitas vi where vi.negocio_id = n.id and vi.en > now() - interval '30 days' and vi.deshecha_en is null),
      'ultima_visita', (select max(vi.en) from public.visitas vi where vi.negocio_id = n.id and vi.deshecha_en is null),
      'pagado_este_mes', exists (select 1 from public.cobros k where k.negocio_id = n.id and k.periodo = v_mes and k.estado <> 'por_cobrar'),
      -- Lo que debe, en pesos y en meses, y desde cuándo.
      'debe_centavos', coalesce((select sum(k.monto_centavos) from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar'), 0),
      'meses_debiendo', (select count(*) from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar'),
      'debe_desde', (select min(k.vence_en) from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar'),
      'vencido', exists (select 1 from public.cobros k where k.negocio_id = n.id and k.estado = 'por_cobrar' and k.vence_en < current_date),
      'ultimo_pago', (select jsonb_build_object('periodo', k.periodo, 'monto_centavos', k.monto_centavos, 'pagado_en', k.pagado_en)
                        from public.cobros k where k.negocio_id = n.id and k.estado = 'pagado' order by k.periodo desc limit 1),
      'meses_pagados', (select count(*) from public.cobros k where k.negocio_id = n.id and k.estado = 'pagado')
    ) as x
      from public.negocios n
  ) t;
  return v;
end;
$$;

-- Saldar un cobro. Si el mes todavía no tenía cobro (un adelanto, o un
-- negocio que acaba de arrancar), se crea al vuelo.
create or replace function public.admin_pago(p_negocio uuid, p_periodo date, p_monto integer,
                                             p_metodo text default null, p_nota text default null,
                                             p_referencia text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_mes date := date_trunc('month', coalesce(p_periodo, now()))::date; n public.negocios;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into n from public.negocios where id = p_negocio;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos ese negocio.'); end if;

  insert into public.cobros (negocio_id, periodo, monto_centavos, vence_en, estado, pagado_en, metodo, nota, referencia, registrado_por)
  values (p_negocio, v_mes, greatest(0, coalesce(p_monto, n.plan_centavos)),
          public.cadencia_dia_de_cobro(v_mes, n.cobro_dia), 'pagado', now(),
          nullif(trim(coalesce(p_metodo, '')), ''), nullif(trim(coalesce(p_nota, '')), ''),
          nullif(trim(coalesce(p_referencia, '')), ''), auth.uid())
  on conflict (negocio_id, periodo) do update
    set estado = 'pagado', pagado_en = now(),
        monto_centavos = greatest(0, coalesce(p_monto, cobros.monto_centavos)),
        metodo = nullif(trim(coalesce(p_metodo, '')), ''), nota = nullif(trim(coalesce(p_nota, '')), ''),
        referencia = coalesce(nullif(trim(coalesce(p_referencia, '')), ''), cobros.referencia),
        registrado_por = auth.uid();

  return jsonb_build_object('ok', true, 'periodo', v_mes);
end;
$$;
revoke execute on function public.admin_pago(uuid, date, integer, text, text, text) from public, anon;
grant execute on function public.admin_pago(uuid, date, integer, text, text, text) to authenticated;

-- Perdonar un mes: el negocio no lo debe y queda escrito por qué. Sirve para
-- los meses en pausa y para las cortesías, que si no se registran terminan
-- discutidas por WhatsApp seis meses después.
create or replace function public.admin_perdonar(p_negocio uuid, p_periodo date, p_nota text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_mes date := date_trunc('month', coalesce(p_periodo, now()))::date; n public.negocios;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  select * into n from public.negocios where id = p_negocio;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'No encontramos ese negocio.'); end if;

  insert into public.cobros (negocio_id, periodo, monto_centavos, vence_en, estado, nota, registrado_por)
  values (p_negocio, v_mes, n.plan_centavos, public.cadencia_dia_de_cobro(v_mes, n.cobro_dia), 'perdonado',
          nullif(trim(coalesce(p_nota, '')), ''), auth.uid())
  on conflict (negocio_id, periodo) do update
    set estado = 'perdonado', pagado_en = null, metodo = null,
        nota = nullif(trim(coalesce(p_nota, '')), ''), registrado_por = auth.uid();
  return jsonb_build_object('ok', true, 'periodo', v_mes);
end;
$$;
revoke execute on function public.admin_perdonar(uuid, date, text) from public, anon;
grant execute on function public.admin_perdonar(uuid, date, text) to authenticated;

-- El estado de cuenta de un negocio: todos sus meses, pagados y sin pagar.
create or replace function public.admin_cobros(p_negocio uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v jsonb;
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  perform public.cadencia_generar_cobros();
  select coalesce(jsonb_agg(jsonb_build_object(
           'periodo', k.periodo, 'monto_centavos', k.monto_centavos, 'vence_en', k.vence_en,
           'estado', k.estado, 'pagado_en', k.pagado_en, 'metodo', k.metodo,
           'referencia', k.referencia, 'nota', k.nota) order by k.periodo desc), '[]'::jsonb)
    into v from public.cobros k where k.negocio_id = p_negocio;
  return v;
end;
$$;
revoke execute on function public.admin_cobros(uuid) from public, anon;
grant execute on function public.admin_cobros(uuid) to authenticated;

-- Deshacer: un pago mal registrado vuelve a quedar por cobrar.
create or replace function public.admin_borrar_pago(p_negocio uuid, p_periodo date)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.cadencia_es_admin() then raise exception 'Sin permiso.' using errcode = '42501'; end if;
  update public.cobros
     set estado = 'por_cobrar', pagado_en = null, metodo = null, referencia = null, registrado_por = auth.uid()
   where negocio_id = p_negocio and periodo = date_trunc('month', p_periodo)::date;
  return jsonb_build_object('ok', found);
end;
$$;
revoke execute on function public.admin_borrar_pago(uuid, date) from public, anon;
grant execute on function public.admin_borrar_pago(uuid, date) to authenticated;

-- La versión vieja de admin_pago, sin folio, se retira: con dos iguales la
-- llamada se vuelve ambigua y Postgres no adivina cuál quieres.
drop function if exists public.admin_pago(uuid, date, integer, text, text);
