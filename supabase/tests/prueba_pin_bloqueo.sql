-- PIN: 5 intentos fallidos bloquean 10 minutos, incluso con el PIN correcto después.
do $$
declare u1 uuid := gen_random_uuid(); n public.negocios; emp uuid; out jsonb := '[]'::jsonb; i int;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'pin@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object('slug','prueba-pin','nombre','Pin Prueba','giro','cafeteria',
    'lealtad','{"mecanica":"sellos","goal":8,"reward":"x","unidad":"sello"}'::jsonb,'reglas','{"maxVisitasDia":1}'::jsonb));
  emp := public.guardar_personal(n.id, 'Caro', '2468');
  out := out || jsonb_build_array(public.verificar_pin(n.id, emp, '2468'));
  for i in 1..5 loop out := out || jsonb_build_array(public.verificar_pin(n.id, emp, '0000')->'motivo'); end loop;
  out := out || jsonb_build_array(public.verificar_pin(n.id, emp, '2468')->'motivo');
  out := out || jsonb_build_array(public.verificar_pin(n.id, null, null)->'motivo');
  raise exception 'RESULTADO %', out::text;
end $$;
