-- El tablero necesita el correo del dueño, no solo su nombre.
--
-- Es el dato que hace falta para hablarle, para reconocer su cuenta y para
-- recuperarle la contraseña, y era justo el que no estaba a la vista.

CREATE OR REPLACE FUNCTION public.admin_negocios()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
      'ultimo_pago', (select jsonb_build_object('periodo', k.periodo, 'monto_centavos', k.monto_centavos, 'pagado_en', k.pagado_en)
                        from public.cobros k where k.negocio_id = n.id and k.estado = 'pagado' order by k.periodo desc limit 1),
      'meses_pagados', (select count(*) from public.cobros k where k.negocio_id = n.id and k.estado = 'pagado')
    ) as x
      from public.negocios n
  ) t;
  return v;
end;
$function$
;
