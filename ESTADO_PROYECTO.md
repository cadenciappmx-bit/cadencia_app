# Estado del proyecto · cadencia

Última revisión: **4 de diciembre de 2026** · `git status` limpio, todo subido a `main` (`1a60b0e`).

## Qué estamos construyendo

Software de lealtad para negocios locales de México. Un toque en el stand (NFC + QR) abre la página
del local: menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un escáner y
el dueño ve en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app` · **Sitio:** https://www.appcadencia.com (Vercel,
  publica con cada push) · **Base:** Supabase `ebrhxsqeiabfhaztbnum`, 44 migraciones aplicadas.
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo).

**Módulo en curso: ninguno.** Lo técnico está cerrado. Se hizo el rediseño visual (fases 1 y 2), el
editor de la tarjeta, una revisión de lanzamiento completa con sus arreglos, y los correos de la
cuenta. Lo que queda es operativo y es del dueño: ponerles precio a los dos negocios y abrir a más.

**En producción hoy:** CENPOD (8 clientes, 8 visitas, 1 canje, 6 pases de Apple en teléfonos reales,
ubicación puesta y logo PNG con transparencia) y Nails Studio (1 cliente, 8 visitas, 1 canje).

## Qué quedó implementado

**El producto.** Alta en 15 minutos, página del local por bloques, escáner con PIN, motor de lealtad
configurable (sellos, puntos, cashback, paquetes) con conversión al cambiar de mecánica, varias
recompensas en la misma tarjeta, reglas contra trampas con deshacer, vencimiento de saldos, opiniones,
análisis por periodo con exportación a Excel, sucursales, cuentas de encargado, tablero de la
plataforma con cobro mes a mes, y avisos por la cartera (a todos, a una lista o a una persona).

**Las dos carteras, en vivo.** Apple Wallet con certificado propio, pase firmado y actualización por
APNs; Google Wallet con permiso de publicación y la clase de CENPOD aprobada.

**Red de seguridad para las carteras.** Cada cliente lleva cuándo se le avisó (`clientes.carteras_en`),
cada negocio cuándo cambió lo que sale en el pase (`negocios.actualizado_en`, por disparador) y cada
iPhone cuándo bajó el archivo (`pases_apple.bajado_en`). La limpieza de la hora recoge lo que cambió,
pone el saldo al día en Google, refresca el programa si cambió el negocio y le insiste al teléfono que
no ha venido, hasta tres días. Cubre el vencimiento de saldos, que corre de madrugada dentro de la base.

**Sistema de diseño 2.0 (`src/app/globals.css`).** Un solo archivo decide el acabado: los cinco
colores de la marca, tokens semánticos, cuatro radios, cuatro niveles de elevación, cuatro duraciones
y una curva. Las pantallas piden `tarjeta`, `boton`, `pastilla`, `input`, `nota`, `opcion`, `hoja`;
ninguna elige un color ni una sombra por su cuenta. Modo oscuro por tokens, no invirtiendo colores.
Cabecera azul cerrada con una onda, barra flotante abajo con el escáner elevado, y la entrada de
marca (`CargaMarca`) en los cuatro momentos de carga de verdad.

**El editor de la tarjeta (Ajustes → Marca).** El dibujo del premio en la última casilla (regalo,
estrella o trofeo; contorno mientras falte, relleno al cumplirse), la celebración al completarla
(confeti, destello o ninguna, una vez por premio y respetando movimiento reducido), una franja de
imagen opcional detrás de los sellos —que se cuece en el navegador del dueño, porque satori no sabe
desenfocar— y tres vistas previas: web, Apple y Google, cada una con los campos que de verdad manda
Cadencia.

**Devolverle la tarjeta a un cliente, desde el mostrador.** El personal lo abre en el panel o en el
escáner, pone su PIN y la pantalla enseña un QR; el cliente lo escanea y recupera su tarjeta. Dura
diez minutos, sirve una sola vez y pedir otra apaga la anterior. De respaldo, el código de seis
dígitos que se dicta de viva voz. Nadie de fuera puede pedirse un código a sí mismo.

**Los correos de la cuenta salen del dominio.** `soporte@appcadencia.com` por el SMTP de Hostinger,
remitente «Cadencia», 30 por hora, con los tres textos en español y con la marca
(`supabase/correos/`, se suben con `python3 supabase/correos.py`). El dominio firma con SPF, DKIM y
DMARC. Detalles y cómo leer un envío que falla, en `CORREOS.md`.

**Red de seguridad de la app.** `error.tsx`, `global-error.tsx` y `not-found.tsx`: sin ellas,
cualquier dato inesperado dejaba al dueño mirando el «Application error» de Next, en inglés.

**pg_cron registrado y corriendo:** vencimientos diarios (10:05 UTC), limpieza de límites (10:20) y
avisos vencidos + tarjetas pendientes (cada hora, minuto 17).

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| **Precios de los planes** | Lo único que bloquea el cobro. CENPOD y Nails están en `$0`, así que no se genera nada. Falta `plan_centavos`, `cobro_dia` y `arranque` (Nails no tiene arranque). |
| Contraseña de la cuenta de plataforma | Se escribió en un chat una vez; hay que cambiarla. |
| La entrega en el mostrador, usada de verdad | Probada en la base (14 revisiones) y en el navegador, pero **cero entregas en producción**: nadie la ha usado todavía con un cliente real. |
| Ver la franja y el premio en un teléfono | Comprobado sobre el PNG que arma el servidor, no sobre un pase bajado a un iPhone y un Android. |
| Guardar un pase de Google en un teléfono | Nadie lo ha hecho todavía. |
| Insignia oficial de Apple | El botón de hoy es nuestro. Falta bajar la de Apple, como se hizo con la de Google. |
| Avisar si algo se cae | Si la red de la hora dejara de correr o una ruta empezara a fallar, nadie se entera hasta que un dueño se queje. |
| Envío del código por SMS o WhatsApp | No bloquea: la tarjeta se devuelve en el mostrador. |
| Cobro automático | Decisión tomada: se sigue cobrando a mano. Cuando toque, Mercado Pago (`POST /preapproval`); faltan las comisiones. |

## Decisiones que hay que respetar

**Producto**

- La invitación a la tarjeta va **antes** que el botón del menú: el menú es el pretexto, la tarjeta
  es el objetivo.
- La dirección de la página del local **nunca cambia**, para que los stands impresos sigan sirviendo.
- Opiniones: 4 y 5 estrellas se invitan a Google; 1 a 3 llegan solo al negocio.
- **WhatsApp uno por uno**, nunca envíos masivos.
- El personal usa **PIN, no cuentas**. Cada movimiento queda a su nombre.
- Un **premio del camino no gasta sellos**: si los gastara, nadie llegaría al premio grande.
- Avisos por la cartera: **uno al día, seis al mes**. Una lista que recibe promos a diario se apaga
  sola, y las carteras marcan al emisor que abusa.
- **La tarjeta de un cliente se devuelve en el mostrador, nunca desde internet.** Si algún día hay
  SMS, `pedir_codigo` está escrita y volver a abrirla es un `grant`. Mientras no lo haya, pedirse un
  código a uno mismo es entrar a la tarjeta de cualquiera que tenga su número.
- La **demo debe seguir funcionando siempre**: es la herramienta de venta en persona.
- **Español de México**, cálido y directo. Sin tecnicismos en lo que ve el usuario.

**Base de datos y carteras**

- Toda la aritmética y las reglas viven en el **servidor** (funciones de Postgres), no en la app.
- Al regenerar una función de Postgres, **partir de la versión vigente**, no de la migración
  original: así se perdieron una vez el freno por IP y la redacción de los intentos.
- Ojo con los **permisos por columna**: `personal` y `negocios` los tienen. Agregar una columna sin
  su `grant` tiró el inicio de sesión en producción una vez.
- **La fecha del pase es la más nueva de las tres: cliente, negocio y promo.** El iPhone pregunta con
  un `If-Modified-Since`; si la fecha no se movió, contestamos 304 y se queda con el pase viejo *para
  siempre*.
- **Un 401 solo cuando la base dijo que no.** Si la base no contestó, al iPhone se le responde 503.
  Un 401 hace que Apple borre el pase para siempre, y confundir «no existe» con «no pude preguntar»
  habría borrado los pases de todos los que preguntaran durante una caída (`rpcDetallado`).
- Un negocio en pausa contesta **503, no 401**, por lo mismo.
- **`apns-expiration: 0` no es «sin vencimiento»: es un intento y si no se puede, se tira.** Va con
  24 horas, para que Apple lo guarde y lo reintente.
- **Haberle avisado a un teléfono no es que haya venido.** Lo único que lo prueba es
  `pases_apple.bajado_en`, que solo se escribe al entregar el archivo completo.
- **La promo vencida se apaga antes de avisarle al teléfono, no después.** Si no, el teléfono llega
  con la promo todavía puesta, recibe un 304 y se queda con ella.
- Un **campo que no existía antes sí enciende la pantalla** del iPhone. Probado el 25 de noviembre.
- **Un `535` de SMTP es la contraseña, no el puerto.** Y poner una dirección en Supabase no crea el
  buzón: hay que crearlo antes en Hostinger, con su propia contraseña.
- Las **llaves privadas** nunca pasan por el chat ni por el repositorio: van directo a Vercel.
- Las imágenes del pase van **a sangre y sin bordes**: cada cartera las estira y recorta.

**Diseño**

- El **ámbar tiene tres oficios**: el punto del logo, el sello del premio y el botón principal. No se
  usa para gráficas, estados ni adornos, y encima va tinta azul, nunca blanco.
- El acabado se decide en **`globals.css`**, no en la pantalla.
- Lo que se **imprime o se escanea** no cambia de tema (`.siempre-claro`): un QR oscuro sobre fondo
  oscuro no lo lee ninguna cámara.
- **Nunca animar `transform` en un envoltorio de pantalla**: vuelve al envoltorio el bloque
  contenedor de todo lo que lleva `position: fixed` dentro.
- **Una hoja (`Sheet`) cuelga del `<body>`.** Misma familia que lo anterior: `.anim-funde` crea
  contexto de apilamiento aunque termine en opacidad 1, y dentro de él el `z-50` de la hoja dejaba de
  valer y la barra de abajo se comía su botón principal.
- Las capas decorativas van **detrás y nunca capturan clics**, con degradados y no con `blur`.
- La barra de abajo y la de guardar son **opacas, no de vidrio**.

## Archivos clave

- `src/lib/store.tsx` — modos demo / dueño / público, sesión del cliente y todas las acciones.
- `src/lib/loyalty.ts` — motor: ganancias, canjes, conversión entre mecánicas, vencimientos.
- `src/lib/fila.ts` — traducción entre Supabase y las pantallas.
- `src/lib/supabase/servidor.ts` — `rpcDetallado`, que distingue «no hay» de «no contestó».
- `src/lib/huella-tarjeta.ts` — qué de un negocio se ve en la tarjeta guardada. Hermana del
  disparador `cadencia_negocio_tocado` (migración 41): si crece una, crece la otra.
- `src/lib/wallet/` — Apple, Google y la tira de sellos. `apple-push.ts` decide si el recado
  sobrevive a un teléfono apagado.
- `src/app/api/wallet/` · `src/app/api/cron/avisos/` — las rutas de las carteras y la red horaria.
- `src/app/panel/escaner/page.tsx` — el mostrador: sumar, canjear, deshacer y reconectar.
- `src/components/panel/EntregarTarjeta.tsx` · `src/app/l/[slug]/entrega/[codigo]/page.tsx` — el QR
  que devuelve una tarjeta y donde cae al escanearlo.
- `src/components/business/TarjetaEditor.tsx` · `src/lib/premios-figuras.ts` · `src/lib/franja*.ts` —
  el editor de la tarjeta y lo que dibuja.
- `src/app/globals.css` — el sistema de diseño entero. `src/lib/tema.ts` elige claro u oscuro.
- `src/components/brand/Logo.tsx` — `puntosDelLogo`, la geometría del símbolo, única en el proyecto.
- `src/app/error.tsx` · `global-error.tsx` · `not-found.tsx` — la red de seguridad de la app.
- `supabase/migrations/*.sql` (44) · `supabase/tests/*.sql` (23) · `supabase/README.md`
- `CORREOS.md` · `GOOGLE_WALLET.md` · `APPLE_WALLET.md` — los trámites y qué pegar dónde.

**Cambios locales pendientes:** ninguno. `git status` limpio y nada sin subir. `.env.local` existe
solo en este entorno y no se sube.

## Pruebas que sí se ejecutaron

Todas pasaron. No hay errores conocidos pendientes.

- **SQL: los 23 archivos contra la base real**, en transacciones que se revierten. Reglas contra
  trampas, canjes, vencimientos, aislamiento entre negocios, bloqueo del PIN, frenos por conexión,
  teléfonos de varios países, sucursales, encargados, cobros y permisos por columna. Los tres que se
  autoevalúan: el pase que se entera de que el negocio cambió (7/7), la red que le insiste al
  teléfono que no vino (9/9) y devolverle la tarjeta a un cliente (14/14).
- **En producción, de punta a punta:** un aviso atorado cuatro horas lo recogió la red de la hora y
  el iPhone bajó el pase **tres segundos después**; un aviso personal llegó a los dos teléfonos del
  dueño en ocho segundos, con la notificación en pantalla; y el correo de cambio de contraseña llegó
  a la bandeja —no a spam—, con el remitente bueno y el enlace funcionando.
- **Apple Wallet en iPhones de verdad:** los pases registrados de CENPOD bajan la versión nueva a los
  pocos segundos del aviso (`pases_apple.bajado_en`, que solo se escribe al entregar el archivo).
- **Google Wallet:** enlace firmado de 736 caracteres (el tope son 1 800); la clase quedó `approved`.
- `npx tsc --noEmit`, `npm run lint` y `npm run build`, sin errores.
- **Pantallas, sobre la versión compilada:** 27 × 3 anchos (390 / 834 / 1440) × 2 temas, sin desbordes
  a lo ancho, textos cortados, controles tapados ni errores de consola. Cada opción de las diez
  pestañas de Ajustes, picada una por una y vuelta a medir. Quedan cinco avisos cosméticos conocidos
  (áreas de toque chicas en el selector de color y en un par de enlaces).
- **Contraste medido de los píxeles** (resuelto con un lienzo: el navegador entrega `oklab()` y leerlo
  con una expresión regular da resultados inventados). Ningún texto bajo el mínimo.
- **El editor de la tarjeta y la celebración:** las tres vistas, los dos estados de prueba, subir y
  ajustar la franja, y que al guardar **la meta, el premio, la vigencia y el saldo de los clientes no
  se muevan**. La tira del pase con una foto casi blanca al 85 % —el peor caso— pasó de 2.28:1 a
  7.74:1 de contraste, el mismo que sin foto.

## Revisión de lanzamiento (25 de noviembre, cerrada el 1 de diciembre)

Se revisaron todos los procesos contra la base real y el sitio publicado. **Ocho fallas, las ocho
arregladas:** el 401 irreversible, la promo que se apagaba tarde, el tiempo de las rutas largas
(60 s), las tres pantallas de error, dos pruebas que seguían creyendo lo de antes, la barra que se
comía el botón de las hojas, el código de verificación que cualquiera podía pedirse, y los correos
—que salían del servicio de fábrica de Supabase con tope de dos por hora para todo el proyecto—.
El informe completo está en el artifact «Revisión de lanzamiento».

## Siguiente paso exacto

**Ponerles precio a los dos negocios**, que es lo único que bloquea el cobro: hoy los dos están en
`$0` y por eso el tablero no les carga nada. En `/plataforma`, a cada negocio: `plan_centavos`,
`cobro_dia` y `arranque` (Nails Studio no tiene arranque).

**Cómo verificar que quedó bien:** entrar a `/plataforma` y ver que cada negocio tiene su cobro del
mes con su fecha, y que la suma por cobrar deja de ser cero.

Después, y sin prisa: cambiar la contraseña de la cuenta de plataforma, y **usar la entrega del
mostrador una vez con un cliente de verdad** —está probada en la base y en el navegador, pero lleva
cero usos en producción—. Para esa, la comprobación es que el cliente escanee el QR y caiga en su
tarjeta con sus sellos.
