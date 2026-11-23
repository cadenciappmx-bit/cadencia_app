-- Quién puede subir el menú de quién. Se revierte al final.
do $$
declare
  yo uuid := gen_random_uuid(); otro uuid := gen_random_uuid(); out jsonb := '{}'::jsonb;
begin
  -- En un Postgres de escritorio no existe el almacenamiento de Supabase: esta
  -- prueba solo corre contra la base real.
  if not exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    raise exception 'RESULTADO %', jsonb_pretty(jsonb_build_object('saltada', 'aquí no hay almacenamiento'));
  end if;

  insert into auth.users (id, aud, role, email) values (yo, 'authenticated', 'authenticated', 'menu1@cadencia.test'),
                                                       (otro, 'authenticated', 'authenticated', 'menu2@cadencia.test');
  perform set_config('request.jwt.claims', json_build_object('sub', yo, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1) En mi carpeta sí
  begin
    insert into storage.objects (bucket_id, name, owner) values ('menus', yo::text || '/carta.pdf', yo);
    out := out || jsonb_build_object('1_en_mi_carpeta', 'subió');
  exception when insufficient_privilege then out := out || jsonb_build_object('1_en_mi_carpeta', 'bloqueado'); end;

  -- 2) En la de otro, no
  begin
    insert into storage.objects (bucket_id, name, owner) values ('menus', otro::text || '/robado.pdf', yo);
    out := out || jsonb_build_object('2_en_la_de_otro', 'subió');
  exception when insufficient_privilege then out := out || jsonb_build_object('2_en_la_de_otro', 'bloqueado'); end;

  -- (Borrar no se prueba aquí: Supabase no deja borrar objetos con SQL
  --  directo, hay que pasar por su API de almacenamiento.)

  -- 4) Cualquiera lo puede leer: es un menú
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'reset role';
  insert into storage.objects (bucket_id, name) values ('menus', yo::text || '/publico.pdf');
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('5_anon_lo_lee', (select count(*) = 1 from storage.objects where name = yo::text || '/publico.pdf'));
  begin
    insert into storage.objects (bucket_id, name) values ('menus', 'colado/x.pdf');
    out := out || jsonb_build_object('6_anon_sube', 'subió');
  exception when insufficient_privilege then out := out || jsonb_build_object('6_anon_sube', 'bloqueado'); end;

  execute 'reset role';
  out := out || jsonb_build_object('7_el_balde', (select jsonb_build_object('publico', public, 'tope_mb', round(file_size_limit/1048576.0), 'tipos', array_length(allowed_mime_types, 1)) from storage.buckets where id = 'menus'));

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
