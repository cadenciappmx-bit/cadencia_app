# Estado del proyecto · cadencia

Última revisión: 18 de noviembre de 2026 · árbol limpio, todo subido a `main`.

## Qué estamos construyendo

Software de lealtad para negocios locales de Hermosillo. Un toque en el stand (NFC + QR) abre la
página del local: menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un
escáner y el dueño ve en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app`
- **Sitio:** se está mudando a **Vercel** (plan gratis durante el piloto; $20 al mes cuando
  empiece a cobrar). Se publica solo con cada push a `main`. La dirección vieja de Netlify queda
  prendida hasta que la nueva funcione.
- **Base de datos:** Supabase, proyecto `ebrhxsqeiabfhaztbnum`
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo)

**Módulo en curso:** la tarjeta en **Google Wallet**. El código ya está hecho y probado, y está
apagado hasta que exista la cuenta de emisor; el trámite con Google es gratis pero tarda unos días,
así que conviene empezarlo. Los pasos están en `GOOGLE_WALLET.md`.

**En pausa a propósito:** entregar el código de verificación por SMS o WhatsApp. Mientras no haya
lanzamiento no estorba, pero es lo que falta para cerrar el recorrido del cliente que cambia de
teléfono.

**Lo anterior ya quedó:** la app conectada a Supabase está confirmada con datos de verdad. En la
base hay una cuenta con correo confirmado, el negocio `cenpod-quiroga` (clínica, 6 consultas por
premio), un empleado con PIN, 2 clientes inscritos desde su teléfono y 1 visita registrada. Su
página real abre bien en celular.

## Qué quedó implementado

- **Dos modos en la misma app.** Demo con datos de prueba en el navegador (Café Nogal, Estudio
  Nácar) y modo real con Supabase. Las pantallas no cambian; decide `src/lib/store.tsx`.
- **Cuenta del dueño** en `/cuenta`: crear cuenta, entrar, recuperar contraseña.
- **Personal con PIN** de 4 dígitos por turno; 5 intentos fallidos bloquean 10 minutos.
- **Motor de lealtad configurable:** sellos, puntos por gasto, cashback en pesos y paquetes de
  sesiones. Se cambia de mecánica convirtiendo los saldos de los clientes.
- **Reglas contra trampas** en el servidor: visitas por día, monto mínimo y máximo, tope por visita,
  ticket único, deshacer con registro y alerta por empleado.
- **Vencimiento de saldos** por inactividad o por antigüedad de lo ganado, con aviso configurable y
  corrida diaria con `pg_cron`.
- **Alta de negocio en 15 minutos** (`/alta`) y **Ajustes** (`/panel/ajustes`) con todo editable,
  incluida la pestaña "Tu stand" con el QR, el enlace y un cartel imprimible.
- **Plantillas por giro** (11 giros) con su página, premio y mensajes.
- **Verificación del cliente por código** al entrar desde otro teléfono (falta quién lo envíe).
- **La tarjeta del cliente ya no se pierde en el iPhone:** la sesión vive en una cookie que pone el
  servidor (`/api/tarjeta`, 400 días). Safari borraba localStorage tras unos días.
- **Freno de solicitudes** en `unirse` y `pedir_codigo`: por conexión y negocio (60 y 30 por hora) y
  por negocio (300 y 200 por hora) como red de seguridad.
- **Tarjeta en Google Wallet** (apagada hasta tener la cuenta de emisor): crea el programa y la
  tarjeta por la API de Google, arma el enlace firmado para guardarla y le pone el saldo al día
  después de cada visita o canje. El logo del pase se dibuja en `/api/logo/<slug>`.
- **Landing** con la app real dentro del iPhone de la portada y **demo de 3 teléfonos** en `/demo`.
- **Medición:** se cuentan las aperturas de la página y el panel muestra qué porcentaje se une.

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| **Entregar el código de verificación** | Es lo que falta para cerrar el recorrido. Hoy `modoDemo` está apagado en el negocio real, así que quien toque "¿Ya tienes tarjeta?" se queda esperando un SMS que nadie manda. |
| Cuenta de emisor de Google | El código está listo; falta el trámite (gratis) y la aprobación, que tarda días. Ver `GOOGLE_WALLET.md`. |
| Apple Wallet | Necesita cuenta de Apple Developer, US$99 al año. Es la mitad iPhone del asunto. |
| App de iOS con App Clip y NFC | Fase v2 del documento; no existe código todavía. |
| Deshacer canjes | Solo se pueden deshacer visitas. |
| Dominio propio | `…vercel.app` no es dirección para imprimir en un stand. Hay que comprarlo **antes** del primer stand impreso; el dominio es tuyo y se mueve contigo si cambias de hospedaje. |
| Precios de los planes | Se definen después del piloto; la landing dice "precio en tu visita". |

## Decisiones que hay que respetar

- **La invitación a la tarjeta va antes que el botón del menú.** El menú es el pretexto para tocar
  el stand; la tarjeta es el objetivo.
- **La dirección de la página del local nunca cambia** aunque cambie el nombre o el menú, para que
  los stands impresos sigan sirviendo.
- **Opiniones:** 4 y 5 estrellas se invitan a Google; 1 a 3 llegan solo al negocio. Existe el ajuste
  "pedir reseña a todos" por el riesgo con las políticas de Google.
- **WhatsApp uno por uno**, nunca envíos masivos, para no bloquear el número del negocio.
- **Toda la aritmética y las reglas viven en el servidor** (funciones de Postgres), no en la app.
- **El personal usa PIN, no cuentas.** Cada movimiento queda a su nombre.
- **Los topes del freno son holgados a propósito:** en un local todos los clientes pueden salir con
  la misma IP del Wi-Fi y nadie debe quedarse sin su tarjeta.
- **Hospedaje en Vercel, plan gratis mientras sea piloto.** Su plan gratis es solo para uso no
  comercial: el día que cadencia empiece a cobrar hay que subir a Pro ($20 al mes). Se salió de
  Netlify porque su plan gratis mete una barra fija de "Powered by Netlify" encima de la app, que
  además tapa los botones de abajo en celular y se cuela dentro de los teléfonos de la demo.
- **La demo debe seguir funcionando siempre**, es la herramienta de venta en persona.
- **Español de México, cálido y directo.** Sin tecnicismos en lo que ve el usuario.

## Archivos clave

- `src/lib/loyalty.ts` — motor: ganancias, canjes, conversión entre mecánicas, vencimientos.
- `src/lib/store.tsx` — modos demo / dueño / público, la sesión del cliente y todas las acciones.
- `src/app/api/tarjeta/route.ts` — la cookie donde vive esa sesión.
- `src/lib/wallet/google.ts` · `src/app/api/wallet/google/` · `src/app/api/logo/[slug]/` — Google Wallet.
- `src/lib/fila.ts` — traducción de filas que también usa el servidor.
- `GOOGLE_WALLET.md` — qué hay que hacer en Google y qué pegar en Vercel.
- `src/lib/remote.ts` — traducción entre las tablas de Supabase y las pantallas.
- `src/lib/giros.ts` — plantillas por giro.
- `src/app/alta/page.tsx` · `src/app/panel/ajustes/page.tsx` · `src/components/business/editors.tsx`
- `src/app/panel/escaner/page.tsx` · `src/components/panel/CameraScanner.tsx`
- `supabase/migrations/*.sql` (9 migraciones, todas aplicadas) · `supabase/README.md`
- `.env.production` — los datos públicos de Supabase para la versión publicada.

**Cambios locales pendientes:** ninguno. `git status` limpio y `HEAD` igual que `origin/main`.
`.env.local` existe solo en este entorno y no se sube.

## Pruebas que sí se ejecutaron

Todas pasaron; no hay errores conocidos pendientes.

- **SQL (4 archivos en `supabase/tests/`), en Postgres local y en la base real, dentro de
  transacciones que se revierten:** reglas contra trampas, canjes con cashback, vencimientos,
  aislamiento entre negocios, bloqueo del PIN y el freno de solicitudes (cubetas, de dónde sale la
  IP, y que nadie pueda leer esa tabla desde la app). No dejan datos: la base real sigue con
  1 negocio y 2 clientes.
- **Navegador (Playwright):** la sesión guardada en el navegador se sube a la cookie, la cookie dura
  400 días y en una visita nueva el token sale de ella; la demo de la portada y la de 3 teléfonos
  siguen vivas; la página real del negocio abre bien en iPhone.
- **Google Wallet, con una llave de mentiras y una imitación de la API de Google:** el enlace queda
  firmado y verificable, mide 736 caracteres (Google pide menos de 1 800), crea el programa y la
  tarjeta la primera vez y después solo los actualiza, sin tocar el estado de revisión. La tarjeta
  dice lo correcto en sellos, puntos y cashback, y su QR es el mismo que ya lee el escáner. Falta
  probarlo contra Google de verdad, que necesita la cuenta.
- `npx tsc --noEmit`, `npm run lint` y `npm run build` sin errores.

## Siguiente paso exacto

**1. Terminar la mudanza a Vercel.** En vercel.com: *Add New → Project*, importar
`cadenciappmx-bit/cadencia_app` y publicar. No hay que pegar nada: las dos variables públicas de
Supabase ya van en `.env.production`. Con la dirección nueva en la mano hay que:

- Cambiar en Supabase (*Authentication → URL configuration*) el **Site URL** y la lista de
  direcciones permitidas, o los correos de confirmación seguirán apuntando a Netlify.
- Apagar o borrar el proyecto de Netlify, para que no queden dos copias vivas.
- Revisar en celular que ya no salga la barra de "Powered by Netlify".

**2. Sacar la cuenta de emisor de Google** (gratis, y la aprobación tarda días). En `GOOGLE_WALLET.md`
están los pasos con sus direcciones; en corto:

1. Crear la cuenta de emisor en la consola de Google Wallet y guardar el **ID de emisor**.
2. Activar la *Google Wallet API* en Google Cloud.
3. Crear una **cuenta de servicio** y descargar su clave JSON.
4. Invitar a esa cuenta de servicio como **Editor** en la consola de Wallet.
5. Pedir el **acceso de publicación** (sin él, la tarjeta solo la guardan las cuentas de prueba).

Después, pegar en Vercel `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_EMAIL` y
`GOOGLE_WALLET_SA_KEY`. **La llave es secreta: va solo en las variables de Vercel, nunca en el
repositorio.**

**Cómo verificar que quedó bien:**

- En un Android, el botón "Agregar a Google Wallet" de la tarjeta abre la pantalla de Google con el
  nombre del negocio, su color y el código del cliente.
- Al guardarla, la cartera muestra el saldo correcto.
- El personal suma una visita desde el escáner y el saldo de la tarjeta guardada cambia solo.
- El QR de la cartera se escanea igual que el de la página.
