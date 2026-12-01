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

**Hoy:** del servicio que Supabase trae de fábrica. Eso tiene dos problemas,
y el segundo es el grave:

- Llega con el remitente de Supabase y el texto de fábrica.
- **Tope de 2 correos por hora, para todo el proyecto.** Es el límite
  documentado del servicio incluido, que Supabase dice que no es para
  producción y no tiene garantía de entrega. Con tres altas en una hora, la
  tercera persona no recibe nada.

**Lo que hace falta:** apuntar Supabase a un servidor SMTP que mande como
`appcadencia.com`. El correo sale entonces de una dirección del negocio y
firmado por el dominio.

Y hay un orden obligado: **mientras el proyecto use el correo de fábrica,
Supabase tampoco deja cambiar los textos.** Contesta `entitlement_required`.
Así que primero el SMTP, después todo lo demás.

## El camino corto: el buzón que ya existe

El dominio ya tiene correo en Hostinger (los MX apuntan ahí y el SPF ya lo
incluye), así que no hace falta contratar nada ni tocar el SPF.

En Supabase → Authentication → Emails → SMTP Settings:

| Campo | Valor |
| --- | --- |
| Host | `smtp.hostinger.com` |
| Puerto | `465` (SSL). Si no conecta, `587` |
| Usuario | la dirección completa, p. ej. `hola@appcadencia.com` |
| Contraseña | la de ese buzón |
| Sender email | la misma dirección |
| Sender name | `cadencia` |

Y después, en Authentication → Rate Limits, subir el tope de correos: un SMTP
recién puesto arranca en 30 por hora.

Dos cosas que conviene revisar en el dominio:

- **DKIM.** No se encontró ningún selector puesto (ni los de Hostinger ni
  `default`). Sin DKIM, Gmail y Outlook desconfían más. Hostinger lo activa
  desde su panel de correo y deja unos registros en el DNS.
- **DMARC.** Ya existe, en `p=none`, que es solo mirar. Está bien para
  empezar; endurecerlo se hace después, cuando DKIM lleve semanas en verde.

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

Para subirlos, una vez puesto el SMTP:

    python3 supabase/correos.py

Y para verlos sin tocar nada, `--ver`. Si se corre antes del SMTP, lo dice y
no cambia nada. También se pueden pegar a mano en Authentication → Emails.

Mientras no se suban, salen con el texto de fábrica de Supabase, en inglés.
