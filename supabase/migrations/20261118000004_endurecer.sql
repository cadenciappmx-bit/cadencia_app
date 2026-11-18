-- Ajustes de seguridad tras la revisión del asesor de Supabase.

-- 1) search_path fijo en funciones de cálculo.
alter function public.cadencia_ganancia(jsonb, numeric) set search_path = '';
alter function public.cadencia_requiere_monto(jsonb, jsonb) set search_path = '';

-- 2) Desde la app, aplicar vencimientos solo para un negocio propio.
--    La corrida global (p_negocio = null) queda para el trabajo diario de pg_cron.
create or replace function public.aplicar_vencimientos(p_negocio uuid default null)
returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_total int := 0; v_vencido int; v_cash boolean;
begin
  if auth.uid() is not null then
    if p_negocio is null or not public.cadencia_es_miembro(p_negocio) then
      raise exception 'Sin permiso.' using errcode = '42501';
    end if;
  end if;
  for r in
    select c.id, c.negocio_id, n.lealtad from public.clientes c join public.negocios n on n.id = c.negocio_id
     where (p_negocio is null or c.negocio_id = p_negocio)
       and coalesce((n.lealtad->'vence'->>'activo')::boolean, false)
       and (c.saldo > 0 or c.saldo_centavos > 0)
  loop
    select vencido into v_vencido from public.cadencia_vencimiento(r.id);
    if v_vencido > 0 then
      v_cash := r.lealtad->>'mecanica' = 'cashback';
      if v_cash then
        update public.clientes set saldo_centavos = greatest(0, saldo_centavos - v_vencido) where id = r.id;
      else
        update public.clientes set saldo = greatest(0, saldo - v_vencido) where id = r.id;
      end if;
      insert into public.canjes (negocio_id, cliente_id, descripcion, puntos, centavos, tipo)
      values (r.negocio_id, r.id,
              case when v_cash then format('Vencieron $%s', to_char(v_vencido / 100.0, 'FM999990.00'))
                   else format('Vencieron %s', v_vencido) end,
              case when v_cash then null else v_vencido end,
              case when v_cash then v_vencido end,
              'vencimiento');
      v_total := v_total + 1;
    end if;
  end loop;
  return v_total;
end;
$$;
revoke execute on function public.aplicar_vencimientos(uuid) from public, anon;
grant execute on function public.aplicar_vencimientos(uuid) to authenticated;
