-- Revisa vencimientos de saldo todos los días a las 3:05 a.m. de Hermosillo (10:05 UTC),
-- aunque nadie abra la app.
create extension if not exists pg_cron;

select cron.schedule(
  'cadencia-vencimientos-diarios',
  '5 10 * * *',
  $$ select public.aplicar_vencimientos(null); $$
);
