# Estado del proyecto · cadencia

Última revisión: **23 de diciembre de 2026** · `git status` limpio.
`main` en `41827f3`, publicado. Rama `claude/app-ios` en `597e90a`, **sin fusionar**.

> **Si `supabase/aplicar.py` da 401, es el secreto de red, no el token.** El proxy sustituye siempre
> la cabecera `Authorization` de `api.supabase.com` por el secreto guardado en el entorno, así que
> un token pegado en el chat **no sirve**: hay que guardarlo con `request_credential`. Y hay que
> guardarlo con cabecera `Authorization` y prefijo `Bearer` explícitos: sin ellos se manda crudo y
> Supabase contesta «Format is Authorization: Bearer [token]», que es otro error distinto de
> «Invalid access token». El token es un *Personal Access Token* de los ajustes de la cuenta
> (`supabase.com/dashboard/account/tokens`), no una llave del proyecto; empieza con `sbp_`. Rama `claude/app-ios` en `597e90a`, **15 commits sin fusionar**.

## Qué estamos construyendo

Software de lealtad para negocios locales de México. Un toque en el stand (NFC + QR) abre la página
del local; el personal suma visitas desde un escáner (con PIN, que desde hoy se puede apagar) y el
dueño ve en su panel a quién atender hoy. La tarjeta del cliente vive en Apple Wallet y Google Wallet — **no hay app para el
cliente, y ese es el argumento de venta**.

- **Repositorio:** `cadenciappmx-bit/cadencia_app` · **Sitio:** https://www.appcadencia.com (Vercel,
  publica con cada push a `main`) · **Base:** Supabase `ebrhxsqeiabfhaztbnum`.
- **En producción:** **19 negocios** (el documento decía 15; estaba corto). 4 pagan $149/mes
  (El Buen Frappe Coffee, Ocampo Detailing, Pedi Medi, Xhinails); 7 siguen en $0.
- Por giro: 10 autolavados, 3 clínicas, 2 estéticas, 2 tiendas, 1 cafetería. **Dos de esas «tiendas» son
  florerías** (BUENA FLOR y LARRY FLORERÍA & BODEGA): no existe el giro florería.

**Módulo activo: fechas especiales por cliente** (rama `claude/fechas-especiales`). Es para el giro de
florerías y parecidos, no para un cliente suelto. La app de iOS (rama `claude/app-ios`) sigue trabada en
la Mac del dueño, que es tarea suya; los dos frentes no se estorban.

## Qué quedó implementado

**En `main`, ya publicado.** Todo el producto anterior, más lo de esta tanda: las dos recompensas
visibles en la tarjeta con premios en el camino; el tablero de cobros como hoja editable en el
renglón; los sellos de bienvenida configurables; el enlace público de cada negocio con botón de
copiar; el buscador del escáner que ya no abre el teclado en celular; cerrar sesión que no saca al
navegador; la cabecera del celular reducida a un avatar con todo adentro; y **el PIN del mostrador,
que ahora se puede apagar por negocio**.

**«No reconocimos ese código» (28 de diciembre).** El Buen Frappe estuvo varios días sin poder sellar: su
cuenta no tenía ninguna sesión abierta y el panel, sin sesión, enseñaba la demo —otra cafetería, con
clientes de mentira—. Dos defectos: `signOut()` cerraba la sesión en TODOS los aparatos, y no tener
sesión bastaba para ver la demo. Ahora salir afecta solo a ese aparato, el panel sin sesión pide entrar
(la demo solo con `?demo=1`), y el escáner consulta la base antes de decir que un código no existe.

**La portada V3 está ENCENDIDA en producción** desde el 28 de diciembre. `appcadencia.com` sirve la V3,
comprobado en el sitio en vivo: carga en 2.2 s y sin errores de JS. La enciende
`NEXT_PUBLIC_CADENCIA_PORTADA_V3=1`, que vive en `.env.production` —versionado en el repo, porque la
variable se fija al compilar y por ahí se puede revisar en el historial—.

> **Para volver a la portada anterior:** pon esa variable en `0` o borra la línea de `.env.production` y
> despliega. El código de la portada de antes sigue entero en `src/app/page.tsx`; no se borró nada.

