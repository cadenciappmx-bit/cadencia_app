-- Facturación: el cobro existe aunque nadie lo pague.
--
-- Hasta hoy solo se guardaba el pago. Un negocio "debía" si no tenía pago de
-- este mes, y eso se cae en cuanto la realidad se complica: uno que arrancó
-- el día 20, uno que lleva tres meses sin pagar, uno que estuvo en pausa.
-- No había manera de contestar "¿quién me debe y desde cuándo?" sin hacer
-- cuentas a mano, que es justo lo que este tablero vino a quitar.
--
-- Ahora el cobro se crea solo, mes con mes, y el pago lo salda. Lo que debe
-- un negocio es la suma de sus cobros sin saldar, con su fecha. Eso vale
-- igual si paga por transferencia, en efectivo o, el día que lo conectemos,
-- con cargo automático: el cobro es el mismo, cambia quién lo salda.

create table if not exists public.cobros (
  id             uuid primary key default gen_random_uuid(),
  negocio_id     uuid not null references public.negocios(id) on delete cascade,
  periodo        date not null,                    -- primer día del mes que se cobra
  monto_centavos int  not null check (monto_centavos >= 0),
  vence_en       date not null,
  estado         text not null default 'por_cobrar' check (estado in ('por_cobrar', 'pagado', 'perdonado')),
  pagado_en      timestamptz,
  metodo         text,
  referencia     text,                             -- el folio del proveedor, cuando lo haya
  nota           text,
  registrado_por uuid,
  creado_en      timestamptz not null default now(),
  unique (negocio_id, periodo)
);
create index if not exists cobros_pendientes on public.cobros (negocio_id, periodo) where estado = 'por_cobrar';

alter table public.cobros enable row level security;
grant select on public.cobros to authenticated;
-- Lo que un negocio le paga a cadencia lo ve su dueño y cadencia. Un
-- encargado no: no es asunto suyo.
drop policy if exists cobros_dueno on public.cobros;
create policy cobros_dueno on public.cobros
  for select to authenticated using (public.cadencia_es_miembro(negocio_id) or public.cadencia_es_admin());

-- El día de cobro de un mes. Los días 29, 30 y 31 no existen en todos los
-- meses; el tope de 28 ya está en la columna, pero esto no se confía.
create or replace function public.cadencia_dia_de_cobro(p_mes date, p_dia int)
returns date
language sql immutable as $$
  select p_mes + (least(greatest(coalesce(p_dia, 1), 1), extract(day from (date_trunc('month', p_mes) + interval '1 month - 1 day'))::int) - 1);
$$;

-- Crear los cobros que falten, de cada negocio activo con precio, desde que
-- arrancó hasta hoy. Es idempotente: correrla dos veces no cobra dos veces.
--
-- El primer mes se cobra completo aunque haya arrancado el día 20. Es una
-- decisión, no un olvido: partir el primer mes a prorrata suena justo y en la
-- práctica solo genera dudas por veinte pesos. Si un mes no se quiere cobrar,
-- se perdona, que queda escrito.
create or replace function public.cadencia_generar_cobros(p_hasta date default current_date)
returns int
language plpgsql security definer set search_path = public, extensions as $$
declare n record; v_mes date; v_tope date; v_nuevos int := 0;
begin
  v_tope := date_trunc('month', p_hasta)::date;
  for n in
    select id, plan_centavos, cobro_dia, coalesce(arranque, creado_en::date) as desde
      from public.negocios
     where activo and plan_centavos > 0
  loop
    v_mes := date_trunc('month', n.desde)::date;
    while v_mes <= v_tope loop
      insert into public.cobros (negocio_id, periodo, monto_centavos, vence_en)
      values (n.id, v_mes, n.plan_centavos, public.cadencia_dia_de_cobro(v_mes, n.cobro_dia))
      on conflict (negocio_id, periodo) do nothing;
      if found then v_nuevos := v_nuevos + 1; end if;
      v_mes := (v_mes + interval '1 month')::date;
    end loop;
  end loop;
  return v_nuevos;
end;
$$;
revoke execute on function public.cadencia_generar_cobros(date) from public, anon, authenticated;

-- Lo que ya estaba cobrado a mano se trae tal cual: el historial no se pierde
-- ni se vuelve a cobrar.
insert into public.cobros (negocio_id, periodo, monto_centavos, vence_en, estado, pagado_en, metodo, nota, registrado_por)
select p.negocio_id, p.periodo, p.monto_centavos,
       public.cadencia_dia_de_cobro(p.periodo, n.cobro_dia), 'pagado', p.pagado_en, p.metodo, p.nota, p.registrado_por
  from public.pagos p join public.negocios n on n.id = p.negocio_id
on conflict (negocio_id, periodo) do nothing;

select public.cadencia_generar_cobros();

comment on table public.pagos is
  'Histórico: los pagos de antes de que existieran los cobros. Ya migrados a public.cobros, que es de donde se lee.';
