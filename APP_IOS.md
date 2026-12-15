# La app de iOS

El panel del dueño, metido en una app de verdad. Esta carpeta prepara el
empaquetado; **no toca la web**.

## Lo primero: qué NO cambia

La regla de este trabajo es no romper nada de lo que ya opera. Por eso:

- No se modificó ningún archivo de `src/`, ni una ruta, ni `next.config.ts`.
- Capacitor entró como dependencia **de desarrollo**. Se comprobó que no
  aparece en el paquete que sirve la web (`grep -rl capacitor .next/static`
  no devuelve nada).
- La app **no trae las pantallas adentro**: abre el panel que ya vive en
  `appcadencia.com`. Si mañana se borran `capacitor.config.ts` y `app-shell/`,
  la web sigue exactamente igual.
- `npm run build` pasa igual que antes, con lint y tipos limpios.

## Por qué apunta al sitio en vivo

Dos razones, y las dos pesan:

1. **Se conserva el ritmo.** Hoy un cambio sube y aparece en dos minutos. Con
   las pantallas empaquetadas, cada cambio sería una versión nueva y días de
   espera de Apple.
2. **`/panel/clientes/[id]` es una ruta dinámica.** No se puede empaquetar tal
   cual; habría que replantearla antes de meter el panel entero en la app.

El riesgo de este camino tiene nombre: la **regla 4.2 de Apple**, que rechaza
las apps que son solo un sitio web dentro de una ventana. Por eso la app tiene
que llegar a revisión con lo nativo ya hecho (ver más abajo), no prometido.

## Qué hay aquí

| Archivo | Qué es |
| --- | --- |
| `capacitor.config.ts` | El identificador, el nombre y a dónde apunta la app |
| `app-shell/index.html` | La pantalla de sin conexión, que sí viaja dentro de la app |
| `app-shell/icono/icono-1024.png` | El ícono, 1024 × 1024, opaco y cuadrado como lo pide Apple |
| `app-shell/icono/generar-icono.js` | Lo vuelve a dibujar desde la geometría del logo de la marca |

El identificador es `com.appcadencia.panel`, de la misma familia que el pase
del wallet que ya existe en la cuenta (`pass.com.appcadencia.lealtad`).

El ícono no es un dibujo aparte: usa los mismos cinco puntos de
`src/components/brand/Logo.tsx`. Si algún día cambia el logo, se vuelve a
correr el script y no quedan dos símbolos que se contradigan.

## Lo que falta, en orden

### 1. Borrar la cuenta desde dentro de la app — **hecho**

Apple lo exige a toda app donde se crea cuenta (regla 5.1.1 v). Está en
**Ajustes**, hasta abajo y fuera de las pestañas, para que se encuentre sin
saber en cuál sección buscar.

La baja tiene dos tiempos: se pide y el negocio se apaga en el acto, pero no
se borra nada hasta **catorce días** después. En ese plazo el dueño entra,
ve cuánto le queda y lo cancela con un toque.

Queda pendiente una cosa de pulido, no de requisito: un aviso de la baja en
todas las pantallas del panel, no solo en Ajustes, para que quien ande en el
escáner entienda por qué no le sella.

### 2. Lo nativo que justifica la app

#### Cámara del escáner — **el puente está, el lector nativo no**

El puente quedó hecho y probado, pero **hoy no hay lector nativo instalado**,
así que la app escanea con la cámara del navegador, igual que la web. Y eso
está bien: es el tercero de los tres casos que se probaron, el de "app sin
lector", y funciona.

El lector que se había elegido era `@capacitor-mlkit/barcode-scanning`, que
por dentro trae el ML Kit de Google. Se quitó al primer choque con la
realidad, y por tres razones que se acumularon:

1. **Exige una versión mínima de iOS más alta** que la del proyecto. Eso deja
   fuera teléfonos viejos — y el celular del mostrador suele ser justo el
   teléfono viejo.
2. **Pesa.** Son decenas de megas en la app, por leer un código QR que la
   cámara del navegador ya lee.
3. **No habíamos visto que valiera la pena.** La ventaja es velocidad, y esa
   se mide con el escáner en la mano, no antes.

Si al usarla en un mostrador con fila el escaneo se siente lento, se vuelve a
poner uno — más ligero — y el puente lo toma solo, sin tocar nada más: eso
es para lo que está escrito como está.

El puente vive en `src/lib/nativo.ts` y **no importa nada de Capacitor**: mira
el objeto que la app inyecta en la página. Así el paquete que viaja al
navegador de cada dueño no crece ni un kilobyte; de la librería del lector no
hay ni rastro en el build, y lo único que queda son unas decenas de bytes de
este `if`.

Se probó en los tres caminos, con el puente simulado en el navegador:

| Dónde | Lector del sistema | Cámara del navegador |
| --- | --- | --- |
| Web de siempre | no se llama | se abre (como hoy) |
| Dentro de la app | se llama | no se abre |
| App sin lector | no se llama | se abre |