Antes de encenderla se revisó con la variable puesta en local: los 8 anclajes existen, los 5 enlaces
internos responden 200, el contacto va a soporte@appcadencia.com, el simulador avanza los sellos (6→7→8),
la vista de Apple Wallet abre, a 320 px no hay desbordamiento y el tema oscuro se ve igual que el claro
—correcto: la portada no sigue el tema del dispositivo—. Encenderla **solo cambia la portada**: el alta,
los pases, el panel y la base no se tocan.

Pendiente cosmético: a 320 px la pastilla de «Añadir sello» tapa un poco el «Un café gratis» de la
tarjeta del héroe.

**Florería y Detailer** en el catálogo de giros, y eso **sí cambió** para los 21 negocios: aparecen en el
alta y en Ajustes. Es aditivo; `negocios.giro` es `text` sin restricción de valores y ninguna función del
servidor valida la lista, así que no hizo falta migración.

> **Si se publica la portada, tienen que ir juntas.** La lista de giros de la V3 está escrita a mano en
> `interacciones.js`, no sale del catálogo, y ya anuncia Florería y Detailer. La portada sin los giros
> prometería lo que el alta no ofrece.

**El turno aguanta las recargas**, ya en `main`. Venía de un mostrador: metían el perfil del
operador «una, dos, hasta tres veces» por venta. El turno vivía solo en memoria. Ahora el servidor
emite un **pase** que el navegador guarda —nunca el PIN—, caduca a las 14 horas sin usarse y cada
movimiento lo renueva. Viaja en `p_pin` y se distingue por su forma (4 dígitos contra 64
hexadecimales), así que ninguna de las doce funciones que sellan cambió de firma.

**cadencia en la pantalla de inicio**, ya en `main`. Manifiesto e íconos generados de la geometría
del logo (`herramientas/generar-iconos.js`), con un maskable más encogido porque Android recorta
según la forma del teléfono. Y un aviso en Hoy con los dos caminos: botón real de instalar en
Chrome, instrucciones en iPhone, que ahí no hay botón para nadie. El lector de QR bajó de 60 a 10
cuadros por segundo: descifrar en cada cuadro calentaba el teléfono y hacía que Safari tirara la
pestaña, que es lo que borraba el turno.

**Borrar a un cliente**, ya en `main`. No existía en ningún lado, y hacían falta tres idas a la base
a mano para limpiar clientes de prueba. Es del dueño, enseña los números reales antes de preguntar y
obliga a escribir BORRAR. Se borra de verdad: un borrado suave dejaría el teléfono ocupado por el
índice único y esa persona no se podría volver a registrar.

**El aviso de cuenta en pausa**, ya en `main`. La pausa siempre funcionó —la base rechaza sellar,
canjear e inscribir—, pero el panel no lo decía y el dueño se enteraba hasta que le tronaba un
sello. El dato llegaba y nunca se mapeaba.

**El calendario de fechas especiales**, ya en `main`: el cliente
guarda el cumpleaños de su mamá, su aniversario, y el negocio ve cuáles se acercan con el aviso listo
para mandarlo. Migración 56 aplicada en producción; el bloque está **apagado en los 18 negocios**, así
que mientras nadie lo prenda no cambia nada.

**En la rama `claude/app-ios`, sin fusionar.** Proyecto de Capacitor (`capacitor.config.ts`,
`app-shell/`), ícono 1024 generado desde la geometría del logo, pantalla de sin conexión, borrado de
cuenta con 14 días de gracia, avisos push al dueño (cola en la base + ruta que los manda) y el puente
nativo `src/lib/nativo.ts`.

**La base va por delante del código.** Las migraciones 53 (`borrar_mi_cuenta`) y 54
(`avisos_al_dueno`) **ya están aplicadas en producción** aunque su pantalla viva solo en la rama. Es
seguro: nada en `main` las llama, y los avisos no salen sin la llave de APNs. La 55 (PIN opcional)
también está aplicada, y esa sí tiene su pantalla en `main`.

## Qué sigue incompleto

| Qué | Qué falta |
| --- | --- |
| Publicar la app | macOS 26 y Xcode 26. Xcode 16.4 no instala en un iPhone con iOS 26.6 |
| Avisos push | Una llave `.p8` de APNs en Vercel. Sin ella la cola se llena y no se manda nada |
| Cámara nativa | El puente está; no hay lector instalado. Hoy usa la del navegador, que funciona |
| Ficha de la tienda | Capturas, textos y el formulario de privacidad |
| Aviso de baja | Solo se ve en Ajustes, no en todo el panel. Es pulido, no requisito |

