-- Teléfonos de varios países. Corre dentro de una transacción que se revierte.
do $$
declare
  u1 uuid := gen_random_uuid(); n public.negocios; emp uuid; out jsonb := '{}'::jsonb;
  cli uuid; r jsonb; cod text;
begin
  insert into auth.users (id, aud, role, email) values (u1, 'authenticated', 'authenticated', 'lada@cadencia.test');
  -- Las pruebas crean su negocio sin código: aquí se mide otra cosa.
  insert into public.plataforma_admins (user_id) values (u1);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.crear_negocio(jsonb_build_object(
    'slug', 'prueba-lada', 'nombre', 'Local Frontera', 'giro', 'cafeteria', 'config', '{}'::jsonb,
    'lealtad', '{"mecanica":"sellos","goal":5,"reward":"1 café","unidad":"sello","vence":{"activo":false}}'::jsonb,
    'reglas', '{"maxVisitasDia":1,"montoMinimo":0,"montoMaximo":0,"ticket":"no","ticketUnico":true,"deshacerMinutos":15}'::jsonb), 'Uziel');
  emp := public.guardar_personal(n.id, 'Caro', '1234');

  execute 'reset role';
  out := out || jsonb_build_object('1_normaliza', jsonb_build_object(
    'nacional',        public.cadencia_tel('662 123 4567', '52'),
    'con_mas',         public.cadencia_tel('+1 520 555 0199', '52'),
    'con_mas_mismo',   public.cadencia_tel('+52 662 123 4567', '52'),
    'con_basura',      public.cadencia_tel('(662) 123-4567', '52'),
    'negocio_espanol', public.cadencia_tel('612 345 678', '34'),
    'vacio',           public.cadencia_tel('', '52')));
  execute 'set local role authenticated';

  -- Un cliente mexicano y uno de Estados Unidos en el mismo negocio
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('2_mexicano', public.unirse('prueba-lada', 'Luis Pérez', '662 123 4567', '05-14', true)->'ok');
  out := out || jsonb_build_object('3_gringo',  public.unirse('prueba-lada', 'Mary Smith', '+1 520 555 0199', '09-02', true)->'ok');
  -- el mismo número, escrito distinto, ya no entra dos veces
  out := out || jsonb_build_object('4_repetido', public.unirse('prueba-lada', 'Otro', '+52 662 123 4567', '01-01', true)->'existe');

  execute 'reset role';
  out := out || jsonb_build_object('5_como_quedaron',
    (select jsonb_agg(jsonb_build_object('nombre', split_part(nombre,' ',1), 'telefono', telefono) order by telefono)
     from public.clientes where negocio_id = n.id));
  execute 'set local role anon';

  -- Pedirse un código a uno mismo ya no se puede, ni con lada de aquí ni con
  -- lada de fuera: la tarjeta se devuelve en el mostrador.
  begin
    perform public.pedir_codigo('prueba-lada', '6621234567');
    out := out || '{"6_pedirse_codigo":"SE PUDO (MAL)"}';
  exception when insufficient_privilege then out := out || '{"6_pedirse_codigo":"cerrado"}';
  end;

  -- El personal reconecta a la señora de Arizona
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select id into cli from public.clientes where negocio_id = n.id and telefono = '15205550199';
  cod := public.entregar_codigo(cli, emp, '1234')->>'codigo';
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  out := out || jsonb_build_object('8_entra_con_su_numero_us',
    public.verificar_codigo('prueba-lada', '+1 520 555 0199', cod)->'ok');

  -- Y el personal puede cambiarle el número a uno de otro país
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  out := out || jsonb_build_object('9_cambio_a_mx', public.cambiar_telefono(cli, '662 999 8877', emp, '1234')->'ok');
  execute 'reset role';
  out := out || jsonb_build_object('10_quedo',
    (select telefono from public.clientes where id = cli));

  raise exception 'RESULTADO %', jsonb_pretty(out);
end $$;
