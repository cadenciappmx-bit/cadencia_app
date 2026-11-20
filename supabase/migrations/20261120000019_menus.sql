-- El menú (o la carta, o la lista de precios) deja de viajar dentro del
-- negocio.
--
-- Hasta hoy, un PDF subido se guardaba como texto dentro de `negocios.config`.
-- Eso significa que cada vez que un cliente abre la página del local —y cada
-- vez que se arma su pase de la cartera, que lee lo mismo— se descarga el PDF
-- entero aunque nadie lo abra. Con un menú de 1.5 MB, eso es una página lenta
-- para todos.
--
-- Ahora el archivo vive en el almacenamiento y en el negocio solo queda su
-- dirección.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menus', 'menus', true, 8388608,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Leer: cualquiera. Es el menú; está hecho para enseñarse.
drop policy if exists "menus se leen" on storage.objects;
create policy "menus se leen" on storage.objects
  for select using (bucket_id = 'menus');

-- Escribir: solo dentro de su propia carpeta, que es su identificador de
-- usuario. Así nadie puede pisar el menú de otro negocio.
drop policy if exists "menus se suben" on storage.objects;
create policy "menus se suben" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menus' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "menus se reemplazan" on storage.objects;
create policy "menus se reemplazan" on storage.objects
  for update to authenticated
  using (bucket_id = 'menus' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'menus' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "menus se borran" on storage.objects;
create policy "menus se borran" on storage.objects
  for delete to authenticated
  using (bucket_id = 'menus' and (storage.foldername(name))[1] = auth.uid()::text);
