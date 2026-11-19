# Tarjeta en Apple Wallet

La versión para iPhone de lo que ya funciona en Google. A diferencia de Google,
Apple cobra (**cuenta de desarrollador, US$99 al año**, ya pagada y aprobada) y
el pase hay que firmarlo con un certificado propio.

**Del lado del código ya está todo:** el pase se arma, se firma, se entrega en
`/api/wallet/apple` y el iPhone lo mantiene al día solo. Lo único que falta es
el certificado, que nace en tu Mac y se pega en Vercel.

## 1. El identificador del pase

En https://developer.apple.com/account, sección **Identifiers**:

1. Botón **+** → **Pass Type IDs** → **Continue**.
2. Description: `cadencia lealtad`. Identifier: `pass.com.appcadencia.lealtad`.
3. **Register**.
4. Anota también tu **Team ID**: aparece en **Membership details**, 10 caracteres.

## 2. El certificado (en tu Mac)

La llave privada nace y se queda en tu máquina. Nunca la mandes por chat.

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
   `.p12`, y la segunda pide además inventar una "PEM pass phrase" —puedes poner
   la misma— y luego quitarla):

```bash
openssl pkcs12 -in Certificados.p12 -clcerts -nokeys -out certificado.pem
```

```bash
openssl pkcs12 -in Certificados.p12 -nocerts -nodes -out llave.pem
```

Si tu `openssl` es de la versión 3 y se queja del formato, agrégale `-legacy` a
las dos órdenes.

Para comprobar que salió bien, esto debe decir tu Pass Type ID y tu Team ID:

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

**La llave es secreta**, igual que la de Google: va solo en Vercel, nunca en el
repositorio ni en el chat.

Después del *redeploy*, esta dirección dice si quedó
(`listo: true` y `coincide: true`):

```
https://www.appcadencia.com/api/wallet/apple?revisar=1
```

Y la prueba de verdad: entra a la tarjeta de un cliente desde un iPhone y toca
**Agregar a Apple Wallet**. El pase debe abrirse con el nombre del local, el
saldo y el mismo QR que lee el escáner.

## Cómo está hecho

- `src/lib/wallet/apple.tsx` — el contenido del pase (`pass.json`), las imágenes
  en 1x, 2x y 3x, el manifiesto con la huella de cada archivo y el zip.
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
  cambia, con el mismo certificado. Lo dispara `/api/wallet/sync` desde el
  escáner, igual que el de Google.
- `supabase/migrations/…_pases_apple.sql` — dónde se guardan los registros de
  cada iPhone, y la marca de "esta tarjeta cambió".
- El QR del pase es el mismo que ya lee tu escáner (`cadencia:<local>:<código>`),
  así que no hay nada nuevo que aprender en caja.

## Pendiente

- **Nada en el código.** Falta el certificado y probarlo en un iPhone de verdad.
- El botón usa nuestro propio diseño negro. Apple publica su insignia oficial
  ("Add to Apple Wallet") en sus lineamientos; cuando la descarguemos, se cambia
  por esa, como ya se hizo con la de Google.
