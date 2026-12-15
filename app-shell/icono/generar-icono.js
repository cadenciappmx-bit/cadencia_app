// El ícono de la app, con la MISMA geometría del logo de la marca
// (src/components/brand/Logo.tsx): si algún día cambia el logo, se vuelve
// a correr esto y no hay dos dibujos que se contradigan.
//
// Escala y grosor salen de mirarlo a 120 px, que es como se ve de verdad en
// la pantalla de inicio: más chico se desarma, más grande se apelmaza.
const { chromium } = require('playwright');
const ESC = 0.88, GROSOR = 1.18;
const NOCHE = '#16233A', CREMA = '#F7F5F0', AMBAR = '#E39B2E';
function puntos() {
  const n = 5, R = 34, r2 = (v) => Math.round(v * 100) / 100;
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), ang = ((48 + t * 264) * Math.PI) / 180;
    return { x: r2(50 + R * Math.cos(ang)), y: r2(50 - R * Math.sin(ang)), r: r2(4.2 + t * 8.8), sello: i === n - 1 };
  });
}
(async () => {
  const lado = 1024, off = (100 - 100 * ESC) / 2;
  const c = puntos().map((d) =>
    `<circle cx="${off + d.x * ESC}" cy="${off + d.y * ESC}" r="${d.r * ESC * GROSOR}" fill="${d.sello ? AMBAR : CREMA}" />`).join('');
  // Cuadrado, opaco y sin esquinas redondeadas: Apple exige las tres cosas y
  // él pone el recorte.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${lado}" height="${lado}" style="display:block"><rect width="100" height="100" fill="${NOCHE}"/>${c}</svg>`;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: lado, height: lado } });
  await p.setContent(`<body style="margin:0">${svg}</body>`);
  await p.screenshot({ path: process.argv[2] });
  await b.close();
})();
