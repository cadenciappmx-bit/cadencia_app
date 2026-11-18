-- Contar cuántas veces se abre la página del local, no solo los botones.
-- Es el dato que falta para saber de cada 100 que tocan el stand, cuántos se unen.
alter table public.toques drop constraint toques_boton_check;
alter table public.toques add constraint toques_boton_check
  check (boton in ('abrir', 'menu', 'servicios', 'wifi', 'unirme', 'opinar', 'ubicacion', 'redes', 'agendar'));
