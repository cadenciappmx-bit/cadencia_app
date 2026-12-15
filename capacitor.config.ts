import type { CapacitorConfig } from "@capacitor/cli";

// La app de iOS: el panel del dueño metido en una app de verdad.
//
// Qué NO hace esto, a propósito: no toca la web. Ni un archivo de `src/`, ni
// una ruta, ni el build de Vercel. La app abre el panel que ya existe en
// appcadencia.com; si mañana se borra esta carpeta, la web sigue igual.
//
// Por qué apunta al sitio en vivo y no trae las pantallas adentro: así se
// conserva el ritmo de hoy —un cambio sube y aparece en la app sin pasar por
// Apple—, y además `/panel/clientes/[id]` es una ruta dinámica que no se
// puede empaquetar tal cual. Lo que sí tiene que ser nativo, y es lo que
// justifica la app ante la revisión de Apple (la regla 4.2, "funcionalidad
// mínima"), va aparte: la cámara del escáner, los avisos push y esta pantalla
// de sin conexión.
//
// El identificador sigue la familia del pase del wallet, que ya existe en la
// cuenta de desarrollador: `pass.com.appcadencia.lealtad` → `com.appcadencia.panel`.
const config: CapacitorConfig = {
  appId: "com.appcadencia.panel",
  appName: "cadencia",
  // La carpeta que viaja dentro de la app. Hoy solo lleva la pantalla de sin
  // conexión; el resto se sirve en vivo.
  webDir: "app-shell",
  server: {
    url: "https://www.appcadencia.com/panel",
    // Sin esto, un celular sin señal enseña la pantalla blanca de error del
    // navegador, con la dirección a la vista. Con esto, enseña la nuestra.
    // Es `index.html` y no `offline.html` porque Capacitor espera un índice
    // dentro de `webDir`: en vez de duplicar la página, esa es el índice.
    errorPath: "index.html",
    // Todo lo de appcadencia se queda DENTRO de la app. Sin esto, cualquier
    // salto fuera de /panel —cerrar sesión, abrir la página del local— se le
    // abre al dueño en el navegador, y de golpe está fuera de su app. Lo de
    // otros dominios —mapas, WhatsApp— sigue saliendo afuera, que ahí sí es
    // lo que se quiere.
    allowNavigation: ["www.appcadencia.com", "appcadencia.com"],
    androidScheme: "https",
    iosScheme: "https",
  },
  ios: {
    // El mismo azul del panel: así la franja de arriba y el rebote del scroll
    // no destellan en blanco al abrir.
    backgroundColor: "#16233A",
    // La cámara del escáner necesita que la vista no se recorte sola.
    contentInset: "always",
  },
  android: {
    backgroundColor: "#16233A",
  },
};

export default config;
