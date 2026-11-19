# Tarjeta en Google Wallet

La tarjeta de lealtad del cliente puede vivir en la cartera de su Android, como
una tarjeta de aerolínea: con el saldo al día y el código listo para que se lo
escaneen. Es gratis. Lo que cuesta es el trámite, y por eso conviene empezarlo
cuanto antes: **Google tarda unos días en aprobar la cuenta.**

El código ya está hecho y está apagado: se enciende cuando existan las tres
variables de entorno de abajo. Mientras tanto la app funciona igual que hoy.

> Google Wallet es de Android. En iPhone se necesita Apple Wallet, que pide la
> cuenta de Apple Developer (US$99 al año). No son lo mismo ni se sustituyen.

## Lo que hay que hacer en Google (una sola vez)

1. **Crear la cuenta de emisor.** Entra a https://goo.gle/wallet-console con la
   cuenta de Google del negocio, escribe el nombre público y acepta los términos.
   Ahí aparece el **ID de emisor**: un número largo. Guárdalo.
2. **Encender la API.** En https://console.cloud.google.com crea (o elige) un
   proyecto y activa *Google Wallet API*.
3. **Crear la cuenta de servicio.** En ese proyecto: *IAM y administración →
   Cuentas de servicio → Crear*. Dale un nombre, créala y entra a **Claves →
   Agregar clave → Crear clave nueva → JSON**. Se descarga un archivo; ahí están
   el `client_email` y la `private_key`.
4. **Darle permiso.** De vuelta en la consola de Wallet: *Usuarios → Invitar*,
   pega el `client_email` de la cuenta de servicio y dale el rol de **Editor**.
5. **Pedir publicación.** En la consola de Wallet, *Solicitar acceso de
   publicación*. Sin esto la tarjeta solo la pueden guardar las cuentas de prueba
   que agregues. Google revisa a mano y suele tardar unos días. **Ya concedido**
   para esta cuenta de emisor.

## Lo que hay que pegar en Vercel

En *Settings → Environment variables* del proyecto, tres variables:

| Variable | De dónde sale |
| --- | --- |
| `GOOGLE_WALLET_ISSUER_ID` | El número de la consola de Wallet |
| `GOOGLE_WALLET_SA_EMAIL` | El `client_email` del archivo JSON |
| `GOOGLE_WALLET_SA_KEY` | La `private_key` del archivo JSON, tal cual, con sus `\n` |

**La llave es secreta.** Va solo en las variables de Vercel, nunca en el
repositorio ni en el chat. Si se filtra, se borra esa clave en Google Cloud y se crea otra.

Con las tres puestas hay que volver a publicar (*Deployments → Redeploy*) y el
botón "Agregar a Google Wallet" de la tarjeta empieza a funcionar solo.

## Cómo probar que quedó bien

1. En un Android, abre la página del local, entra a tu tarjeta y toca
   **Agregar a Google Wallet**. Debe abrirse la pantalla de Google con el nombre
   del negocio, su color y tu código.
2. Guárdala. En la cartera debe verse el saldo (sellos, puntos o pesos).
3. Que el personal te sume una visita desde el escáner. El saldo de la tarjeta
   guardada se actualiza solo, sin abrir la página.
4. Que te escaneen el código **desde la cartera**: es el mismo QR de la página.

Google ya aprobó la publicación, así que el paso 1 funciona desde cualquier
teléfono, no solo desde las cuentas de prueba de la consola.

## Estado

Google nos dio **permiso de publicación**: cualquier teléfono puede guardar su
tarjeta. Antes solo podían las cuentas con acceso en la consola.

Cuando entre el segundo negocio conviene revisar que su programa salga aprobado,
porque cada negocio tiene el suyo:

```
https://www.appcadencia.com/api/wallet/google?revisar=1&slug=SU-LOCAL
```

Debe decir `clase_revision: "approved"`. Si se quedara en `under_review`, su
tarjeta no se puede guardar hasta que Google la apruebe.

## El diseño de la tarjeta

Es el mismo del pase de Apple, con lo que Google permite: el nombre del
programa, el contador compacto (`2/6`), la recompensa y la tira de sellos como
imagen (`heroImage`), que sale de `/api/tira/<local>`. El saldo viaja en la
dirección de esa imagen, así que cuando cambia, Google trae la nueva.

## Avisos y ubicación

- **Al pasar cerca:** el programa lleva `merchantLocations` (hasta 10 puntos).
  Google avisa cuando el cliente se queda un rato dentro de un radio que fija
  Google, y quita el aviso cuando se va. **Ojo:** el campo viejo `locations`
  está deprecado y la propia documentación dice que ya no dispara nada.
- **Una promo:** `POST loyaltyClass/{id}/addMessage` con
  `messageType: TEXT_AND_NOTIFY`, que lo deja escrito en la tarjeta y manda la
  notificación. Va a nivel de programa, o sea a todos los clientes de ese
  negocio, y lleva `displayInterval` para que se quite solo.

## Cómo está hecho

- `src/lib/wallet/google.ts` — crea el programa y la tarjeta por la API de
  Google y firma el enlace para guardarla. El enlace solo lleva el
  identificador: si se mete el pase entero pasa de 1 800 caracteres y los
  navegadores lo cortan.
- `src/app/api/wallet/google/route.ts` — arma el enlace de quien lo pide. La
  prueba de que es su tarjeta es el token de su sesión.
- `src/app/api/wallet/google/sync/route.ts` — pone el saldo al día tras cada
  movimiento; lo llama el escáner con la sesión del dueño.
- `src/app/api/logo/[slug]/route.tsx` — el logo del negocio en PNG, porque
  Google necesita una dirección pública.

## El botón

Se usa el **botón oficial** de Google en español de Latinoamérica
(`public/agregar-a-billetera-google.svg`, la versión condensada de 239×55).
Sus lineamientos piden no recolorearlo, no deformarlo y respetar 48 px de alto
mínimo, así que se pinta a su tamaño original y no se estira.

Solo aparece cuando la cuenta de emisor ya está configurada: mientras no lo
esté, el cliente ve un botón nuestro que explica que viene en camino. Poner el
botón oficial en algo que todavía no guarda el pase va contra sus reglas.

## Pendiente

- Tener un logo real por negocio: hoy, si el negocio no subió uno, se dibujan
  sus iniciales sobre su color.
