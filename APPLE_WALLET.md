# Tarjeta en Apple Wallet

La versión para iPhone de lo que ya funciona en Google. A diferencia de Google,
Apple cobra: **cuenta de desarrollador, US$99 al año**, y el pase hay que
firmarlo con un certificado propio.

Lo que ya está hecho y revisado: el contenido del pase, sus imágenes en los
tres tamaños que Apple exige y el empaquetado con su manifiesto. Lo que falta
es la firma, que necesita el certificado, y el servicio de actualizaciones.

## 1. La cuenta

Inscríbete desde la **app Apple Developer en el iPhone**: verifica tu identidad
con el propio teléfono, sin mandar documentos. Como **individual** (persona
física); "organización" pide un número DUNS y es otro trámite.

Antes de empezar, en tu Apple ID: que el nombre y apellido sean los de tu
identificación oficial —con apodo retrasan la aprobación— y que la verificación
en dos pasos esté prendida.

## 2. El identificador del pase

En https://developer.apple.com/account, sección **Identifiers**:

1. Crea uno de tipo **Pass Type ID**. Nombre sugerido: `pass.com.appcadencia.lealtad`.
2. Anota también tu **Team ID**, que aparece arriba a la derecha en Membership.

## 3. El certificado (en tu Mac)

La llave privada nace y se queda en tu máquina. Nunca la mandes por chat.

1. Abre **Acceso a Llaveros** → menú *Acceso a Llaveros → Asistente de
   certificados → Solicitar un certificado a una autoridad*. Guarda la
   solicitud en disco (`.certSigningRequest`).
2. En el portal, en tu Pass Type ID, **Create Certificate**, sube esa solicitud
   y descarga el `.cer`.
3. Doble clic al `.cer` para instalarlo. En Llaveros búscalo, clic derecho →
   **Exportar** como `.p12`. Te pide una contraseña: guárdala, sin ella el
   archivo no sirve.
4. En la Terminal, conviértelo a texto:

```bash
openssl pkcs12 -in Certificados.p12 -clcerts -nokeys -out certificado.pem
```

```bash
openssl pkcs12 -in Certificados.p12 -nocerts -nodes -out llave.pem
```

Si tu `openssl` es versión 3 y se queja del formato, agrégale `-legacy` a las
dos órdenes.

## 4. Lo que va en Vercel

En *Settings → Environment variables*:

| Variable | De dónde sale |
| --- | --- |
| `APPLE_PASS_TYPE_ID` | El identificador que creaste (`pass.com.appcadencia.lealtad`) |
| `APPLE_TEAM_ID` | El Team ID de Membership |
| `APPLE_PASS_CERT` | El contenido de `certificado.pem` |
| `APPLE_PASS_KEY` | El contenido de `llave.pem` |

**La llave es secreta**, igual que la de Google: va solo en Vercel, nunca en el
repositorio ni en el chat.

El certificado intermedio de Apple (`src/lib/wallet/apple-wwdr-g4.pem`) ya está
en el repositorio: es público y lo necesita la firma para que la cadena cierre.
Vence en diciembre de 2030.

## Cómo está hecho

- `src/lib/wallet/apple.tsx` — arma el pase: `pass.json`, las imágenes en 1x,
  2x y 3x, el manifiesto con la huella de cada archivo y el zip. La firma se
  inyecta desde fuera, para poder revisar todo lo demás sin el certificado.
- El QR del pase es el mismo que ya lee tu escáner (`cadencia:<local>:<código>`),
  así que no hay nada nuevo que aprender en caja.

## Pendiente

- **La firma** del manifiesto (PKCS#7) con el certificado. Sin ella iOS rechaza
  el pase.
- **El servicio de actualizaciones**: los endpoints que Apple define para que el
  iPhone registre el pase y pregunte por cambios, más el aviso push cuando el
  saldo cambia. Sin eso el pase se guarda pero no se actualiza solo.
