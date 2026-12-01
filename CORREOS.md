# Los correos de la cuenta

Qué correos manda cadencia, de dónde salen hoy y qué hace falta para que
salgan del dominio del negocio. Hermano de `GOOGLE_WALLET.md` y
`APPLE_WALLET.md`: los trámites y qué pegar dónde.

## Qué correos existen

Solo tres, y los tres son del **dueño del negocio**, no de sus clientes:

| Cuándo | Qué dice |
| --- | --- |
| Se da de alta en `/cuenta` | Confirma tu correo |
| Olvidó su contraseña | Cambia tu contraseña |
| Cambia el correo de su cuenta | Confirma tu correo nuevo |

Al cliente final **nunca** se le manda un correo: ni se le pide. Su tarjeta
vive en la cartera del celular y su acceso se lo devuelve el mostrador.

Los manda Supabase Auth, no la app: la app solo llama a `signUp` y a
`resetPasswordForEmail` (`src/lib/store.tsx`).

## De dónde salen

Una página web no puede mandar correo por su cuenta. Para que un correo llegue
a una bandeja hace falta un servidor que lo entregue y que tenga reputación;
Vercel no abre el puerto 25 y un correo mandado desde ahí se iría a spam, si
es que sale. Así que siempre hay un servicio de por medio. Lo que cambia es
**de quién parece venir**.

**Hoy salen del buzón del dominio.** Desde el 1 de diciembre de 2026:
`soporte@appcadencia.com` por el SMTP de Hostinger, con «Cadencia» de
remitente y el tope en 30 por hora.

Antes salían del servicio que Supabase trae de fábrica, que tiene **tope de 2
correos por hora para todo el proyecto** y que Supabase dice que no es para
producción. Con tres altas en una hora, la tercera persona no recibía nada.

Hay un orden obligado y conviene recordarlo si algún día se cambia de
servicio: **mientras el proyecto use el correo de fábrica, Supabase tampoco
deja cambiar los textos.** Contesta `entitlement_required`. Primero el SMTP,
después todo lo demás.

## Cómo quedó configurado

El dominio ya tenía correo en Hostinger (los MX apuntan ahí y el SPF ya lo
incluía), así que no hizo falta contratar nada ni tocar el SPF.

En Supabase → Authentication → Emails → SMTP Settings:

| Campo | Valor |
| --- | --- |
| Host | `smtp.hostinger.com` |
| Puerto | `465` (SSL). Si no conecta, `587` |
| Usuario | `soporte@appcadencia.com` |
| Contraseña | la de ese buzón (solo en el panel; nunca en el repositorio) |
| Sender email | la misma dirección |
| Sender name | `Cadencia` |

El tope de correos quedó en 30 por hora (Authentication → Rate Limits), que es
con lo que arranca un SMTP recién puesto.

El dominio tiene las tres firmas puestas:

- **SPF:** `v=spf1 include:_spf.mail.hostinger.com ~all`.
- **DKIM:** tres CNAME que Hostinger nombra con guion —
  `hostingermail-a._domainkey`, `-b` y `-c`— apuntando a
  `hostingermail-?.dkim.mail.hostinger.com`. El selector **a** publica la
  llave de verdad (RSA de 2048 bits); **b** y **c** devuelven `v=DKIM1;p=`
  vacío, que es lo normal: son los huecos que Hostinger reserva para rotar la
  llave sin cortar el envío.

  Si algún día hay que volver a comprobarlos, que sea con esos nombres: los
  habituales (`hostingermail1`, `default`, `s1`, `k1`…) no contestan, y dan la
  falsa impresión de que no hay DKIM.
- **DMARC:** `v=DMARC1; p=none`, que es solo mirar. Está bien para empezar;
  endurecerlo a `quarantine` se hace después, cuando lleve semanas en verde y
  se haya visto que nada legítimo se cae.

## Si un correo no sale

El mensaje que da la app —«Error sending recovery email»— es el genérico de
Supabase y no dice nada. El error de verdad está en **Supabase → Logs → Auth
Logs**, en el renglón del `POST /recover` o `/signup` que salió en 500.

Lo que diga ahí, y lo que significa:

| En el log | Qué es |
| --- | --- |
| `535 5.7.8 Authentication failed` | El usuario o la contraseña. **No es el puerto:** un 535 llega después de que la conexión y el cifrado funcionaron. |
| `timeout`, `connection refused` | Ahí sí, el puerto o el cifrado. Probar 587 con TLS. |
| `mailbox not found`, `relay denied` | El buzón no existe o no puede mandar a esa dirección. |

Para el 535, la prueba que lo zanja en un minuto: entrar al **webmail de
Hostinger** con esa dirección y esa contraseña. Si el webmail no deja entrar,
no es cosa de Supabase. Hostinger pide la contraseña **del buzón**, no la de
la cuenta de hPanel; es el error que se cometió la primera vez.

Dos recordatorios de los que cuestan una tarde:

- Poner la dirección en Supabase **no crea el buzón**. Hay que crearlo en
  Hostinger primero.
- El remitente (`Sender email`) tiene que ser **la misma dirección** que el
  usuario del SMTP.

## El camino largo: un servicio de envío

Si algún día el volumen crece, o si se quieren mandar correos a los clientes
finales, el buzón de Hostinger se queda corto: está hecho para que escriba una
persona, no para envíos. Ahí tocaría un servicio de transaccional (Resend,
Postmark, SendGrid, Amazon SES), con su propio DKIM en un subdominio.

Una advertencia que vale para cualquiera de los dos: **apagar el seguimiento
de enlaces** en el servicio. Reescribe las direcciones de los correos y rompe
el enlace de confirmación.

## El texto de los correos

Los tres están escritos, en español y con la cara de cadencia:

    supabase/correos/confirmar.html
    supabase/correos/contrasena.html
    supabase/correos/correo-nuevo.html

Tablas y estilos escritos dentro de cada etiqueta, porque los clientes de
correo no cargan hojas de estilo y la mitad no entiende flexbox. Sin imágenes,
porque Gmail las esconde hasta que se lo piden. El botón es ámbar con tinta
azul, nunca blanca.

Están puestos desde el 1 de diciembre de 2026. Para volver a subirlos después
de editarlos:

    python3 supabase/correos.py

Y para verlos sin tocar nada, `--ver`. Si se corre sin SMTP configurado, lo
dice y no cambia nada. También se pueden pegar a mano en Authentication →
Emails.