El tercer caso importa: si el módulo del lector no está o el dueño le dijo que
no a la cámara, el empleado no se queda sin sellar.

#### Avisos push — **hechos, falta la llave**

No se inventó nada: son los dos avisos que el panel ya le marca al dueño y
que hoy solo ve si entra a mirarlos, con los umbrales que cada negocio ya
tiene configurados.

| Aviso | Cuándo | Umbral |
| --- | --- | --- |
| Opinión mala sin atender | en cuanto entra | `config.reviews.threshold` |
| Empleado muy por encima de su promedio | cada hora | `reglas.alertaFactor` |

La base decide qué avisar y lo deja en una cola; el sitio es el único que
puede hablarle a Apple y se lleva lo pendiente. Si no hay llave, la cola se
llena y no se manda nada: no se marca como enviado ni se pierde.

Tres decisiones que no estaban en el panel y vale la pena ver:

- El aviso del empleado pide un **piso de cinco visitas**. En el panel no hace
  falta porque ahí solo se pinta un renglón de color, pero despertar a alguien
  porque un empleado lleva dos sellos y su promedio es medio es ruido, y al
  ruido se le apagan los avisos el primer día.
- **No sale dos veces.** Una opinión avisa una vez en la vida; un empleado,
  una vez al día.
- **A un negocio apagado no se le avisa**, porque no está operando.

El aviso del empleado se mira **cada hora, aparte de `registrar_visita`**:
sellar es el camino caliente del negocio y no se le cuelga trabajo de más.

##### La llave que falta

Un aviso a la app **no** se puede mandar con el certificado del pase del
wallet: ese identifica al pase, no a la app. Hace falta una **llave de APNs**
(un `.p8` que Apple da una sola vez, en la cuenta de desarrollador) y que viva
en Vercel, nunca en el repositorio:

| Variable | Qué es |
| --- | --- |
| `APPLE_APNS_KEY` | el contenido del `.p8` |
| `APPLE_APNS_KEY_ID` | el identificador de esa llave |
| `APPLE_TEAM_ID` | ya existe, por los pases |
| `APPLE_APP_BUNDLE_ID` | `com.appcadencia.panel` (es el valor por omisión) |

Mientras no estén, todo lo demás funciona y la cola se puede mirar para ver
qué se habría mandado.

### 3. Lo aburrido que nadie cuenta

Capturas de pantalla, la ficha de la tienda, el formulario de privacidad de
App Store Connect y revisar que `/privacidad` cubra lo que ese formulario
pregunta.

## Lo primero que hay que mirar cuando corra

Nada de lo de arriba ha corrido todavía en un iPhone. Está verificado contra
un puente simulado en un navegador de escritorio, que es otra cosa. Esta es la
lista de lo que solo se sabe con el teléfono en la mano, en orden de riesgo:

1. **Las orillas de la pantalla.** El panel ya usa `env(safe-area-inset-*)` en
   la cabecera, en el cuerpo y en la barra de abajo — pero el `viewport` de
   `src/app/layout.tsx` **no lleva `viewportFit: "cover"`**, y sin eso Safari
   reporta esos valores como cero. En la web no se nota, porque sin `cover` la
   página tampoco se mete debajo del notch. Dentro de la app, donde la vista
   sí va a sangre, la barra de abajo puede quedar debajo del indicador de
   inicio. Es una línea de cambio, pero toca también la web, así que se
   prueba en el teléfono antes de ponerla.
2. **El lector de códigos.** El puente espera `barcodes[0].rawValue`. Es lo
   que documenta el plugin, pero no lo hemos visto contestar.
3. **La sesión.** Entra con correo y contraseña y se guarda en
   `localStorage` bajo `cadencia.auth`, que en una app vive aparte y
   sobrevive a cerrarla. Falta ver que aguante reinicios.
4. **La cámara de respaldo.** Si el lector nativo no está, se abre la del
   navegador; en una vista de app eso pide permisos por su cuenta.
5. **El aviso de permiso.** Que salga al entrar al panel y no antes.

Una cosa que ya se revisó y no estorba: recuperar la contraseña manda un
correo que abre en Safari, no en la app. Es una friccioncita, no una falla, y
arreglarlo pediría universal links, que es otro trabajo.

## Los pasos que van en la Mac

Nada de esto se puede hacer desde el contenedor de desarrollo: Xcode solo
corre en macOS, y aquí no hay ni Xcode ni CocoaPods.

```bash
npm install
npx cap add ios
npx cap sync ios
npx cap open ios
```

Ya en Xcode: poner el equipo de firma, pegar el ícono en el catálogo de
recursos y subir a App Store Connect.

Dos cosas que conviene saber antes de llegar ahí:

- La cuenta está registrada **como individuo**, así que la ficha de la tienda
  va a mostrar el nombre de la persona como desarrollador. Está decidido así.
- Como se entra con correo y contraseña, y no con Google ni Facebook, **no
  hace falta** ofrecer «Iniciar sesión con Apple».
