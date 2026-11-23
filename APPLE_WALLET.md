# Tarjeta en Apple Wallet

La versión para iPhone de lo que ya funciona en Google. A diferencia de Google,
Apple cobra (**cuenta de desarrollador, US$99 al año**) y el pase hay que
firmarlo con un certificado propio.

**Ya está funcionando**, probado en un iPhone de verdad: el pase se guarda y se
actualiza solo con cada visita. El certificado vence el **19 de diciembre de
2027**; ese es el único mantenimiento, y lo de abajo son los mismos pasos para
renovarlo.

## 1. El identificador del pase

En https://developer.apple.com/account, sección **Identifiers**:

1. Botón **+** → **Pass Type IDs** → **Continue**.
2. Description: `cadencia lealtad`. Identifier: `pass.com.appcadencia.lealtad`.
3. **Register**.
4. Anota también tu **Team ID**: aparece en **Membership details**, 10 caracteres.

## 2. El certificado

Son dos archivos de texto: el **certificado** (público, lo firma Apple) y la
**llave** (secreta, nace y se queda contigo). Hay dos caminos; el primero
funciona en cualquier computadora, Mac incluida, y es más corto.

### Camino corto: con `openssl` (sin Mac, sin llavero, sin `.p12`)

Sirve en Mac (Terminal), en Windows (la **Git Bash** que viene con Git, o WSL) y
en Linux. En el iPhone no: ahí no hay dónde correr esto.

1. Crea la llave y la solicitud, las dos de un jalón. Cambia el correo por el tuyo:

```bash
MSYS_NO_PATHCONV=1 openssl req -new -newkey rsa:2048 -nodes -keyout llave.pem -out solicitud.certSigningRequest -subj "/emailAddress=TUCORREO@ejemplo.com/CN=cadencia lealtad/C=MX"
```

`MSYS_NO_PATHCONV=1` es para Git Bash en Windows: sin eso cree que `/emailAddress=…`
es una carpeta y le pega `C:/Program Files/Git/` enfrente. En Mac y en Linux no
estorba. Si de todos modos se queja, quítale el `-subj` y deja que te pregunte
los datos (Common Name: `cadencia lealtad`; el resto da igual, Apple los
reescribe al emitir el certificado):

```bash
openssl req -new -newkey rsa:2048 -nodes -keyout llave.pem -out solicitud.certSigningRequest
```

**`llave.pem` es la pieza que no se puede perder:** el certificado que Apple
emita solo sirve con ella.

2. En el portal, entra a tu Pass Type ID → **Create Certificate** → sube
   `solicitud.certSigningRequest` → **Continue** → **Download**. Baja un
   `pass.cer`.

3. Pasa ese `.cer` a texto:

```bash
openssl x509 -inform DER -in pass.cer -out certificado.pem
```

Listo: `certificado.pem` y `llave.pem` son lo que va en Vercel.

### Camino del llavero (solo Mac)

1. Abre **Acceso a Llaveros** → menú *Acceso a Llaveros → Asistente de
   certificados → Solicitar un certificado a una autoridad de certificación*.
   Correo: el tuyo. Nombre común: `cadencia lealtad`. Marca **Guardar en disco**.
   Sale un archivo `.certSigningRequest`.
2. En el portal, entra a tu Pass Type ID → **Create Certificate**, sube esa
   solicitud y descarga el `.cer`.
3. Doble clic al `.cer` para instalarlo. En Llaveros, en **Mis certificados**,
   búscalo ("Pass Type ID: pass.com.appcadencia.lealtad"), clic derecho →
   **Exportar** como `.p12`. Te pide una contraseña: guárdala, sin ella el
   archivo no sirve.
4. En la Terminal, conviértelo a texto (dos órdenes; piden la contraseña del
   `.p12`):

```bash
openssl pkcs12 -in Certificados.p12 -clcerts -nokeys -out certificado.pem
```

```bash
openssl pkcs12 -in Certificados.p12 -nocerts -nodes -out llave.pem
```

Si tu `openssl` es de la versión 3 y se queja del formato, agrégale `-legacy` a
las dos órdenes.

### Comprobar antes de pegar

Esto debe decir tu Pass Type ID y tu Team ID, y una fecha de vencimiento como de
un año:

```bash
openssl x509 -in certificado.pem -noout -subject -enddate
```

## 3. Lo que va en Vercel

En *Settings → Environment variables* (Production y Preview):

| Variable | De dónde sale |
| --- | --- |
| `APPLE_PASS_TYPE_ID` | El identificador que creaste (`pass.com.appcadencia.lealtad`) |
| `APPLE_TEAM_ID` | El Team ID de Membership |
| `APPLE_PASS_CERT` | Todo el contenido de `certificado.pem` |
| `APPLE_PASS_KEY` | Todo el contenido de `llave.pem` |

Opcionales, para casos raros: `APPLE_PASS_KEY_PASS` si dejaste la llave con
contraseña, y `APPLE_PASS_DIGEST=sha1` si algún iPhone viejo rechazara la firma.

Las dos rutas de arriba dan lo mismo y las dos quedaron probadas: la llave puede
venir en cualquiera de los dos formatos y el código la entiende igual.

