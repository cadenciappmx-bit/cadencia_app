# Base de datos de cadencia (Supabase)

Proyecto: `ebrhxsqeiabfhaztbnum` (us-west-2).

## Migraciones (en orden)

| Archivo | Qué hace |
| --- | --- |
| `20261118000001_inicial.sql` | Tablas, RLS, funciones del dueño, del personal (con PIN) y públicas del cliente |
| `20261118000002_permisos.sql` | Permisos por tabla y columna (las filas las limita RLS) |
| `20261118000003_vencimientos_diarios.sql` | `pg_cron`: vence saldos todos los días 3:05 a.m. Hermosillo |
| `20261118000004_endurecer.sql` | Ajustes del asesor de seguridad |
| `20261118000005_verificar_pin.sql` | `verificar_pin` para el escáner |
| `20261118000006_pin_bloqueo.sql` | El PIN equivocado ya no deshace el conteo de intentos |
| `20261118000007_aperturas.sql` | Cuenta las aperturas de la página (`toques.boton = 'abrir'`) |
| `20261118000008_limites.sql` | Freno de solicitudes por conexión y por negocio en `unirse` y `pedir_codigo` |
| `20261118000009_redaccion_intentos.sql` | "Te queda 1 intento" en vez de "Te quedan 1 intentos" |
| `20261118000010_ayudar_cliente.sql` | El personal entrega el código de acceso y puede corregir el número de un cliente |
| `20261118000011_lada.sql` | Teléfonos de cualquier país: se guarda el número completo con su lada |
| `20261118000012_deshacer_canje.sql` | Deshacer un canje dentro de la ventana de minutos, con PIN |
| `20261119000013_pases_apple.sql` | Los pases de Apple Wallet guardados en cada iPhone, y la marca de "esta tarjeta cambió" |
| `20261119000014_avisos.sql` | Avisos por la cartera (promos), con su freno de frecuencia y su registro |
| `20261119000015_premios_por_tramo.sql` | Varias recompensas en la misma tarjeta: premios en el camino que no gastan sellos |
| `20261119000016_plataforma.sql` | El alta con código, y el tablero de cadencia: estado, cobro y pagos de cada negocio |
| `20261120000017_admin_al_registrarse.sql` | Un correo apuntado queda como dueño de la plataforma al registrarse |
| `20261120000018_aviso_extra.sql` | La plataforma puede conceder un aviso extra que salta el freno una vez |
| `20261120000019_menus.sql` | El menú en PDF o foto se guarda en almacenamiento, no dentro del negocio |

> La tabla de arriba se dejó de actualizar en la 19. De ahí en adelante la
> lista real es la carpeta `supabase/migrations/`, en orden por nombre, y cada
> archivo explica arriba qué hace y por qué.

Se aplican con `python3 supabase/aplicar.py supabase/migrations/ARCHIVO.sql`
(usa la API de administración; el token lo pone el entorno, no el script).

## Quién es de la plataforma

`plataforma_admins` dice quién es dueño de **cadencia** (no de un local). Está vacía a propósito: el
primer admin se da de alta a mano, con una sola orden, para no escribir correos de personas en el
repositorio.

```sql
insert into public.plataforma_admins (user_id)
select id from auth.users where email = 'EL-CORREO';
```

Si la cuenta todavía no existe, se deja apuntada y queda como admin sola, en cuanto alguien se
registre con ese correo:

```sql
insert into public.plataforma_pendientes (email) values ('EL-CORREO');
```

Sin ningún admin **nadie puede dar de alta un negocio nuevo**, porque los códigos de alta solo los
genera la plataforma. Es a propósito, pero conviene saberlo.

## Modelo de seguridad

- **Dueño y gerentes** (`miembros`, correo + contraseña de Supabase Auth): leen todo lo de su negocio vía RLS.
  Nadie ve datos de otro negocio.
- **Personal**: no tiene cuenta. Usa el dispositivo del negocio y se identifica con un **PIN de 4 dígitos**
  (guardado con bcrypt; 5 intentos fallidos lo bloquean 10 minutos). El hash del PIN nunca sale de la base.
- **Clientes**: no tocan tablas. Usan funciones públicas con un **token de sesión** (solo se guarda su hash).
- Saldos, visitas y canjes **solo cambian por funciones** que aplican las reglas contra trampas en el servidor.

## Funciones

**Públicas (cliente):** `pagina_publica`, `unirse`, `pedir_codigo`, `verificar_codigo`, `mi_tarjeta`, `salir`, `opinar`, `registrar_toque`.

**Del pase de Apple** (las llama el iPhone a través de `/api/wallet/apple`, con el token de la
sesión del cliente que el pase lleva adentro): `apple_registrar`, `apple_borrar`, `apple_seriales`,
`apple_tarjeta`. `apple_depurar` la usa el negocio para olvidar los aparatos que Apple ya no
reconoce.

**Plataforma (solo `plataforma_admins`):** `admin_negocios`, `admin_guardar_negocio`, `admin_pago`,
`admin_borrar_pago`, `admin_pagos`, `admin_nuevo_codigo`, `admin_codigos`. Y `reclamar_codigo`, que
sí es pública (la llama quien se está dando de alta) pero solo aparta un código vivo, con freno por
conexión.

**Dueño:** `crear_negocio` (ahora pide código de alta), `guardar_personal`, `desactivar_personal`, `cambiar_programa`, `aplicar_vencimientos`,
`enviar_aviso` (la promo que viaja en la tarjeta, con tope de uno al día y seis al mes) y `anotar_aviso`.

**Personal (requieren PIN):** `registrar_visita`, `deshacer_visita`, `canjear`, `vender_paquete`, `descontar_sesion`, `entregar_codigo`, `cambiar_telefono`, `deshacer_canje`.

`canjear` lleva un parámetro más, `p_premio`: con él entrega un **premio del camino** (el de "a la
tercera visita, un descuento"), que no gasta sellos y solo se puede dar una vez por tarjeta. Sin él,
canjea el premio de la meta como siempre.

## Pendiente

- Envío real del código por SMS/WhatsApp. Mientras tanto, el personal lo entrega en el mostrador
  con su PIN (`entregar_codigo`).

## Pruebas

`supabase/tests/*.sql` corren de punta a punta dentro de una transacción que se revierte
(no dejan datos). `python3 supabase/aplicar.py supabase/tests/prueba_funciones.sql`.

También se pueden correr en un Postgres local, sin tocar la base real, con el
remedo de lo que pone Supabase (esquemas `auth`, `extensions` y `cron`):

```sql
create role anon nologin; create role authenticated nologin; create role service_role nologin;
grant anon, authenticated, service_role to postgres;
create schema auth;
create table auth.users (id uuid primary key, aud text, role text, email text unique,
                         email_confirmed_at timestamptz, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claims', true)::json->>'sub', ''), '')::uuid $$;
create schema extensions; create extension pgcrypto with schema extensions;
create schema cron; create function cron.schedule(text, text, text) returns bigint language sql as $$ select 1::bigint $$;
```

Después se aplican las migraciones en orden (saltando `create extension pg_cron`).