## Decisiones y requisitos que hay que respetar

- **Las llaves privadas nunca pasan por el chat ni por el repositorio: van directo a Vercel.**
- **La app abre el sitio en vivo**, no trae las pantallas adentro. Así un cambio de pantalla llega sin
  pasar por Apple. El costo es la regla 4.2 de Apple, que rechaza envoltorios: hay que llegar a
  revisión con lo nativo hecho.
- **Lo que toca la web no se toca por la app.** El puente `nativo.ts` no importa nada de Capacitor —
  mira el objeto que la app inyecta— así que el paquete de la web no crece. Comprobarlo con
  `grep -rl "registerPlugin" .next/static` después de cada build.
- **El borrado de cuenta tiene dos tiempos.** Se pide, el negocio se apaga; a los 14 días se borra.
  Un negocio con más de un dueño no se va. Cancelar devuelve el estado anterior, no «encendido».
- **Los sellos de bienvenida nunca llegan a la meta** y solo alcanzan a quien se inscribe después.
- **El PIN opcional no afloja nada más.** Apagado, sigue haciendo falta decir *quién* atiende, y ese
  empleado tiene que existir y estar activo: así el reporte por persona y la alerta por empleado
  siguen cuadrando. El candado pasa a ser la sesión del panel. Por omisión va **prendido**, y como
  ningún negocio dado de alta hasta hoy tiene la llave en `reglas`, a todos les quedó igual.
- **Los avisos al dueño son los dos que el panel ya marcaba** (opinión bajo su umbral, empleado sobre
  su `alertaFactor`), con un piso de cinco visitas para el segundo. No se inventaron categorías.
- **Las fechas especiales no mandan nada solo.** Todo lo que le llega al cliente lo sigue disparando el
  dueño con un toque. El envío automático se dejó fuera a propósito: es la función que justifica un plan
  más caro, y para 27 clientes una llamada vende más que una notificación.
- **`unirse` no se tocó.** Ya devuelve el token, así que el «paso opcional del registro» es la propia
  tarjeta con `?nuevo=1`. La función más crítica del sistema quedó intacta.
- **Del tercero solo se guardan dos cosas:** la etiqueta con la que el cliente lo nombra y el día. Nunca
  su teléfono ni su nombre completo. Es gente que no dio su permiso, y así esto no se vuelve una libreta
  de contactos en la sombra. `/privacidad` ya lo dice con su propia sección.
- **En PL/pgSQL un `and` no garantiza el orden de evaluación.** Una prueba con un borrado en medio de la
  cadena fallaba de forma intermitente. Si ves pasos sueltos donde cabría un `and`, es por eso.
- La cuenta de Apple es **individual**; el nombre de la persona sale en la ficha y está aceptado.
- El identificador es `com.appcadencia.panel`, de la familia de `pass.com.appcadencia.lealtad`.

## Archivos clave

- `capacitor.config.ts` · `app-shell/` — la app. Borrarlos deja la web igual.
- `src/lib/nativo.ts` — el puente. `enNativo()`, `useNativo()`, `escanearNativo()`, `pedirAvisos()`.
- `src/components/panel/BorrarCuenta.tsx` · migración 53 · `supabase/tests/prueba_borrar_mi_cuenta.sql`
- `src/lib/avisos/apns-app.ts` · `src/app/api/cron/avisos-app/route.ts` · migración 54
- `supabase/migrations/20261216000055_el_pin_puede_ser_opcional.sql` — una sola función,
  `cadencia_quien_atiende`, por la que pasan sellar, canjear, deshacer, lotes y entregar tarjeta.
- `supabase/migrations/20261218000056_fechas_especiales.sql` — tabla `fechas_cliente`, el filtro
  `fechas_proximas` y las tres funciones del cliente con token.
- `src/components/loyalty/EditorDeFechas.tsx` — el formulario y la lista, sin saber de dónde salen los
  datos. Lo usan el cliente (`MisFechas`) y el mostrador (`FechasDelCliente`): una sola forma, dos
  fuentes.
- `src/components/panel/FechasProximas.tsx` — la lista de Hoy, con el aviso ya redactado por renglón.
- `APP_IOS.md` — la guía de la app, con los pasos de la Mac y lo revisado en el primer arranque.

