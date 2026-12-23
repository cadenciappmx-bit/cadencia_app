import type { MetadataRoute } from "next";

// El manifiesto convierte el sitio en "app" de la pantalla de inicio: ícono
// propio y pantalla completa, sin barra de navegador.
//
// Lo pide el mostrador. Sin esto, el dueño abre el link desde WhatsApp o desde
// una nota y cada vez es una pestaña nueva: contexto nuevo, turno perdido, a
// elegir operador otra vez con el cliente esperando.
//
// `start_url` apunta al panel y no a la portada: quien instala esto es quien
// atiende, no quien viene a leer qué es cadencia.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/panel",
    name: "cadencia",
    short_name: "cadencia",
    description: "El panel de tu negocio: sella visitas, mira a tus clientes y lleva tu programa de lealtad.",
    lang: "es-MX",
    dir: "ltr",
    start_url: "/panel",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#16233A",
    theme_color: "#16233A",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Android recorta con la forma del teléfono y solo respeta el centro:
      // esta versión va más encogida para que no le coma los puntos.
      { src: "/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