**La llave es secreta**, igual que la de Google: va solo en Vercel, nunca en el
repositorio ni en el chat.

Después del *redeploy*, esta dirección dice si quedó
(`listo: true` y `coincide: true`):

```
https://www.appcadencia.com/api/wallet/apple?revisar=1
```

Con `&slug=SU-LOCAL` dice además qué textos lleva hoy la tarjeta de ese negocio
(la promo vigente, el de pasar cerca, el recado) y cómo van sus pases: cuántos
son, cuándo preguntaron por cambios y cuándo se llevaron la versión nueva.

```
https://www.appcadencia.com/api/wallet/apple?revisar=1&slug=SU-LOCAL
```

Eso separa las dos preguntas que se confunden cuando alguien dice *«me sigue
saliendo la promo vieja»*: **qué manda el servidor** y **si el teléfono vino por
ella**. Un pase es un archivo que vive en el iPhone: si `promo` dice `(ninguna)`
y `se_lo_llevaron` va subiendo, el servidor hizo lo suyo y lo que falta es que
ese teléfono se despierte. Un iPhone apagado, sin red o con la cartera cerrada
puede tardar; abrir la cartera y jalar la tarjeta hacia abajo lo fuerza.

Y la prueba de verdad: entra a la tarjeta de un cliente desde un iPhone y toca
**Agregar a Apple Wallet**. El pase debe abrirse con el nombre del local, el
saldo y el mismo QR que lee el escáner.

## Cómo está hecho

- `src/lib/wallet/apple.tsx` — el contenido del pase (`pass.json`), las imágenes
  en 1x, 2x y 3x, el manifiesto con la huella de cada archivo y el zip. El
  diseño sigue el documento de producto: logo con el nombre (no iniciales),
  contador compacto arriba (`2/6`), la tira de sellos, recompensa y titular, y
  el QR con el código debajo.
- `src/lib/wallet/tira.tsx` — la tira de sellos, la misma que usa Google. Va a
  sangre y sin bordes a propósito: cada cartera la encaja en su franja estirando
  y recortando, así que un panel con esquinas se ve mordido. Los sellos quedan
  dentro de un margen holgado para que el recorte solo se lleve fondo.
- `assets/inter-*.ttf` — la letra de esas imágenes, para que el pase se vea
  como la página.
- `src/lib/wallet/apple-firma.ts` — la firma PKCS#7 desprendida del manifiesto,
  con el certificado de Apple y su intermedio. `revisarCertificado()` avisa si
  está vencido, si la llave no es de ese certificado o si no coincide con el
  identificador que usamos.
- `src/lib/wallet/apple-wwdr.ts` — el certificado intermedio de Apple (público).
  Vence el 10 de diciembre de 2030; ese día hay que reemplazarlo.
- `src/lib/wallet/apple-pase.ts` — arma el pase de un cliente de verdad.
- `src/app/api/wallet/apple/route.ts` — el botón "Agregar a Apple Wallet".
- `src/app/api/wallet/apple/v1/…` — el servicio de actualizaciones que define
  Apple: el iPhone registra el pase, pregunta qué cambió y viene por la versión
  nueva. Las tres cosas se identifican con el token de la sesión del cliente,
  que el pase lleva adentro.
- `src/lib/wallet/apple-push.ts` — el aviso a Apple (APNs) cuando el saldo
  cambia o cuando el negocio manda una promo, con el mismo certificado. Lo dispara `/api/wallet/sync` desde el
  escáner, igual que el de Google.
- `supabase/migrations/…_pases_apple.sql` — dónde se guardan los registros de
  cada iPhone, y la marca de "esta tarjeta cambió".
- El QR del pase es el mismo que ya lee tu escáner (`cadencia:<local>:<código>`),
  así que no hay nada nuevo que aprender en caja.

## Avisos y ubicación

Apple no tiene "mandar una notificación" suelta. Lo que hay es esto, y es lo
que usamos:

- **Al pasar cerca:** el pase lleva `locations` (hasta 10 puntos), `maxDistance`
  y `relevantText`. iOS enseña la tarjeta en la pantalla de bloqueo con ese
  texto cuando el cliente anda cerca. Sale de la ubicación que el negocio pone
  en Ajustes → Negocio; sin ella, no se activa.
- **Una promo:** el pase lleva un campo con `changeMessage: "%@"`. Cuando el
  pase se actualiza y ese campo **cambia de valor**, iOS muestra el aviso con
  el texto nuevo. Por eso el aviso vive en el negocio (`config.aviso`) y el
  pase lo recoge al rearmarse. Si no cambia el valor, no hay aviso: así lo
  define Apple.

## Pendiente

- El botón usa nuestro propio diseño negro. Apple publica su insignia oficial
  ("Add to Apple Wallet") en sus lineamientos; cuando la descarguemos, se cambia
  por esa, como ya se hizo con la de Google.
- **Renovar el certificado antes del 19 de diciembre de 2027** (y el intermedio
  de Apple antes del 10 de diciembre de 2030). `?revisar=1` dice cuántos días
  faltan.