**Cambios locales pendientes: ninguno.** Ambas ramas limpias y subidas.

## Pruebas que sí se ejecutaron

Contra la base real, cada una en una transacción que se revierte:

| Prueba | Resultado |
| --- | --- |
| `prueba_sellos_de_bienvenida.sql` | **11/11** |
| `prueba_borrar_mi_cuenta.sql` | **11/11** |
| `prueba_avisos_al_dueno.sql` | **11/11** |
| `prueba_pin_opcional.sql` | **14/14** |
| `prueba_fechas_especiales.sql` | **19/19** |
| `prueba_borrar_cliente.sql` | **11/11** |
| `prueba_pase_de_turno.sql` | **13/13** |

La de turnos cubre lo que importa: que el pase selle igual que el PIN, que cada uso lo renueve, que
uno vencido, cerrado, de otro negocio o de otra persona no sirva, que dar de baja al empleado lo
mate, y **que el PIN de cuatro dígitos siga funcionando igual** — eso último es lo que protege a los
19 negocios, porque la migración tocó `cadencia_quien_atiende`, por donde pasa todo lo que sella.

Y al tocar el PIN se volvieron a correr las que ya existían, para probar que no se rompió nada:
`prueba_pin_bloqueo` (los 5 intentos y el bloqueo, idénticos), `prueba_funciones`, `prueba_limites`,
`prueba_encargados`, `prueba_lotes_sellos` **26/26**, `prueba_entregar_tarjeta` **14/14** y
`prueba_canjes_seguridad`. Todas igual que antes.

De las fechas se comprobó además **por HTTP contra la API real**, que es como las llama la app y lo que
una prueba de SQL no cubre: `mis_fechas` con un token falso contesta `null`; `guardar_mi_fecha` con un
token falso rechaza sin reventar; `fechas_proximas` y la tabla directa le dan *permission denied* a
`anon`. Y se refrescó el caché de PostgREST, que es lo que hace falta al estrenar tabla y funciones.

**Lo que no se probó en navegador:** el interruptor del PIN y el turno de un toque en el escáner, y las
tres pantallas de fechas (Ajustes, Hoy y la tarjeta del cliente). Necesitan sesión de dueño con datos
reales. Compilan, pasan tipos y lint, y la base está probada por los dos caminos, pero las pantallas hay
que verlas en el celular.

En el navegador, con el puente simulado: el escáner en sus tres caminos (web, app, app sin lector) y
los avisos en cuatro (web, permiso sí, permiso no, sin plugin). Todos correctos.

**Primera corrida real de la app** (15 de diciembre, simulador de iPhone 16, iOS 18.3): abre, carga
el panel en vivo y se ve como debe. **Las orillas de la pantalla estaban bien** — se temía que sin
`viewportFit: "cover"` quedaran mal y no es así; no se toca el `viewport`.

**Errores pendientes: ninguno conocido.** Build, tipos y lint limpios en las dos ramas.

## El siguiente paso exacto

**Liberar disco y actualizar.** El Mac tenía 5.6 GB libres — eso fue la causa de todo lo que falló al
armar la app, no la herramienta. Hay ~32 GB tras bajar el SDK de iOS; para macOS 26 + Xcode 26 hacen
falta unos 60.

1. Liberar hasta ~60 GB (`Ajustes → General → Almacenamiento`).
2. macOS 26 (`Ajustes → General → Actualización de software`), **y después** Xcode 26 desde la App
   Store. En ese orden: la App Store da el Xcode más nuevo que el sistema aguanta.
3. Crear la llave `.p8` de APNs en la cuenta de desarrollador y ponerla en Vercel como
   `APPLE_APNS_KEY`, `APPLE_APNS_KEY_ID` y `APPLE_APP_BUNDLE_ID`.

**Cómo verificar que quedó bien:** `xcodebuild -version` dice 26.x; conectar el iPhone 17 y que
aparezca como destino válido (no «ineligible»); compilar y que la app abra en el teléfono. Para los
avisos, que `select count(*) from public.avisos_app where enviado_en is not null` deje de ser cero
después de una opinión baja de prueba.

## Anotado para después: sellar con NFC

Idea del dueño (16 de diciembre): un «sellador» de NFC en vez de la cámara, pensando en autolavados y
negocios con varios trabajadores. Lo investigado, para no volver a empezar de cero:

