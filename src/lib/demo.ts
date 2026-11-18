// Dirección de una pantalla para cargarla dentro de un teléfono de la demo.
// En el servidor de Next.js es la ruta normal; en la versión publicada como
// una sola página, es la copia "app.html" con la ruta en el hash.
export function appUrl(path: string) {
  if (process.env.NEXT_PUBLIC_CADENCIA_STANDALONE === "1") return `app.html#${path}`;
  return `${path}${path.includes("?") ? "&" : "?"}demo=1`;
}
