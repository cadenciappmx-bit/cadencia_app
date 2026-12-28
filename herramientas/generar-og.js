// La imagen que se ve al compartir appcadencia.com por WhatsApp.
//
//   node herramientas/generar-og.js
//
// Se dibuja aquí y se guarda como PNG en vez de generarla en cada petición:
// no cuesta nada al servir, la tipografía sale exacta y el peso queda bajo,
// que es lo que WhatsApp necesita para enseñar la vista previa grande.
//
// Los puntos son la MISMA geometría del logo (src/components/brand/Logo.tsx).
const { chromium } = require("playwright");
const path = require("path");

const NOCHE = "#16233A", CREMA = "#F7F5F0", AMBAR = "#E39B2E";
const ANCHO = 1200, ALTO = 630;

function puntos() {
  const n = 5, R = 34, r2 = (v) => Math.round(v * 100) / 100;
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), ang = ((48 + t * 264) * Math.PI) / 180;
    return { x: r2(50 + R * Math.cos(ang)), y: r2(50 - R * Math.sin(ang)), r: r2(4.2 + t * 8.8), sello: i === n - 1 };
  });
}

const marca = (lado) =>
  `<svg viewBox="0 0 100 100" width="${lado}" height="${lado}">${puntos()
    .map((d) => `<circle cx="${d.x}" cy="${d.y}" r="${d.r}" fill="${d.sello ? AMBAR : CREMA}"/>`)
    .join("")}</svg>`;

const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{width:${ANCHO}px;height:${ALTO}px;background:${NOCHE};color:${CREMA};
       font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column;
       justify-content:center;padding:84px 96px;position:relative;overflow:hidden}
  .halo{position:absolute;width:900px;height:900px;border-radius:50%;right:-320px;top:-280px;
        background:radial-gradient(circle,rgba(227,155,46,.16),transparent 62%)}
  .marca{display:flex;align-items:center;gap:20px;margin-bottom:54px}
  .marca span{font-size:52px;font-weight:700;letter-spacing:-2px}
  h1{font-size:82px;line-height:1.04;font-weight:700;letter-spacing:-3px;max-width:900px}
  h1 em{font-style:normal;color:${AMBAR}}
  p{margin-top:30px;font-size:33px;line-height:1.35;color:rgba(247,245,240,.72);max-width:830px}
  .pie{position:absolute;left:96px;bottom:64px;font-size:26px;color:rgba(247,245,240,.5)}
</style></head><body>
  <div class="halo"></div>
  <div class="marca">${marca(64)}<span>cadencia</span></div>
  <h1>Un toque y tus clientes <em>regresan.</em></h1>
  <p>Tarjeta de lealtad en Apple y Google Wallet. Sin que tus clientes descarguen nada.</p>
  <div class="pie">appcadencia.com</div>
</body></html>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: "networkidle" });
  await p.waitForTimeout(600);
  const salida = path.join(__dirname, "..", "src", "app", "opengraph-image.png");
  await p.screenshot({ path: salida });
  await b.close();
  console.log("listo:", salida);
})();
