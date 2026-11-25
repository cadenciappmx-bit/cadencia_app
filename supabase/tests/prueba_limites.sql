-- Prueba del freno de solicitudes (migración 08). Corre dentro de una
-- transacción que se revierte al final: no deja datos.
do $$
declare
  u1 uuid := gen_random_uuid(); n public.negocios; out jsonb := '{}'::jsonb;
  ip_a text := '201.155.10.7'; ip_b text := '189.203.44.1';
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'limites@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-limites', 'nombre', 'Local Prueba', 'giro', 'cafeteria', 'config', '{"modoDemo": true}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":5,"reward":"1 café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":1,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":true,"deshacerMinutos":15}'::jsonb), 'Uziel');

  -- cadencia_limite y cadencia_ip son internas: la app no las puede llamar,
  -- así que estas primeras revisiones corren como el servidor.
  execute 'reset role';
  -- 1) La cubeta cuenta y se cierra al llegar al tope.
  out := out || jsonb_build_object('1_cubeta', jsonb_build_array(
    public.cadencia_limite('p:a', 3, interval '1 hour'),
    public.cadencia_limite('p:a', 3, interval '1 hour'),
    public.cadencia_limite('p:a', 3, interval '1 hour'),
    public.cadencia_limite('p:a', 3, interval '1 hour')));
  -- 2) Otra clave tiene su propia cubeta.
  out := out || jsonb_build_object('2_otra_clave', public.cadencia_limite('p:b', 3, interval '1 hour'));
  -- 3) Al pasar la ventana, se reinicia.
  update public.limites set ventana_en = now() - interval '2 hours' where clave = 'p:a';
  out := out || jsonb_build_object('3_ventana_nueva', public.cadencia_limite('p:a', 3, interval '1 hour'));

  -- 4) De dónde saca la IP (el encabezado que no puede poner el cliente manda).
  perform set_config('request.headers', '{"cf-connecting-ip":"1.1.1.1","x-real-ip":"2.2.2.2","x-forwarded-for":"9.9.9.9, 3.3.3.3"}', true);
  out := out || jsonb_build_object('4a_cloudflare', public.cadencia_ip());
  perform set_config('request.headers', '{"x-real-ip":"2.2.2.2","x-forwarded-for":"9.9.9.9, 3.3.3.3"}', true);
  out := out || jsonb_build_object('4b_real_ip', public.cadencia_ip());
  perform set_config('request.headers', '{"x-forwarded-for":"9.9.9.9, 3.3.3.3"}', true);
  out := out || jsonb_build_object('4c_ultimo_de_la_cadena', public.cadencia_ip());
  perform set_config('request.headers', '{}', true);
  out := out || jsonb_build_object('4d_sin_encabezados', public.cadencia_ip());

  -- 5) unirse: con la cubeta de esta conexión llena, no entra; desde otra IP sí.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.headers', json_build_object('cf-connecting-ip', ip_a)::text, true);
  execute 'reset role';
  insert into public.limites (clave, ventana_en, conteo) values ('unirse:' || n.id::text || ':' || ip_a, now(), 60)    on conflict (clave) do update set conteo = excluded.conteo, ventana_en = excluded.ventana_en;
  execute 'set local role anon';
  out := out || jsonb_build_object('5a_misma_conexion', public.unirse('prueba-limites', 'Ana Uno', '6620000001', '01-01', true)->>'motivo');
  perform set_config('request.headers', json_build_object('cf-connecting-ip', ip_b)::text, true);
  out := out || jsonb_build_object('5b_otra_conexion', public.unirse('prueba-limites', 'Ana Dos', '6620000002', '01-01', true)->'ok');

  -- 6) unirse: la red de seguridad por negocio frena incluso con IP distinta.
  execute 'reset role';
  insert into public.limites (clave, ventana_en, conteo) values ('unirse-negocio:' || n.id::text, now(), 300)    on conflict (clave) do update set conteo = excluded.conteo, ventana_en = excluded.ventana_en;
  execute 'set local role anon';
  perform set_config('request.headers', '{"cf-connecting-ip":"8.8.8.8"}', true);
  out := out || jsonb_build_object('6_tope_del_negocio', public.unirse('prueba-limites', 'Ana Tres', '6620000003', '01-01', true)->>'motivo');

  -- 7) recoger_tarjeta: el mismo freno por conexión.
  --
  -- Antes aquí se probaba `pedir_codigo`, que era la función que cualquiera
  -- podía llamar desde fuera. Ya no se puede: la tarjeta se devuelve en el
  -- mostrador. La que ahora recibe a los de fuera es esta, y lleva su freno.
  perform set_config('request.headers', json_build_object('cf-connecting-ip', ip_a)::text, true);
  execute 'reset role';
  insert into public.limites (clave, ventana_en, conteo) values ('entrega:' || ip_a, now(), 20)
    on conflict (clave) do update set conteo = excluded.conteo, ventana_en = excluded.ventana_en;
  execute 'set local role anon';
  out := out || jsonb_build_object('7a_bloqueado',
    public.recoger_tarjeta('prueba-limites', 'a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0')->>'motivo');
  perform set_config('request.headers', json_build_object('cf-connecting-ip', ip_b)::text, true);
  -- Desde otra conexión sí contesta; el código es inventado, así que dice que
  -- no sirve, no que esté bloqueada.
  out := out || jsonb_build_object('7b_otra_conexion',
    public.recoger_tarjeta('prueba-limites', 'a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0')->>'motivo');
  execute 'reset role';
  out := out || jsonb_build_object('7d_conteo_de_esa_conexion',
    (select conteo from public.limites where clave = 'entrega:' || ip_b));
  execute 'set local role anon';

  -- 8) Nadie puede leer ni escribir la tabla de cubetas desde la app.
  begin perform count(*) from public.limites; out := out || '{"8_anon_lee":"SI (MAL)"}';
  exception when others then out := out || jsonb_build_object('8_anon_lee', 'bloqueado: ' || sqlerrm); end;

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
