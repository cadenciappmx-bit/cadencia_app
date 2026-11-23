-- Al invertir el valor por omisión quedaron dueño-solo diez reglas de lectura
-- que no tenían por qué. Se reparten a conciencia, una por una:
--
--   · el mostrador las necesita        → dueño y gerente
--   · son del negocio, no del local    → dueño y gerente, pero de su sucursal
--   · son dinero entre cadencia y él   → solo el dueño

-- Paquetes: el mostrador descuenta sesiones. Sin esto no podría atender.
drop policy if exists paquetes_leer on public.paquetes_cliente;
create policy paquetes_leer on public.paquetes_cliente
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

-- Opiniones y quejas: las atiende quien está en el local.
drop policy if exists opiniones_leer on public.opiniones;
create policy opiniones_leer on public.opiniones
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));
drop policy if exists opiniones_atender on public.opiniones;
create policy opiniones_atender on public.opiniones
  for update to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

-- A quién ya le escribieron, para no escribirle dos veces.
drop policy if exists contactos_leer on public.contactos;
create policy contactos_leer on public.contactos
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));
drop policy if exists contactos_borrar on public.contactos;
create policy contactos_borrar on public.contactos
  for delete to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

-- Los avisos que ya se mandaron, para no repetirse.
drop policy if exists avisos_dueno on public.avisos;
create policy avisos_dueno on public.avisos
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));
drop policy if exists avisos_personales_dueno on public.avisos_personales;
create policy avisos_personales_dueno on public.avisos_personales
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

-- Los pases guardados, para poder avisarles.
drop policy if exists pases_apple_dueno on public.pases_apple;
create policy pases_apple_dueno on public.pases_apple
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

-- Cuántos tocaron el stand: es de cada local.
drop policy if exists toques_leer on public.toques;
create policy toques_leer on public.toques
  for select to authenticated using (public.cadencia_es_miembro(negocio_id, array['dueno','gerente']));

-- Y lo que no es suyo: lo que el negocio le paga a cadencia. Queda como está,
-- con el valor por omisión, que ahora es solo el dueño.
