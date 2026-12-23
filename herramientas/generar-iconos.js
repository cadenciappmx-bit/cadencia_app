// Los íconos de la pantalla de inicio, con la MISMA geometría del logo de la
// marca (src/components/brand/Logo.tsx). Si el logo cambia, se vuelve a correr
// esto y no quedan dos dibujos que se contradigan.
//
//   node herramientas/generar-iconos.js
//
// Escala y grosor salen de mirarlo a 120 px, que es como se ve de verdad en la
// pantalla de inicio: más chico se desarma, más grande se apelmaza.
//
// El "maskable" va más encogido a propósito: Android recorta el ícono con la
// forma que tenga el teléfono —círculo, gota, cuadrado— y solo respeta el 80%
// del centro. Con la escala normal se le comerían los puntos de las orillas.
const { chromium } = require("playwright");
const path = require("path");

const GROSOR = 1.18;
const NOCHE = "#16233A", CREMA = "#F7F5F0", AMBAR = "#E39B2E";

const SALIDA = path.join(__dirname, "..", "public");
const PIEZAS = [
  { archivo: "icono-192.png", lado: 192, esc: 0.88 },
  { archivo: "icono-512.png", lado: 512, esc: 0.88 },
  { archivo: "icono-maskable-512.png", lado: 512, esc: 0.60 },
  { archivo: "apple-touch-icon.png", lado: 180, esc: 0.88 },
];

function puntos() {
  const n = 5, R = 34, r2 = (v) => Math.round(v * 100) / 100;
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), ang = ((48 + t * 264) * Math.PI) / 180;
    return { x: r2(50 + R * Math.cos(ang)), y: r2(50 - R * Math.sin(ang)), r: r2(4.2 + t * 8.8), sello: i === n - 1 };
  });
}

function svg(lado, esc) {
  const off = (100 - 100 * esc) / 2;
  const c = puntos()
    .map((d) => `<circle cx="${off + d.x * esc}" cy="${off + d.y * esc}" r="${d.r * esc * GROSOR}" fill="${d.sello ? AMBAR : CREMA}" />`)
    .join("");
  // Cuadrado, opaco y sin esquinas redondeadas: el sistema pone el recorte.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${lado}" height="${lado}" style="display:block"><rect width="100" height="100" fill="${NOCHE}"/>${c}</svg>`;
}

(async () => {
  const b = await chromium.launch();
  for (const p of PIEZAS) {
    const pag = await b.newPage({ viewport: { width: p.lado, height: p.lado } });
    await pag.setContent(`<body style="margin:0">${svg(p.lado, p.esc)}</body>`);
    await pag.screenshot({ path: path.join(SALIDA, p.archivo) });
    await pag.close();
    console.log("listo", p.archivo, `${p.lado}px`);
  }
  await b.close();
})();
