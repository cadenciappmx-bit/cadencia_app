# Estado del proyecto · cadencia

Última revisión: **25 de noviembre de 2026** · `git status` limpio, todo subido a `main`.

## Qué estamos construyendo

Software de lealtad para negocios locales de México. Un toque en el stand (NFC + QR) abre la página
del local: menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un escáner y
el dueño ve en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app` · **Sitio:** https://www.appcadencia.com (Vercel,
  publica con cada push) · **Base:** Supabase `ebrhxsqeiabfhaztbnum`, 41 migraciones aplicadas.
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo).

**Módulo en curso:** el **piloto de CENPOD ya está corriendo** (6 clientes, 7 visitas, 1 canje, 5
pases de Apple en teléfonos reales). Después del rediseño visual (fases 1 y 2), lo último es el
**editor de la tarjeta**: el dibujo del premio, la celebración al completarla, la franja de imagen
detrás de los sellos y las tres vistas previas (web, Apple, Google).

## Qué quedó implementado

**El producto.** Alta en 15 minutos, página del local por bloques, escáner con PIN, motor de lealtad
configurable (sellos, puntos, cashback, paquetes) con conversión al cambiar de mecánica, varias
recompensas en la misma tarjeta, reglas contra trampas con deshacer, vencimiento de saldos, opiniones,
análisis por periodo con exportación a Excel, sucursales, cuentas de encargado, tablero de la
plataforma con cobro mes a mes, y avisos por la cartera (a todos, a una lista o a una persona).

**Las dos carteras, en vivo.** Apple Wallet con certificado propio, pase firmado y actualización por
APNs; Google Wallet con permiso de publicación y la clase de CENPOD aprobada. El pase se ve con la
marca del negocio y la tira de sellos se redibuja en cada visita.

**Sistema de diseño 2.0 (`src/app/globals.css`).** Un solo archivo decide el acabado: los cinco
colores de la marca, tokens semánticos (`--superficie`, `--tinta`, `--borde`…), cuatro radios, cuatro
niveles de elevación, cuatro duraciones y una curva. Las pantallas piden `tarjeta`, `boton`,
`pastilla`, `input`, `nota`, `opcion`, `hoja`; ninguna elige un color ni una sombra por su cuenta.
Cinco tamaños de texto con nombre (`titulo-pantalla`, `titulo-bloque`, `titulo-seccion`, `cuerpo`,
`menudo`, más `cifra` y `rotulo`).

**La forma de la casa.** Cabecera azul cerrada con una onda (un SVG: la curva es una S y un radio
solo sabe hacer domos), el punto ámbar asomando sobre ella, y abajo una barra flotante con el
escáner elevado. La misma onda, en el color del negocio, cierra su página.

**Modo oscuro** por tokens, no invirtiendo colores: la superficie pasa a ser el azul de la marca y la
tinta el marfil; el ámbar no se mueve. Botón de sol/luna en la cabecera; las tres opciones (claro,
oscuro, el del sistema) en Ajustes → Negocio. La portada, la demo y la página del local se quedan
siempre en claro: son la cara pública del negocio, no el panel de su dueño.

**La entrada de marca (`CargaMarca`).** Los cinco puntos del símbolo apareciendo en orden, el ámbar
al final con su escala, la palabra subiendo tres pixeles y, al cerrarse la "C", un destello ámbar.
La geometría la da `puntosDelLogo`, la misma del logotipo de la cabecera. Sale en cuatro momentos
—portada, app, panel tras iniciar sesión, registro del local— y nunca con esqueleto antes. Dura ~2 s
**contados desde que arranca la página**, no desde que React hidrata (medido con la CPU frenada 6×:
1.98 s). En la portada va en el HTML del servidor, con un `<noscript>` que la esconde.

**Red de seguridad para las carteras.** Cada cliente lleva cuándo se le avisó (`clientes.carteras_en`)
y cada negocio cuándo cambió lo que sale en el pase (`negocios.actualizado_en`, por disparador). Si la
tarjeta cambió después, la limpieza de la hora la recoge, pone el saldo al día en Google, refresca el
programa si lo que cambió fue el negocio, y avisa a los iPhones. Cubre el vencimiento de saldos, que
corre de madrugada dentro de la base y donde no hay navegador que avise a nadie.

**Los correos de la cuenta salen del dominio.** `soporte@appcadencia.com` por el SMTP de Hostinger, remitente
«Cadencia», con los tres textos en español y con la marca (`supabase/correos/`, se suben con
`python3 supabase/correos.py`). Antes salían del servicio de fábrica de Supabase, en inglés y con **tope de 2
correos por hora para todo el proyecto**: con tres altas en una hora, la tercera persona no recibía nada. Ahora 30.
Comprobado de punta a punta el 1 de diciembre: llega a la bandeja, no a spam, con el remitente bueno y el enlace
funcionando. El dominio tiene SPF, DKIM y DMARC. Los detalles y cómo leer un envío que falla, en `CORREOS.md`.

**Devolverle la tarjeta a un cliente, desde el mostrador.** El personal lo abre en el panel (o en el escáner),
pone su PIN y la pantalla enseña un QR; el cliente lo escanea y recupera su tarjeta. La entrega dura diez minutos,
sirve una sola vez y pedir otra apaga la anterior. De respaldo queda el código de seis dígitos que se dicta de viva
voz. Lo que se cerró: nadie de fuera puede pedirse un código a sí mismo —`pedir_codigo` ya no devuelve el código ni
se puede llamar desde fuera— y «modo prueba» desapareció del producto.

**El editor de la tarjeta (Ajustes → Marca).** Cuatro cosas nuevas, todas visuales y ninguna toca el
programa, el saldo ni la vigencia:

- **El dibujo del premio** en la última casilla: regalo, estrella o trofeo. En contorno mientras
  falten sellos; relleno, y con el renglón «Premio disponible», cuando la meta está cumplida. Las
  figuras viven en `src/lib/premios-figuras.ts`, la misma fuente para la página y para el pase.
- **La celebración** al completarla: confeti, destello o ninguna, con botón para probarla. En la
  tarjeta del cliente sale **una vez por premio** —lo ya visto queda apuntado en su teléfono— y con
  *movimiento reducido* no sale ninguna, pero el recado del premio se queda donde estaba.
- **La franja**: una imagen opcional detrás de los sellos, con opacidad, desenfoque, zoom y arrastre
  para encuadrarla. Se **cuece en el navegador del dueño** (`src/lib/franja-horno.ts`) porque satori
  —quien dibuja la tira del pase— no sabe desenfocar: así la imagen que ve al configurar es,
  literalmente, el mismo archivo que llega al iPhone. Al cocerla se **mide** y se le echa el velo
  justo para que los sellos no se pierdan en la foto, y el renglón del premio va sobre una placa
  sólida del color de la tarjeta.
- **Tres vistas previas** —web, Apple Wallet, Google Wallet— con dos estados de prueba (a un sello
  del premio, y premio disponible). Cada cartera con los campos que de verdad manda Cadencia, no con
  una maqueta bonita: Apple apila encabezado, tira, secundarios y código; Google empieza por el
  programa, enseña el código arriba y deja la imagen grande al final.

**pg_cron registrado y corriendo:** vencimientos diarios (10:05 UTC), limpieza de límites (10:20) y
avisos vencidos + tarjetas pendientes (cada hora, minuto 17).

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| Insignia oficial de Apple | El botón de hoy es nuestro. Falta bajar la de Apple, como se hizo con la de Google. |
| Guardar un pase de Google en un teléfono | Nadie lo ha hecho todavía; ya no hace falta cuenta de prueba. |
| Ver la franja y el premio en un teléfono de verdad | Aquí se comprobó sobre el PNG que de verdad arma el servidor, no sobre un pase bajado a un iPhone y un Android. Falta esa última mirada. |
| Envío del código por SMS o WhatsApp | No bloquea: el personal lo entrega en el mostrador. |
| Precios de los planes | CENPOD y Nails están en `$0`, así que no se generan cobros. Falta ponerles `plan_centavos`, `cobro_dia` y `arranque` (Nails no tiene arranque). |
| Cobro automático | Decisión tomada: se sigue cobrando a mano. Cuando toque, Mercado Pago (`POST /preapproval`); falta verificar comisiones. |
| Datos de CENPOD | Falta su ubicación (para que la tarjeta aparezca al pasar cerca) y volver a subir el logo en PNG. |
| Avisar si algo se cae | Hoy, si la red de la hora dejara de correr o una ruta empezara a fallar, nadie se entera hasta que un dueño se queje. |
| Contraseña de la cuenta de plataforma | Se escribió en un chat una vez; hay que cambiarla. |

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
  siempre*. Cualquier dato nuevo que salga en el pase tiene que mover alguna de esas tres.
- Las **llaves privadas** nunca pasan por el chat ni por el repositorio: van directo a Vercel.
- Un negocio en pausa contesta **503, no 401**: Apple, ante un 401, da de baja el pase para siempre.
- **`apns-expiration: 0` no es "sin vencimiento": es un intento y si no se puede, se tira.** Un pase
  vive en un teléfono que de madrugada está apagado o sin señal, así que el aviso se perdía aunque
  Apple contestara 200. Va con 24 horas, para que Apple lo guarde y lo reintente.
- Un **campo que no existía antes sí enciende la pantalla**. Apple solo documenta el caso de un
  campo que cambia de valor, y por eso quedó la duda de si el primer aviso de un cliente llegaría
  en silencio. Probado el 25 de noviembre en un iPhone sin aviso previo: salió la notificación. El
  campo de la promo se queda como está, apareciendo y desapareciendo con ella.
- **Un `535` de SMTP es la contraseña, no el puerto.** Llega después de que la conexión y el cifrado
  funcionaron, así que cambiar de 465 a 587 es perder la tarde. Y poner una dirección en Supabase no crea el
  buzón: hay que crearlo antes en Hostinger, con su propia contraseña.
- **La tarjeta de un cliente se devuelve en el mostrador, nunca desde internet.** Si algún día hay SMS o
  WhatsApp, `pedir_codigo` está escrita y lista; volver a abrirla es un `grant`. Mientras no lo haya, pedirse un
  código a uno mismo es entrar a la tarjeta de cualquiera que tenga su número.
- **Una hoja (`Sheet`) cuelga del `<body>`, no de donde se escribe.** La pantalla del panel viene envuelta en
  `.anim-funde`, y una animación de opacidad crea contexto de apilamiento aunque termine en opacidad 1: dentro de
  él, el `z-50` de la hoja deja de valer y la barra flotante de abajo se comía su botón principal. Es la misma
  familia que lo de no animar `transform` en un envoltorio de pantalla.
- **Un 401 solo cuando la base dijo que no.** Si la base no contestó, al iPhone se le responde 503. Un 401 hace
  que Apple borre el pase del teléfono para siempre, y confundir "no existe" con "no pude preguntar" habría
  borrado los pases de todos los clientes que preguntaran durante una caída (`rpcDetallado` en
  `src/lib/supabase/servidor.ts`).
- **La promo vencida se apaga antes de avisarle al teléfono, no después.** Entre una cosa y la otra pasan dos
  segundos y los teléfonos contestan en ese rato: llegaban con la promo todavía puesta, recibían un 304 y se
  quedaban con ella. `tarjetas_pendientes` dice ahora cuáles vienen por una promo vencida.
- **Haberle avisado a un teléfono no es que haya venido.** Lo único que prueba que el pase nuevo
  llegó es `pases_apple.bajado_en`, que solo se escribe al entregar el archivo completo. La red de
  la hora insiste mientras esa fecha sea anterior al cambio, hasta tres días.
- Las imágenes del pase van **a sangre y sin bordes**: cada cartera las estira y recorta.

**Diseño**

- El **ámbar tiene tres oficios**: el punto del logo, el sello del premio y el botón principal. No se
  usa para gráficas, estados ni adornos, y encima va tinta azul, nunca blanco.
- El acabado se decide en **`globals.css`**, no en la pantalla. Un valor suelto es, a la tercera
  semana, veinte acabados distintos.
- Lo que se **imprime o se escanea** no cambia de tema (`.siempre-claro`): un QR oscuro sobre fondo
  oscuro no lo lee ninguna cámara.
- El **loader de marca es uno solo** (`CargaMarca`) y solo sale donde hay carga de verdad.
- Las capas decorativas (luz, grano, onda, orbe, arco) van **detrás y nunca capturan clics**, y se
  hacen con degradados y no con `blur`: esto corre en el teléfono de quien atiende.
- La barra de abajo y la de guardar son **opacas, no de vidrio**: el desenfoque de fondo no se puede
  dar por hecho.
- **Nunca animar `transform` en un envoltorio de pantalla**: vuelve al envoltorio el bloque
  contenedor de todo lo que lleva `position: fixed` dentro, y la barra de guardar y los modales se
  van al final del documento.

## Archivos clave

- `src/lib/store.tsx` — modos demo / dueño / público, sesión del cliente y todas las acciones.
- `src/lib/loyalty.ts` — motor: ganancias, canjes, conversión entre mecánicas, vencimientos.
- `src/lib/remote.ts` · `src/lib/fila.ts` — traducción entre Supabase y las pantallas.
- `src/lib/huella-tarjeta.ts` — qué de un negocio se ve en la tarjeta guardada. Es hermana del
  disparador `cadencia_negocio_tocado` en la migración 41: si crece una, crece la otra.
- `src/lib/wallet/` — Apple (`apple*.ts`) y Google (`google.ts`), más la tira de sellos (`tira.tsx`).
- `src/app/api/wallet/` · `src/app/api/cron/avisos/` — las rutas de las dos carteras y la red horaria.
- `src/app/panel/escaner/page.tsx` — el mostrador: sumar, canjear, deshacer y reconectar.
- `src/app/globals.css` — el sistema de diseño entero. `src/lib/tema.ts` elige claro u oscuro.
- `src/components/brand/Logo.tsx` — `puntosDelLogo`, la geometría del símbolo, única en el proyecto.
- `src/lib/premios-figuras.ts` · `src/lib/franja.ts` · `src/lib/franja-horno.ts` — el dibujo del
  premio y la franja: medidas, encuadre y el horno que la deja lista.
- `src/components/business/TarjetaEditor.tsx` — el editor de la tarjeta, con las tres vistas previas.
- `src/components/loyalty/Celebracion.tsx` · `src/components/loyalty/PasePreview.tsx` — la fiesta al
  completar la tarjeta y las maquetas de las dos carteras.
- `src/components/brand/CargaMarca.tsx` · `src/components/ui/Cabecera.tsx` ·
  `src/components/ui/Pestanas.tsx` · `src/components/panel/bits.tsx` — las piezas compartidas.
- `src/lib/wallet/apple-push.ts` — el aviso a Apple. El `apns-expiration` de aquí decide si el
  recado sobrevive a un teléfono apagado.
- `src/app/error.tsx` · `src/app/global-error.tsx` · `src/app/not-found.tsx` — la red de seguridad: sin ellas,
  cualquier dato inesperado dejaba al dueño mirando el "Application error" de Next, en inglés y sin a dónde ir.
- `src/components/panel/EntregarTarjeta.tsx` · `src/app/l/[slug]/entrega/[codigo]/page.tsx` — devolverle la
  tarjeta a un cliente: el QR del mostrador y donde cae al escanearlo.
- `CORREOS.md` · `supabase/correos/*.html` · `supabase/correos.py` — los tres correos de la cuenta, de dónde
  salen y qué mirar cuando uno no sale.
- `supabase/migrations/*.sql` (44) · `supabase/tests/*.sql` (23) · `supabase/README.md`
- `GOOGLE_WALLET.md` · `APPLE_WALLET.md` — los trámites y qué pegar en Vercel.

**Cambios locales pendientes:** ninguno. `git status` limpio y nada sin subir. `.env.local` existe
solo en este entorno y no se sube.

## Pruebas que sí se ejecutaron

Todas pasaron. No hay errores conocidos pendientes.

- **SQL (21 archivos), en la base real dentro de transacciones que se revierten:** reglas contra
  trampas, canjes, vencimientos, aislamiento entre negocios, bloqueo del PIN, freno de solicitudes,
  teléfonos de varios países, deshacer canjes, pases de Apple (25 revisiones), avisos por la cartera
  (27), premios del camino (18), plataforma (24), sucursales, encargados, cobros, permisos por
  columna, y **el pase que se entera de que el negocio cambió** (7 revisiones: que el color mueva la
  fecha, que el Wi-Fi no la mueva, que la fecha del pase gane a la del cliente, que la red la recoja
  diciendo por qué, que deje de estar pendiente al avisarle, y que un negocio en pausa no despierte
  a nadie). No dejan datos.
- **La red de la hora le insiste al teléfono que no vino** (7 revisiones): que sin pase de Apple no
  cambie nada, que un pase que bajó el archivo *antes* del cambio siga pendiente aunque la app ya
  haya marcado la tarjeta como atendida, que uno que nunca bajó nada también, que deje de estarlo
  cuando el teléfono de verdad viene, que no se insista una semana después y que un negocio en pausa
  no despierte a nadie. Las dos revisiones del medio fallan con el código de antes.
- **El aviso, de punta a punta en producción, el 25 de noviembre.** La tarjeta que llevaba cuatro
  horas atorada (aviso a la 01:05:59, pase sin bajar desde la 01:04:12) la recogió la red de la
  hora a las 05:17:06 y el iPhone bajó el pase a las 05:17:09, tres segundos después. Y un aviso
  personal mandado a las 05:40:51 llegó a los dos teléfonos del dueño a las 05:40:59, con la
  notificación en pantalla.
- **Apple Wallet en producción, en iPhones de verdad:** los cinco pases registrados de CENPOD
  bajaron la versión nueva a los pocos segundos del aviso (queda escrito en `pases_apple.bajado_en`,
  que solo se escribe cuando se entrega el archivo completo, no en un 304).
- **Google Wallet:** enlace firmado de 736 caracteres (el tope son 1 800); contra Google de verdad,
  la clase quedó `approved`.
- `npx tsc --noEmit`, `npm run lint` y `npm run build`, sin errores.
- **Rediseño, sobre la versión compilada:** 27 pantallas × 3 anchos (390 / 834 / 1440) × 2 temas, sin
  desbordes a lo ancho ni errores de consola; cero textos cortados y cero controles tapados por la
  barra de abajo; cada opción de las diez pestañas de Ajustes picada una por una y vuelta a medir.
- **Contraste medido de los píxeles** (el color se resuelve con un lienzo: el navegador entrega
  `oklab()` y leerlo con una expresión regular da resultados inventados). Ningún texto bajo el mínimo
  salvo las estrellas vacías de una calificación, que son el riel y no el dato. Subtítulo de
  pantalla: 5.47:1 en claro, 7.61:1 en oscuro.
- **El editor de la tarjeta, sobre la versión compilada:** las tres vistas sin desbordes, los dos
  estados de prueba, el confeti y el destello (que salen y se van solos), subir una imagen, cambiar
  desenfoque, zoom y encuadre arrastrando —y que el desenfoque en cero devuelva la nítida—, que la
  franja se vea en las tres vistas, quitarla, y que al guardar y recargar queden el ícono, la
  celebración y la franja mientras **la meta, el premio, la vigencia y el saldo de los clientes no se
  mueven**. En oscuro, todo el texto de Marca pasa AA.
- **La celebración, en la tarjeta del cliente:** no sale a un sello del premio, sale al completarla,
  se quita sola, no se repite al volver a abrirla, y con movimiento reducido no sale.
- **La tira del pase, el PNG de verdad:** se armó con el mismo código que firma el `.pkpass` y que
  sirve la `heroImage` de Google. Con una foto casi blanca al 85 % —el peor caso— el fondo del
  renglón pasó de 2.28:1 a 7.74:1 contra el blanco, exactamente el mismo que sin foto.
- **Flujos, no pinturas:** registrarse y llegar a la tarjeta con su QR, sumar un sello en el escáner,
  los cinco destinos de la barra, las pestañas de Ajustes, los filtros de Clientes, y que con
  *movimiento reducido* las animaciones se apaguen.

## Revisión de lanzamiento (25 de noviembre)

Se revisaron todos los procesos contra la base real y el sitio publicado. Seis fallas: cinco arregladas y subidas
—el 401 irreversible, la promo que se apagaba tarde, el tiempo de las rutas largas (60 s), las tres pantallas de
error y dos pruebas que seguían creyendo lo de antes— y una que no era de código: el código de verificación del
cliente. Esa se resolvió el mismo día: la tarjeta se devuelve en el mostrador. El informe está en el artifact
«Revisión de lanzamiento».

## Siguiente paso exacto

**Poner el precio de los dos negocios** para que el cobro empiece a generarse: hoy los dos están en
`$0` y por eso el tablero no les carga nada. En `/plataforma`, a cada negocio: `plan_centavos`,
`cobro_dia` y `arranque` (Nails Studio no tiene arranque).

De paso, lo de CENPOD que sigue abierto: su **ubicación** en Ajustes → Negocio (sin ella la tarjeta no
aparece al pasar cerca del local) y volver a subir el **logo en PNG con transparencia**.

Y, cuando haya un teléfono a la mano: entrar a Ajustes → Marca, elegir el dibujo del premio, subir
una franja y guardar. En unos minutos el pase de CENPOD en el iPhone tiene que verse con la imagen
nueva, porque cambiar la marca mueve `negocios.actualizado_en` y la red de la hora recoge las
tarjetas. Es la única parte de esto que todavía no se ha visto en un teléfono de verdad.

**Cómo verificar que quedó bien:** entrar a `/plataforma` y ver que cada negocio tiene su cobro del
mes con su fecha, y que la suma por cobrar deja de ser cero. Para la ubicación: guardar Ajustes y
confirmar que en el iPhone la tarjeta sale en la pantalla de bloqueo al llegar al local.