- **Los NTAG213 que ya tiene NO sirven para sellar.** Son etiquetas simples: entregan siempre el mismo
  texto. El link quedaría en el historial del cliente y se podría abrir desde su casa o pasar por
  WhatsApp. Para sellar hace falta **NTAG 424 DNA**, que trae AES y un contador de lecturas y manda un
  código distinto en cada toque (~€0.9–1.2 por etiqueta, unos 20–25 pesos). Para los links de registro
  los NTAG213 están perfectos: ese link **sí** debe poder compartirse.
- **La dinámica que él quiere sí existe**, y se había dicho mal antes: acercar un lector a la tarjeta
  abierta del Wallet es el framework **ProximityReader** de Apple
  (`developer.apple.com/documentation/proximityreader/accepting-loyalty-passes-from-wallet`), que lee
  pases de lealtad del Wallet del cliente emparejados por Pass Type ID — **ya lo tenemos**. El peaje:
  pide el permiso `com.apple.developer.proximity-reader.payment.acceptance` (hay reportes de que se
  exige aun leyendo solo lealtad), al parecer **solo se da a cuentas de organización** y la nuestra es
  individual, probablemente exige un proveedor de pagos, y sería código nativo en Swift. Falta
  confirmar en el portal de Apple si Tap to Pay está disponible en México.
- **Lo que sí se puede ya:** invertir quién se acerca. El cliente toca con **su** celular una etiqueta
  424 DNA del negocio (pulsera del trabajador > calca en la pared: el trabajador la estira cuando ya
  se pagó, y la etiqueta dice quién atendió). El servidor sella y el Wallet se actualiza solo, por el
  mismo camino de hoy (`/api/wallet/sync`).
- **Lo que queda sin resolver:** la etiqueta es física, así que quien la toca se sella, haya pagado o
  no. Sellar hoy exige PIN a propósito; un toque sin nadie de por medio quita ese portero. El tope de
  sellos por día ayuda, pero no lo resuelve.

Sin empezar. Va después de iOS, y conviene estrenarlo en **un solo negocio** — Car Wash el Deportivo
es el caso que lo pidió.

## Abierto, del lado del negocio

- **Gaby Altamirano** está apagado desde el 9 de diciembre. Confirmar si es a propósito.
- 7 de 15 negocios siguen en **$0**.
- Dos negocios se llaman **EL BUEN FRAPPE**.
- **BUENA FLOR tiene el slug `nails-studio`.** Es una florería real y activa, con 27 clientes, 110
  visitas, 5 canjes y $630 de saldo repartido, corriendo cashback al 5% con mínimo de $100 — o sea, el
  mismo programa que se le está proponiendo a Casa Floral Maya, y por eso es la mejor referencia que
  hay. Pero su página pública es `appcadencia.com/l/nails-studio`, que para enseñarla se ve mal, y el
  slug **no se puede cambiar sin reprogramar su NFC**. Su última visita fue el 6 de diciembre.
- **BUENA FLOR permite 10 sellos por día**, que quedó de configuración de prueba.
- Las fotos de fondo ya se optimizaron: `giros.jpg` 608→268 KB y `mas.jpg` 760→308 KB, con mozjpeg a
  calidad 78 y **sin cambiar dimensiones** (son hojas de sprites que en un iPhone de 3× se dibujan justo
  a 1536 px; encogerlas se habría visto). Las otras cuatro pasan por `next/image`.
- **El alta nunca se probó de punta a punta** con los giros nuevos: pide un código de alta y acuñarlo
  sería escribir en producción. El catálogo sí se verificó en el selector real, en modo demo.
- **Miguel** sigue como cliente de BUENA FLOR, con dos fechas, de una prueba. Ya se puede borrar
  desde el panel, con el botón nuevo.
- Los 27 clientes de BUENA FLOR son **semilla**, no reales: la cuenta es la demo `nails-studio`
  reciclada, y todavía trae basura de entonces (un aviso viejo de gelish, el acento rosa).
- Antes de nombrar a BUENA FLOR como referencia **hay que pedirle permiso**.
- **Cenpod** permite 8 sellos por día y el de muestra 10. Parece alto para un negocio real.
- La contraseña de la cuenta de la plataforma **se escribió en un chat una vez; hay que cambiarla.**
