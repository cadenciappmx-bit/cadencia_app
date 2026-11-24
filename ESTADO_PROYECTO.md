# Estado del proyecto · cadencia

Última revisión: 19 de noviembre de 2026 · árbol limpio, todo subido a `main`.

## Qué estamos construyendo

Software de lealtad para negocios locales. Un toque en el stand (NFC + QR) abre la página del local:
menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un escáner y el dueño ve
en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app`
- **Sitio:** https://www.appcadencia.com — dominio propio (Hostinger lleva el DNS) servido por Vercel,
  plan gratis durante el piloto ($20 al mes cuando empiece a cobrar). Publica solo con cada push.
- **Base de datos:** Supabase, proyecto `ebrhxsqeiabfhaztbnum` · 19 migraciones aplicadas
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo)

**Las dos carteras ya quedaron.**

- **Apple Wallet, terminado y probado en un iPhone de verdad:** certificado puesto en Vercel, el pase
  se guarda y **se actualiza solo**. Quedó comprobado de los dos lados: el iPhone se registró con
  nosotros y volvió a preguntar en el mismo minuto en que una visita cambió el saldo.
- **Google Wallet, con permiso de publicación:** Google ya nos acepta para emitir pases de verdad,
  así que cualquier teléfono puede guardar su tarjeta, no solo las cuentas de prueba. El programa de
  CENPOD está creado y aprobado.

**Módulo en curso:** arrancar el **piloto en CENPOD**, que era la condición para salir a vender:
tener la tarjeta en las dos carteras y que todo sea real.

## Qué quedó implementado

- **Sistema de diseño 2.0 (`src/app/globals.css`).** Un solo archivo decide el acabado de toda la
  plataforma: los cinco colores de la marca, los tokens semánticos (`--superficie`, `--tinta`,
  `--borde`…), cuatro radios, cuatro elevaciones, cuatro duraciones y una curva. Las pantallas piden
  `tarjeta`, `boton boton-principal`, `pastilla`, `input`, `nota`, `opcion`, `hoja`, y no vuelven a
  elegir un color ni una sombra por su cuenta.
- **Modo oscuro** por tokens, no invirtiendo colores: la superficie pasa a ser el azul de la marca,
  la tinta pasa a ser el marfil y el ámbar se queda igual. Se elige en **Ajustes → Negocio** (claro,
  oscuro o el del sistema), vive en el navegador y no toca la base. La portada, la demo y la página
  del local se quedan siempre en claro: son la cara pública del negocio, no el panel de su dueño.
- **La forma de la casa:** cabecera azul cerrada con una onda (un SVG, porque la curva es una S y un
  radio solo sabe hacer domos), el punto ámbar de la marca asomando sobre ella, y abajo una barra
  flotante con el escáner elevado. La misma onda, en el color del negocio, cierra su página.
- **Cuatro niveles de elevación, no una sombra repetida** (hundido, tarjeta, objeto, realce,
  flotante). Cada sombra son dos capas: una apretada que apoya la pieza en el papel y otra abierta
  que es la luz del cuarto. Que todo lleve la misma sombra es lo mismo que que nada la lleve.
- **Cinco tamaños de texto con nombre** —`titulo-pantalla`, `titulo-bloque`, `titulo-seccion`,
  `cuerpo`, `menudo`, más `cifra` y `rotulo`— y ninguna pantalla inventa el suyo. Conforme crece la
  letra el interlineado se cierra y las letras se juntan.
- **La pantalla de entrada de la marca** (`CargaMarca`): los cinco puntos del símbolo apareciendo
  en orden, el ámbar al final con su escala, la palabra subiendo tres pixeles y, al cerrarse la
  "C", un destello ámbar que sale de ese punto. Después, si todavía se espera, el punto late
  despacio. La geometría no se copia: la da `puntosDelLogo`, la misma que dibuja el logotipo de la
  cabecera, así que el símbolo que se arma y el que está arriba son el mismo. Sale en cuatro
  momentos —abrir la portada, abrir la app, entrar al panel tras iniciar sesión y abrir el registro
  del local— y nunca con esqueleto antes. Dura **unos 2 s contados desde que arranca la página**, no
  desde que React hidrata: la animación la mueve el CSS, que empieza al pintar, y si el reloj de
  salida arrancara al montar, en una conexión lenta la entrada duraría dos segundos de más (en
  producción duraba 4 s). Medido con la CPU frenada 6×: 1.98 s, igual que sin frenar. En la
  portada va dentro del HTML del servidor para que sea lo primero que se ve, con un `<noscript>`
  que la esconde si no hay JavaScript, y solo sale una vez por carga de página: volver desde el
  panel no es entrar, es regresar.
- **El cambio de tema, en la primera pantalla:** un botón de sol/luna en la cabecera del panel y en
  la de las páginas sueltas. Las tres opciones (claro, oscuro, el del sistema) siguen en Ajustes.

- **Dos modos en la misma app.** Demo con datos de prueba en el navegador (Café Nogal, Estudio Nácar)
  y modo real con Supabase. Las pantallas no cambian; decide `src/lib/store.tsx`.
- **El alta ya no está abierta:** el código de cadencia se pide **al crear la cuenta** y al empezar
  el alta; son seis dígitos, los genera solo la plataforma y viven 15 minutos. Quien lo escribe lo
  aparta y tiene dos horas para terminar; después queda gastado. El código viaja en la pestaña, así
  que no se pide dos veces en el camino de cuenta → alta.
- **Tablero de la plataforma** (`/plataforma`, fuera del panel de negocio y solo para cadencia): todos los negocios con su
  dueño, desde cuándo, cuántos clientes y visitas tienen, cuánto pagan al mes y qué día, quién pagó
  este mes y cuánto falta por cobrar. Desde ahí se generan los códigos de alta y se activa o
  desactiva un negocio. La cuenta de cadencia no administra ningún local: entra directo al tablero,
  sin barra de negocio ni "da de alta tu negocio".
- **Cuenta del dueño** en `/cuenta`: crear cuenta, entrar, recuperar contraseña, cerrar sesión.
- **Personal con PIN** de 4 dígitos por turno; 5 intentos fallidos bloquean 10 minutos.
- **Motor de lealtad configurable:** sellos, puntos por gasto, cashback en pesos y paquetes de
  sesiones, con conversión de saldos al cambiar de mecánica.
- **Varias recompensas en la misma tarjeta:** "a la tercera, un descuento; a la quinta, un pan".
  Los premios del camino no gastan sellos —si los gastaran, nadie llegaría a la meta— y se reinician
  cuando la tarjeta se cierra. Se marcan con un regalo en su lugar, en la tarjeta de la página y en
  las dos carteras; el que ya se ganó y no le han dado lleva aro del color de acento.
- **Reglas contra trampas** en el servidor: visitas por día, monto mínimo y máximo, tope por visita,
  ticket único y alerta por empleado. **Visitas y canjes se deshacen** dentro de la ventana de minutos
  del negocio, con PIN y dejando registro de quién lo hizo.
- **Vencimiento de saldos** por inactividad o antigüedad, con aviso y corrida diaria (`pg_cron`).
- **El mostrador reconecta clientes:** entrega un código de una sola vez para entrar desde otro
  teléfono, y corrige el número de quien cambió de celular (se borran sus sesiones viejas).
- **Freno de solicitudes** en `unirse` y `pedir_codigo`, por conexión y por negocio.
- **Teléfonos de cualquier país:** se guarda el número completo con su lada, con la del negocio por
  omisión. Un cliente con número de Estados Unidos convive con los mexicanos.
- **El menú del local, como lo tenga:** un link (su página, un PDF en Drive, Rappi, Uber Eats) o el
  archivo subido —PDF o foto, hasta 8 MB—, que se guarda aparte y no dentro del negocio. Y el stand
  puede abrir la página o ir directo a la tarjeta, según el giro.
- **Alta en 15 minutos** (`/alta`) y **Ajustes** con todo editable, incluida la pestaña "Tu stand"
  con el QR, el enlace y un cartel imprimible.
- **Marca por negocio:** logo, colores y el sello de la tarjeta (14 dibujos o una imagen propia en
  PNG con transparencia), con vista previa en vivo.
- **Tarjeta en Google Wallet:** crea el programa y la tarjeta por la API, arma el enlace firmado y
  pone el saldo al día tras cada movimiento. Usa el botón oficial, solo cuando de verdad guarda.
- **El pase se ve como la marca del negocio, en las dos carteras:** el nombre arriba (lo escribe la
  cartera, no una imagen nuestra), contador compacto (`2/6`), una tira de sellos que se vuelve a
  dibujar con cada visita con el color y el dibujo de cada local, el regalo en el último lugar,
  recompensa, titular y el QR con el código debajo. Sigue el documento de producto del pase.
- **Avisos por la cartera:** el negocio manda una promo desde el panel y le llega al teléfono de quien
  ya guardó su tarjeta, sin apps y sin pedirle su WhatsApp. En Google es un mensaje con notificación;
  en Apple, un campo del pase que al cambiar hace que iOS muestre el aviso. Tope de uno al día y seis
  al mes, con registro de qué se mandó y qué contestó cada cartera. El panel enseña lo que está puesto
  en las tarjetas en este momento y deja **quitarlo**: no se borra, se le pone vencimiento de ahora
  mismo para que la tarjeta cambie de fecha y los teléfonos se enteren; en Google se vuelve a mandar
  el programa con la lista de mensajes vacía. La notificación que ya salió no se puede desenviar.
  En la lista de lo ya mandado cada renglón dice si está puesto y hasta cuándo, y se puede borrar:
  si todavía se veía, primero sale de las tarjetas. El renglón se marca oculto en lugar de borrarse,
  porque el tope de seis al mes tiene que seguir contándolo.
- **Facturación: el cobro existe aunque nadie lo pague.** Antes solo se guardaba el pago, y un negocio
  "debía" si no tenía pago de este mes: eso se cae con uno que arrancó el día 20, con uno que lleva
  tres meses sin pagar y con uno que estuvo en pausa. Ahora el cobro se crea solo, mes con mes, desde
  que el negocio arrancó, y el pago lo salda. El tablero enseña cuánto debe cada quien, cuántos meses
  y desde cuándo, con una franja para los atrasados y el estado de cuenta mes por mes (método, folio,
  y perdonar un mes dejando escrito por qué). Es idempotente; un negocio sin precio o en pausa no
  acumula nada. **El primer mes se cobra completo** aunque arranque el día 20: a prorrata suena justo
  y solo genera dudas por veinte pesos; si no se quiere cobrar, se perdona.
  - **El cobro se sigue haciendo a mano** (transferencia o efectivo, anotado en el tablero), y con dos
    clientes está bien así. Cuando toque automatizarlo, el proveedor elegido es **Mercado Pago**
    (`POST /preapproval`, checkout alojado, reintentos): no por la tecnología —Stripe está mejor
    documentado— sino porque un dueño de local en México ya lo tiene y paga con débito. Falta
    verificar sus comisiones en el panel: sus páginas de tarifas no se dejan leer. **Ojo: en México
    nadie puede cobrar solo por OXXO ni SPEI** —son pagos que empuja el cliente—, así que automático
    quiere decir tarjeta. Conekta es el plan B, el único que ofrece domiciliación.
- **Sucursales, si el negocio las tiene** (Ajustes → Sucursales). Al agregar la primera se pregunta lo
  único que decide todo lo demás: si comparten tarjeta —una sola, el cliente junta en todas y canjea
  en cualquiera, un cobro— o si es un negocio aparte, que se da de alta por su cuenta. Cada visita y
  cada canje guardan su sucursal, sacada de quien atendió y no de un botón en la caja. El tablero se
  filtra por local y la tarjeta aparece al pasar cerca de cualquiera (Apple admite diez puntos).
  Dos reglas que elige el dueño, porque no hay una respuesta buena para todos: **quién puede sellar**
  (cualquiera a cualquier cliente, o cada quien a los suyos) y **de quién es un cliente que va a las
  dos** (de ambas listas, o de donde lo atendieron primero). Lo que es de una sucursal es la visita;
  el cliente es del negocio, y por eso lo segundo hay que definirlo en vez de suponerlo.
- **Cuentas de encargado** (Ajustes → Accesos). Antes, dar el panel al encargado era prestarle la
  contraseña del dueño. Ahora se invita con un código de seis letras que dura 48 horas y sirve una
  vez; la persona crea su cuenta y lo canjea en `/invitacion`. Ve los clientes, visitas, canjes y
  personal de su sucursal, atiende, canjea y deshace; no cambia el programa, no abre sucursales, no
  manda la promo general, no invita a nadie y no ve el cobro. **Eso lo impide la base, no la
  pantalla.** Y `cadencia_es_miembro` ahora exige dueño por omisión: las trece funciones del
  mostrador dicen en voz alta que el gerente también, así que olvidarse del rol deja a alguien fuera
  —que se nota— en lugar de dejarlo entrar.
- **Avisos a una persona, o a una lista.** Aparte de la promo para todos, cada renglón del tablero
  trae su botón junto al de WhatsApp, y las listas que más lo piden (a una visita del premio, saldos
  por vencer, frecuentes que no han vuelto) traen uno para toda la lista. En Apple va en el pase de
  esa persona; en Google, por `loyaltyObject/{id}/addMessage`, que guarda hasta 10 por tarjeta, así
  que al mandar uno nuevo se vacía la lista antes. El texto viene sugerido según la lista, corto y
  sin saludo: la cartera ya pone el nombre del local. Freno aparte del de la promo general: **una vez
  por semana y por persona**, y a quien le toca esperar se queda fuera del envío en vez de tirarlo.
- **Red de seguridad para las carteras.** Cada cliente lleva cuándo se le avisó por última vez a su
  cartera (`clientes.carteras_en`). Si su tarjeta cambió después de eso, la limpieza de la hora lo
  recoge, le pone el saldo al día en Google y le avisa a sus iPhones. No importa quién lo cambió ni
  desde dónde: cubre el vencimiento de saldos, que corre de madrugada dentro de la base y donde no
  hay navegador que avise a nadie, y cualquier pantalla futura que toque el saldo. De paso borra los
  teléfonos que Apple dice que ya no existen.
- **Un negocio en pausa no le mata la tarjeta a nadie.** La ruta del pase leía el silencio de
  `pagina_publica` como "este pase no es tuyo" (401) y Apple, ante un 401, da de baja el pase para
  siempre: desactivar un negocio un día por falta de pago era irreversible. Ahora contesta 503.
- **El pase tiene llave propia.** Llevaba dentro el token de la sesión de la web, y al cerrar sesión
  esa fila se borraba: desde ahí el iPhone recibía 401 para siempre y la tarjeta quedaba congelada en
  lo que decía ese día, sin ruido. Ahora la llave se guarda aparte (`pases_token`) al armar el pase y
  al registrarlo. Cerrar sesión ya no lo toca; cambiarle el teléfono al cliente sí, que es cuando se
  quiere que la tarjeta vieja deje de servir.
- **Lo que se vence, se va a apagar.** El pase de Apple es un archivo que vive en el teléfono: dice lo
  que decía el día que se bajó y solo cambia si le avisamos. Una promo que llegaba a su fecha se
  quedaba escrita —y saliendo al pasar cerca del local— hasta la visita siguiente. Ahora pg_cron mira
  el reloj cada hora y le pide a `/api/cron/avisos` que la apague; la llave de ese aviso vive solo en
  la base (`ajustes_privados`). **Pendiente de registrar el trabajo de pg_cron** (ver la última parte
  de `supabase/migrations/20261123000022_avisos_vencidos.sql`): hasta entonces, un aviso vencido se
  apaga cuando el dueño lo borra desde el panel.
- **Dos textos de la tarjeta que el dueño manda** (Ajustes → Mensajes): el que se lee en la pantalla
  de bloqueo al pasar cerca del local (si lo deja vacío se usa la promo puesta, y si no hay, el
  nombre del negocio; en Android ese texto lo pone Google y no se puede cambiar), y un recado de
  siempre que vive en la tarjeta sin sonar y sin gastar de los seis avisos del mes. Guardar Ajustes
  ya les avisa a las carteras: antes el logo o el color nuevos llegaban de rebote, en la visita
  siguiente.
- **La tarjeta aparece al pasar cerca:** con la ubicación del local (Ajustes → Negocio), el pase de
  Apple la enseña en la pantalla de bloqueo y Google manda su aviso de cercanía.
- **Quien trae el pase no vuelve a escribir nada:** el enlace del reverso abre su tarjeta en línea ya
  identificada, con su sesión adentro, y la dirección se limpia sola.
- **Tarjeta en Apple Wallet, en vivo:** el pase se arma, se firma (PKCS#7 con el certificado del
  Pass Type ID) y se descarga desde la tarjeta del cliente. Se actualiza solo: el iPhone registra el
  pase, le avisamos por APNs cuando el saldo cambia y él viene por la versión nueva. El aviso y el
  de Google salen del mismo lugar (`/api/wallet/sync`) cuando el mostrador suma o canjea.
- **Landing, soporte y aviso de privacidad**, más la demo de 3 teléfonos en `/demo`.

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| Insignia oficial de Apple | Hoy el botón es nuestro. Falta bajar la de Apple, como se hizo con la de Google. |
| Ver el diseño nuevo en Google | En Apple ya está. En Google entra con el próximo movimiento de una tarjeta ya guardada, o al volver a guardarla. |
| Guardar un pase de Google en un teléfono | Nadie lo ha hecho todavía; ya no hace falta cuenta de prueba. |
| Envío del código por SMS o WhatsApp | Ya no bloquea: el personal lo entrega en el mostrador. |
| Precios de los planes | Se definen después del piloto; la landing dice "precio en tu visita". El tablero ya guarda cuánto paga cada quien. |
| Dar de alta al dueño de la plataforma | El correo ya está apuntado: queda como admin solo, en cuanto esa cuenta se registre. Hasta entonces nadie puede generar códigos ni abrir negocios nuevos. |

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
- **El pase de Apple se identifica con el token de la sesión del cliente**, el mismo que ya usa su
  tarjeta en el navegador. Así no hay una llave nueva que cuidar y, si al cliente le corrigen el
  número, sus pases viejos dejan de actualizarse igual que sus sesiones.
- **El botón oficial de una cartera solo se muestra cuando de verdad guarda el pase.**
- **La fecha del pase es la más nueva de las tres: cliente, negocio y promo.** El iPhone pregunta
  con un `If-Modified-Since`; si la fecha que le damos no se movió, contestamos 304 y se queda con
  el pase viejo *para siempre*. Por eso cambiar el color no llegaba nunca y cambiar la mecánica sí
  (convertir saldos toca a cada cliente). Cualquier dato nuevo que salga en el pase tiene que mover
  alguna de esas tres fechas.
- **Al regenerar funciones de Postgres, partir de la versión vigente**, no de la migración original:
  así se perdieron una vez el freno por IP y la redacción de los intentos.
- **Un premio del camino no gasta sellos.** Si los gastara, el cliente nunca llegaría al premio
  grande y la tarjeta dejaría de tener sentido.
- **Los avisos por la cartera tienen freno: uno al día, seis al mes.** No es un capricho: una lista
  que recibe promos a diario se apaga sola, y las carteras marcan al emisor que abusa. La plataforma
  puede conceder un aviso extra (para una demostración o un error), y ese permiso se gasta al usarse.
- **Las imágenes del pase van a sangre y sin bordes.** Cada cartera las encaja en su franja
  estirando y recortando; un panel con esquinas sale mordido en el teléfono aunque aquí se vea bien.
- **La demo debe seguir funcionando siempre**, es la herramienta de venta en persona.
- **Español de México, cálido y directo.** Sin tecnicismos en lo que ve el usuario.
- **El ámbar tiene un solo oficio:** el punto del logo, el sello del premio y el botón principal. No
  se usa para gráficas, estados ni adornos, y encima de él el texto va en azul noche, nunca blanco.
- **El acabado se decide en `globals.css`, no en la pantalla.** Si hace falta un color, un radio, una
  sombra o un tiempo nuevos, se agrega ahí con su nombre. Un valor suelto en una pantalla es, a la
  tercera semana, veinte acabados distintos.
- **Lo que se imprime o se escanea no cambia de tema** (`.siempre-claro`): el cartel del stand y los
  QR se quedan en claro pase lo que pase. Un QR oscuro sobre fondo oscuro no lo lee ninguna cámara.
- **El loader de marca es uno solo y vive en `CargaMarca`.** Tres implementaciones del mismo gesto
  son, a la tercera semana, tres gestos distintos. Y solo sale donde hay carga de verdad: si saliera
  en cada guardado o en cada cambio de campo, dejaría de significar "estoy entrando".
- **El ámbar sigue teniendo tres oficios** —el punto del logo, el sello del premio y el botón
  principal—, y en el loader es exactamente el primero: el punto que cierra la "C".
- **Las capas decorativas (luz, grano, onda, orbe, arco) van detrás y nunca capturan clics.** Se
  hacen con degradados y no con `blur`: un desenfoque grande se repinta en cada cuadro, y esto corre
  en el teléfono de quien atiende, no en una demo.
- **La barra de abajo y la de guardar son opacas, no de vidrio.** El desenfoque de fondo no se puede
  dar por hecho, y lo que queda cuando falla es un blanco translúcido con el texto asomando debajo.

## Archivos clave

- `src/lib/loyalty.ts` — motor: ganancias, canjes, conversión entre mecánicas, vencimientos.
- `src/lib/store.tsx` — modos demo / dueño / público, la sesión del cliente y todas las acciones.
- `src/lib/remote.ts` · `src/lib/fila.ts` — traducción entre Supabase y las pantallas.
- `src/lib/telefono.ts` · `src/components/ui/TelefonoInput.tsx` — números con lada.
- `src/lib/sellos.ts` · `src/components/loyalty/SelloIcon.tsx` — los 14 dibujos del sello.
- `src/lib/wallet/google.ts` — Google Wallet (clase, objeto, enlace firmado, saldo al día).
- `src/lib/wallet/tira.tsx` · `src/app/api/tira/[slug]` — la tira de sellos del pase, la misma para
  las dos carteras. `src/lib/sellos-figuras.ts` guarda los dibujos, que comparte con la página.
- `src/lib/wallet/apple.tsx` · `apple-firma.ts` · `apple-pase.ts` · `apple-push.ts` · `apple-wwdr.ts`
  — el pase de Apple: contenido, firma, armado y aviso. `src/app/api/wallet/` — las rutas de ambas.
- `src/app/panel/escaner/page.tsx` — el mostrador: sumar, canjear, deshacer y reconectar.
- `src/app/globals.css` — el sistema de diseño entero: identidad, tokens, superficies, botones,
  campos, pastillas, cabecera, navegación y movimiento. `src/lib/tema.ts` elige claro u oscuro.
- `src/components/ui/Cabecera.tsx` — la cabecera con su onda, el adorno del pie y el marco
  `Pantalla` que usan las páginas sueltas (cuenta, invitación, soporte, privacidad).
- `src/components/panel/bits.tsx` — las piezas del panel: título, sección, cifra, pulso con su
  minigráfica, ficha de segmento y estado vacío. `src/lib/serie.ts` arma las curvas del pulso.
- `src/components/brand/CargaMarca.tsx` — la pantalla de carga de la marca y el gancho `useCarga`,
  que decide cuánto se queda. `src/components/ui/Pestanas.tsx` — la fila de pestañas que se
  desplaza, con la orilla que se desvanece del lado donde queda algo por ver.
- `supabase/migrations/*.sql` (41) · `supabase/tests/*.sql` (21) · `supabase/README.md`
- `GOOGLE_WALLET.md` · `APPLE_WALLET.md` — los trámites y qué pegar en Vercel.
- `.env.production` — datos públicos de Supabase y el ID de emisor de Google.

**Cambios locales pendientes:** ninguno. `git status` limpio y nada sin subir.
`.env.local` existe solo en este entorno y no se sube.

## Pruebas que sí se ejecutaron

Todas pasaron; no hay errores conocidos pendientes.

- **SQL (11 archivos), en un Postgres local y en la base real, dentro de transacciones que se
  revierten:** reglas contra trampas, canjes, vencimientos, aislamiento entre negocios, bloqueo del
  PIN, freno de solicitudes, teléfonos de varios países, el código del mostrador, deshacer canjes y
  los pases de Apple (25 revisiones: quién puede registrar un pase, qué ve cada aparato, qué ve cada
  dueño y cuándo se considera que la tarjeta cambió) y los avisos por la cartera (27 revisiones:
  permiso, el freno de uno al día y seis al mes, el registro, que el pase de Apple se entere aunque
  el saldo no haya cambiado, y que al quitar un aviso deje de verse, la fecha se mueva, solo lo pueda
  quitar su dueño, y que borrarlo de la lista no le regale avisos del tope) y los premios del camino (18 revisiones: que no gasten sellos, que no se
  den dos veces, que se reinicien al cerrar la tarjeta y que todo eso se deshaga bien) y la plataforma
  (24 revisiones: que sin código no se abra un negocio, que un código no se reúse ni sirva vencido,
  que solo cadencia genere códigos y vea el tablero, que un dueño no pueda tocar su propio precio, y
  que desactivar apague la página de sus clientes). No dejan datos: la base real sigue con 3
  clientes, 1 visita y 0 canjes.
- **Google Wallet, contra una imitación de su API:** enlace firmado y verificable de 736 caracteres
  (Google pide menos de 1 800), crea el programa y la tarjeta la primera vez y después solo los
  actualiza. Contra Google de verdad: entra, tiene permiso y la clase quedó `approved`.
- **Apple Wallet, en producción y en un iPhone de verdad:** el pase se guardó, el teléfono quedó
  registrado y al sumar una visita el saldo del pase cambió solo (el registro del aparato y la
  consulta de vuelta quedaron en la base, en el mismo minuto del cambio). Antes de eso, **con un
  certificado de mentiras hecho para la prueba:** la firma es un PKCS#7
  desprendido que `openssl` verifica contra su cadena, con los tres atributos firmados y SHA-256. Y
  de punta a punta contra la base real (con un local de prueba que se borró después): el pase se
  descarga firmado y con su dirección de actualizaciones, el iPhone se registra (201, y 200 la
  segunda vez), pide la lista (204 cuando nada cambió), trae la versión nueva (304 si no hace falta),
  se da de baja y la bitácora de Apple llega a la consola. Sin el token de esa tarjeta, todo
  responde 401. El aviso a Apple llega a sus servidores y contesta lo que debe contestar con un
  certificado falso (`MissingProviderToken`), sin colgarse.
- **Navegador (Playwright):** cerrar sesión sale al inicio; la sesión del cliente vive 400 días en la
  cookie; un cliente con número de Estados Unidos se inscribe y el escáner lo encuentra; entregar
  código y cambiar número; canjear y deshacerlo; en un iPhone simulado, "Agregar a Apple Wallet"
  descarga el pase firmado sin que el token salga en la dirección; la demo de 3 teléfonos sigue viva.
- `npx tsc --noEmit`, `npm run lint` y `npm run build` sin errores.
- **Rediseño, sobre la versión compilada:** 27 pantallas × 3 anchos (390 / 834 / 1440) × 2 temas.
  Sin desbordes a lo ancho, sin errores de consola y sin adornos que se traguen los clics (se picó
  encima del punto ámbar y respondió la cabecera, no el adorno). Los blancos de toque menores de
  36 px que quedan son enlaces dentro de una frase y las casillas, que viven dentro de etiquetas
  grandes.
- **Contraste medido, no estimado:** se resuelve el color con un lienzo —el navegador entrega
  `oklab()` y leerlo con una expresión regular da resultados inventados— y se compone la pila de
  fondos. En claro y en oscuro no queda ningún texto bajo el mínimo salvo las estrellas vacías de
  una calificación, que son el riel y no el dato. Ejemplos: subtítulo de pantalla 5.47:1 en claro y
  7.61:1 en oscuro; etiqueta de una cifra 5.96:1 y 6.98:1.
- **Flujos de verdad, no solo pinturas:** registrarse en la página del local y llegar a la tarjeta
  con su QR; buscar a un cliente en el escáner y sumarle un sello; los cinco destinos de la barra
  de abajo; las pestañas de Ajustes; los filtros y la búsqueda sin resultados de Clientes; y que
  con *movimiento reducido* las animaciones se apaguen.
- **Los estados, no solo el estado inicial.** Una pantalla no es una foto: se pica cada opción y
  cada pastilla de las diez pestañas de Ajustes y se vuelve a medir el ancho. Así salieron dos
  desbordes que solo existían después de elegir algo —"Puntos por gasto" estiraba la página 326 px
  y la pestaña "Negocio" 15 px—, los dos por lo mismo: un campo dentro de una fila flexible mide
  por omisión lo que mide su contenido, y un campo con bandera, lada y número no cabe en un
  celular. Se arregló con `min-w-0` en el campo y en su envoltorio.
- **Que lo fijo esté fijo.** La barra de guardar de Ajustes, los modales y el escáner son
  `position: fixed`, y un envoltorio con animación de `transform` los despega del viewport y los
  manda al final del documento. Se comprueba midiendo que la barra caiga dentro de la pantalla y
  que el modal la cubra entera.

## Siguiente paso exacto

**Arrancar el piloto en CENPOD**, que ya no depende de nada técnico:

1. Imprimir el cartel de **Ajustes → Tu stand** y ponerlo en el mostrador.
2. Enseñarle a quien atiende las tres cosas del escáner: sumar, canjear y deshacer, cada una con su
   PIN.
3. Guardar la tarjeta en un Android cualquiera para verla con el diseño nuevo (Google ya nos dio
   permiso de publicación, así que ya no hace falta cuenta de prueba).

**Cómo verificar que quedó bien:** que en una semana el panel muestre clientes nuevos, visitas de
varios días y al menos un canje, sin que nadie tenga que explicar nada en la caja.
