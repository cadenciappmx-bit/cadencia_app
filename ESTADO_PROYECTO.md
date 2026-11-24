# Estado del proyecto · cadencia

Última revisión: **24 de noviembre de 2026** · `git status` limpio, todo subido a `main` (`1ff21e1`).

## Qué estamos construyendo

Software de lealtad para negocios locales de México. Un toque en el stand (NFC + QR) abre la página
del local: menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un escáner y
el dueño ve en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app` · **Sitio:** https://www.appcadencia.com (Vercel,
  publica con cada push) · **Base:** Supabase `ebrhxsqeiabfhaztbnum`, 41 migraciones aplicadas.
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo).

**Módulo en curso:** el **piloto de CENPOD ya está corriendo** (6 clientes, 7 visitas, 1 canje, 5
pases de Apple en teléfonos reales). El trabajo de estos días fue el **rediseño visual completo** —
fases 1 y 2— y arreglar lo que el uso real fue sacando a la luz.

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

**pg_cron registrado y corriendo:** vencimientos diarios (10:05 UTC), limpieza de límites (10:20) y
avisos vencidos + tarjetas pendientes (cada hora, minuto 17).

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| Insignia oficial de Apple | El botón de hoy es nuestro. Falta bajar la de Apple, como se hizo con la de Google. |
| Guardar un pase de Google en un teléfono | Nadie lo ha hecho todavía; ya no hace falta cuenta de prueba. |
| Envío del código por SMS o WhatsApp | No bloquea: el personal lo entrega en el mostrador. |
| Precios de los planes | CENPOD y Nails están en `$0`, así que no se generan cobros. Falta ponerles `plan_centavos`, `cobro_dia` y `arranque` (Nails no tiene arranque). |
| Cobro automático | Decisión tomada: se sigue cobrando a mano. Cuando toque, Mercado Pago (`POST /preapproval`); falta verificar comisiones. |
| Datos de CENPOD | Falta su ubicación (para que la tarjeta aparezca al pasar cerca) y volver a subir el logo en PNG. |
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
- `src/components/brand/CargaMarca.tsx` · `src/components/ui/Cabecera.tsx` ·
  `src/components/ui/Pestanas.tsx` · `src/components/panel/bits.tsx` — las piezas compartidas.
- `supabase/migrations/*.sql` (41) · `supabase/tests/*.sql` (21) · `supabase/README.md`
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
- **Flujos, no pinturas:** registrarse y llegar a la tarjeta con su QR, sumar un sello en el escáner,
  los cinco destinos de la barra, las pestañas de Ajustes, los filtros de Clientes, y que con
  *movimiento reducido* las animaciones se apaguen.

## Siguiente paso exacto

**Poner el precio de los dos negocios** para que el cobro empiece a generarse: hoy los dos están en
`$0` y por eso el tablero no les carga nada. En `/plataforma`, a cada negocio: `plan_centavos`,
`cobro_dia` y `arranque` (Nails Studio no tiene arranque).

De paso, lo de CENPOD que sigue abierto: su **ubicación** en Ajustes → Negocio (sin ella la tarjeta no
aparece al pasar cerca del local) y volver a subir el **logo en PNG con transparencia**.

**Cómo verificar que quedó bien:** entrar a `/plataforma` y ver que cada negocio tiene su cobro del
mes con su fecha, y que la suma por cobrar deja de ser cero. Para la ubicación: guardar Ajustes y
confirmar que en el iPhone la tarjeta sale en la pantalla de bloqueo al llegar al local.
