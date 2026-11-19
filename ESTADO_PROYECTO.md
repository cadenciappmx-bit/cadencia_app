# Estado del proyecto · cadencia

Última revisión: 19 de noviembre de 2026 · commit `5b45423` · árbol limpio, todo subido a `main`.

## Qué estamos construyendo

Software de lealtad para negocios locales. Un toque en el stand (NFC + QR) abre la página del local:
menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un escáner y el dueño ve
en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app`
- **Sitio:** https://www.appcadencia.com — dominio propio (Hostinger lleva el DNS) servido por Vercel,
  plan gratis durante el piloto ($20 al mes cuando empiece a cobrar). Publica solo con cada push.
- **Base de datos:** Supabase, proyecto `ebrhxsqeiabfhaztbnum` · 12 migraciones aplicadas
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo)

**Módulo en curso:** la tarjeta en **Apple Wallet**. El pase ya se arma y está revisado; falta
firmarlo, y la firma necesita el certificado. **Está detenido en un trámite:** la cuenta de
desarrollador quedó pagada pero procesando, y la verificación de identidad tropezó porque la INE está
perdida y el pasaporte vencido. Los pasos están en `APPLE_WALLET.md`.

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
- **Pase de Apple Wallet armado** (sin firmar): `pass.json`, imágenes en 1x/2x/3x y el manifiesto.
- **Landing, soporte y aviso de privacidad**, más la demo de 3 teléfonos en `/demo`.

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| Verificación de identidad de Apple | Necesita INE repuesta o pasaporte renovado. Es el cuello de botella de Apple Wallet. |
| Firma del pase de Apple | Sin el certificado, iOS rechaza el pase. Todo lo demás ya está. |
| Servicio de actualizaciones de Apple | Los endpoints de registro y el aviso push para que el pase cambie solo. |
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
- `src/lib/wallet/google.ts` · `src/lib/wallet/apple.tsx` · `src/app/api/wallet/` — las dos carteras.
- `src/app/panel/escaner/page.tsx` — el mostrador: sumar, canjear, deshacer y reconectar.
- `supabase/migrations/*.sql` (12) · `supabase/tests/*.sql` (7) · `supabase/README.md`
- `GOOGLE_WALLET.md` · `APPLE_WALLET.md` — los trámites y qué pegar en Vercel.
- `.env.production` — datos públicos de Supabase y el ID de emisor de Google.

**Cambios locales pendientes:** ninguno. `git status` limpio y nada sin subir.
`.env.local` existe solo en este entorno y no se sube.

## Pruebas que sí se ejecutaron

Todas pasaron; no hay errores conocidos pendientes.

- **SQL (7 archivos), en un Postgres local y en la base real, dentro de transacciones que se
  revierten:** reglas contra trampas, canjes, vencimientos, aislamiento entre negocios, bloqueo del
  PIN, freno de solicitudes, teléfonos de varios países, el código del mostrador y deshacer canjes
  (15 revisiones, incluidas la ventana de tiempo y la devolución en cashback). No dejan datos: la
  base real sigue con 3 clientes, 1 visita y 0 canjes.
- **Google Wallet, contra una imitación de su API:** enlace firmado y verificable de 736 caracteres
  (Google pide menos de 1 800), crea el programa y la tarjeta la primera vez y después solo los
  actualiza. Contra Google de verdad: entra, tiene permiso y la clase quedó `approved`.
- **Apple Wallet, sin certificado:** el zip trae los ocho archivos que Apple pide, las huellas del
  manifiesto cuadran, las medidas son exactas y el pase pesa 11 KB.
- **Navegador (Playwright):** cerrar sesión sale al inicio; la sesión del cliente vive 400 días en la
  cookie; un cliente con número de Estados Unidos se inscribe y el escáner lo encuentra; entregar
  código y cambiar número; canjear y deshacerlo; la demo de 3 teléfonos sigue viva.
- `npx tsc --noEmit`, `npm run lint` y `npm run build` sin errores.

## Siguiente paso exacto

**Destrabar la identidad de Apple**, que es lo único que detiene el módulo en curso:

1. Revisar si la membresía ya salió de "procesando" en `developer.apple.com/account`: si aparece
   **Certificates, Identifiers & Profiles**, estás dentro.
2. Agendar en paralelo la reposición de la INE y la renovación del pasaporte; quedarse con la que
   salga primero.
3. Pedir a soporte de Apple el método alternativo de verificación, que no cuesta nada y corre solo.

**Cómo verificar que quedó bien:** con la membresía activa, crear el Pass Type ID y su certificado
(ver `APPLE_WALLET.md`), pegar `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_PASS_CERT` y
`APPLE_PASS_KEY` en Vercel, y que el pase se guarde en el iPhone con el saldo correcto.

**Mientras tanto, sin depender de Apple:** cerrar Google guardando un pase desde un teléfono con
cuenta de prueba, y arrancar el piloto en CENPOD imprimiendo el cartel de Ajustes → Tu stand.
