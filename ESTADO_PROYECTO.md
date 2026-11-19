# Estado del proyecto · cadencia

Última revisión: 19 de noviembre de 2026 · árbol limpio, todo subido a `main`.

## Qué estamos construyendo

Software de lealtad para negocios locales. Un toque en el stand (NFC + QR) abre la página del local:
menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un escáner y el dueño ve
en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app`
- **Sitio:** https://www.appcadencia.com — dominio propio (Hostinger lleva el DNS) servido por Vercel,
  plan gratis durante el piloto ($20 al mes cuando empiece a cobrar). Publica solo con cada push.
- **Base de datos:** Supabase, proyecto `ebrhxsqeiabfhaztbnum` · 13 migraciones aplicadas
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo)

**Módulo en curso:** la tarjeta en **Apple Wallet**. La cuenta de desarrollador ya quedó aprobada y
**del lado del código está todo**: el pase se arma, se firma, se entrega y el iPhone lo mantiene al
día solo. Falta una cosa, y es trabajo de Mac: crear el identificador del pase y su certificado, y
pegar cuatro variables en Vercel. Los pasos, uno por uno, están en `APPLE_WALLET.md`.

**Google Wallet ya quedó.** Credenciales puestas, Google nos acepta (entra y tiene permiso sobre el
emisor), el programa de CENPOD está creado y aprobado, y existe una tarjeta emitida. Falta que alguien
la guarde desde un teléfono con una cuenta de prueba: hasta que Google apruebe la publicación, solo
pueden hacerlo las cuentas con acceso en la consola.

## Qué quedó implementado

- **Dos modos en la misma app.** Demo con datos de prueba en el navegador (Café Nogal, Estudio Nácar)
  y modo real con Supabase. Las pantallas no cambian; decide `src/lib/store.tsx`.
- **Cuenta del dueño** en `/cuenta`: crear cuenta, entrar, recuperar contraseña, cerrar sesión.
- **Personal con PIN** de 4 dígitos por turno; 5 intentos fallidos bloquean 10 minutos.
- **Motor de lealtad configurable:** sellos, puntos por gasto, cashback en pesos y paquetes de
  sesiones, con conversión de saldos al cambiar de mecánica.
- **Reglas contra trampas** en el servidor: visitas por día, monto mínimo y máximo, tope por visita,
  ticket único y alerta por empleado. **Visitas y canjes se deshacen** dentro de la ventana de minutos
  del negocio, con PIN y dejando registro de quién lo hizo.
- **Vencimiento de saldos** por inactividad o antigüedad, con aviso y corrida diaria (`pg_cron`).
- **El mostrador reconecta clientes:** entrega un código de una sola vez para entrar desde otro
  teléfono, y corrige el número de quien cambió de celular (se borran sus sesiones viejas).
- **Freno de solicitudes** en `unirse` y `pedir_codigo`, por conexión y por negocio.
- **Teléfonos de cualquier país:** se guarda el número completo con su lada, con la del negocio por
  omisión. Un cliente con número de Estados Unidos convive con los mexicanos.
- **Alta en 15 minutos** (`/alta`) y **Ajustes** con todo editable, incluida la pestaña "Tu stand"
  con el QR, el enlace y un cartel imprimible.
- **Marca por negocio:** logo, colores y el sello de la tarjeta (14 dibujos o una imagen propia en
  PNG con transparencia), con vista previa en vivo.
- **Tarjeta en Google Wallet:** crea el programa y la tarjeta por la API, arma el enlace firmado y
  pone el saldo al día tras cada movimiento. Usa el botón oficial, solo cuando de verdad guarda.
- **Tarjeta en Apple Wallet:** el pase se arma, se firma (PKCS#7 con el certificado del Pass Type
  ID) y se descarga desde la tarjeta del cliente. Se actualiza solo: el iPhone registra el pase, le
  avisamos por APNs cuando el saldo cambia y él viene por la versión nueva. El aviso y el de Google
  salen del mismo lugar (`/api/wallet/sync`) cuando el mostrador suma o canjea.
- **Landing, soporte y aviso de privacidad**, más la demo de 3 teléfonos en `/demo`.

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| Certificado del pase de Apple | Se crea en el Mac y se pega en Vercel (`APPLE_WALLET.md`). Sin él, iOS rechaza el pase. |
| Probar el pase en un iPhone | Con el certificado puesto: que se guarde, y que al sumar una visita cambie solo. |
| Insignia oficial de Apple | Hoy el botón es nuestro. Falta bajar la de Apple, como se hizo con la de Google. |
| Guardar un pase de Google en un teléfono | Nadie lo ha hecho con una cuenta de prueba de la consola. |
| Aprobación de publicación de Google | Pedida o por pedir; tarda días. |
| Envío del código por SMS o WhatsApp | Ya no bloquea: el personal lo entrega en el mostrador. |
| Precios de los planes | Se definen después del piloto; la landing dice "precio en tu visita". |

## Decisiones que hay que respetar

- **La invitación a la tarjeta va antes que el botón del menú.** El menú es el pretexto para tocar el
  stand; la tarjeta es el objetivo.
- **La dirección de la página del local nunca cambia**, para que los stands impresos sigan sirviendo.
- **Opiniones:** 4 y 5 estrellas se invitan a Google; 1 a 3 llegan solo al negocio. Existe el ajuste
  "pedir reseña a todos" por el riesgo con las políticas de Google.
- **WhatsApp uno por uno**, nunca envíos masivos.
- **Toda la aritmética y las reglas viven en el servidor** (funciones de Postgres), no en la app.
- **El personal usa PIN, no cuentas.** Cada movimiento queda a su nombre.
- **Las llaves privadas nunca pasan por el chat ni por el repositorio:** van directo a las variables
  de Vercel. El ID de emisor de Google sí está en `.env.production` porque viaja en cada pase.
- **El pase de Apple se identifica con el token de la sesión del cliente**, el mismo que ya usa su
  tarjeta en el navegador. Así no hay una llave nueva que cuidar y, si al cliente le corrigen el
  número, sus pases viejos dejan de actualizarse igual que sus sesiones.
- **El botón oficial de una cartera solo se muestra cuando de verdad guarda el pase.**
- **Al regenerar funciones de Postgres, partir de la versión vigente**, no de la migración original:
  así se perdieron una vez el freno por IP y la redacción de los intentos.
- **La demo debe seguir funcionando siempre**, es la herramienta de venta en persona.
- **Español de México, cálido y directo.** Sin tecnicismos en lo que ve el usuario.

## Archivos clave

- `src/lib/loyalty.ts` — motor: ganancias, canjes, conversión entre mecánicas, vencimientos.
- `src/lib/store.tsx` — modos demo / dueño / público, la sesión del cliente y todas las acciones.
- `src/lib/remote.ts` · `src/lib/fila.ts` — traducción entre Supabase y las pantallas.
- `src/lib/telefono.ts` · `src/components/ui/TelefonoInput.tsx` — números con lada.
- `src/lib/sellos.ts` · `src/components/loyalty/SelloIcon.tsx` — los 14 dibujos del sello.
- `src/lib/wallet/google.ts` — Google Wallet (clase, objeto, enlace firmado, saldo al día).
- `src/lib/wallet/apple.tsx` · `apple-firma.ts` · `apple-pase.ts` · `apple-push.ts` · `apple-wwdr.ts`
  — el pase de Apple: contenido, firma, armado y aviso. `src/app/api/wallet/` — las rutas de ambas.
- `src/app/panel/escaner/page.tsx` — el mostrador: sumar, canjear, deshacer y reconectar.
- `supabase/migrations/*.sql` (13) · `supabase/tests/*.sql` (8) · `supabase/README.md`
- `GOOGLE_WALLET.md` · `APPLE_WALLET.md` — los trámites y qué pegar en Vercel.
- `.env.production` — datos públicos de Supabase y el ID de emisor de Google.

**Cambios locales pendientes:** ninguno. `git status` limpio y nada sin subir.
`.env.local` existe solo en este entorno y no se sube.

## Pruebas que sí se ejecutaron

Todas pasaron; no hay errores conocidos pendientes.

- **SQL (8 archivos), en un Postgres local y en la base real, dentro de transacciones que se
  revierten:** reglas contra trampas, canjes, vencimientos, aislamiento entre negocios, bloqueo del
  PIN, freno de solicitudes, teléfonos de varios países, el código del mostrador, deshacer canjes y
  los pases de Apple (25 revisiones: quién puede registrar un pase, qué ve cada aparato, qué ve cada
  dueño y cuándo se considera que la tarjeta cambió). No dejan datos: la base real sigue con 3
  clientes, 1 visita y 0 canjes.
- **Google Wallet, contra una imitación de su API:** enlace firmado y verificable de 736 caracteres
  (Google pide menos de 1 800), crea el programa y la tarjeta la primera vez y después solo los
  actualiza. Contra Google de verdad: entra, tiene permiso y la clase quedó `approved`.
- **Apple Wallet, con un certificado de mentiras hecho para la prueba:** la firma es un PKCS#7
  desprendido que `openssl` verifica contra su cadena, con los tres atributos firmados y SHA-256. Y
  de punta a punta contra la base real (con un local de prueba que se borró después): el pase se
  descarga firmado y con su dirección de actualizaciones, el iPhone se registra (201, y 200 la
  segunda vez), pide la lista (204 cuando nada cambió), trae la versión nueva (304 si no hace falta),
  se da de baja y la bitácora de Apple llega a la consola. Sin el token de esa tarjeta, todo
  responde 401. El aviso a Apple llega a sus servidores y contesta lo que debe contestar con un
  certificado falso (`MissingProviderToken`), sin colgarse.
- **Navegador (Playwright):** cerrar sesión sale al inicio; la sesión del cliente vive 400 días en la
  cookie; un cliente con número de Estados Unidos se inscribe y el escáner lo encuentra; entregar
  código y cambiar número; canjear y deshacerlo; en un iPhone simulado, "Agregar a Apple Wallet"
  descarga el pase firmado sin que el token salga en la dirección; la demo de 3 teléfonos sigue viva.
- `npx tsc --noEmit`, `npm run lint` y `npm run build` sin errores.

## Siguiente paso exacto

**El certificado del pase de Apple**, que es lo único que falta del módulo en curso. Todo está en
`APPLE_WALLET.md`, en orden:

1. En `developer.apple.com/account` → **Identifiers**, crear un **Pass Type ID**
   (`pass.com.appcadencia.lealtad`) y anotar el **Team ID**.
2. Crear la llave y la solicitud con una orden de `openssl` (sirve en Mac, en Windows con Git Bash
   o en Linux; no hace falta la Mac), subir la solicitud al portal, bajar el `.cer` y pasarlo a
   texto con otra orden. También está el camino largo por Acceso a Llaveros, para la Mac.
3. Pegar `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_PASS_CERT` y `APPLE_PASS_KEY` en Vercel y
   volver a publicar.

**Cómo verificar que quedó bien:** `https://www.appcadencia.com/api/wallet/apple?revisar=1` debe
decir `listo: true` y `coincide: true`. Después, desde un iPhone, tocar **Agregar a Apple Wallet** en
la tarjeta de un cliente: el pase se guarda, y al sumarle una visita en el escáner el saldo del pase
cambia solo.

**Mientras tanto, sin depender de Apple:** cerrar Google guardando un pase desde un teléfono con
cuenta de prueba, y arrancar el piloto en CENPOD imprimiendo el cartel de Ajustes → Tu stand.
