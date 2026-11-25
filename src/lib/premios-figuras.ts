// El dibujo de la última casilla de la tarjeta: la que marca el premio.
//
// Van en texto, como los sellos, porque los usan dos mundos que no se parecen:
// la tarjeta de la página (que pinta SVG) y la tira del pase (que solo acepta
// imágenes). Una sola fuente para los dos; si aquí sale un trofeo, en el
// iPhone sale el mismo trofeo.
//
// Cada figura tiene dos versiones y la diferencia no es decorativa:
//   · contorno — todavía faltan sellos. Se ve lo que viene, sin prometerlo.
//   · relleno  — la meta está cumplida. El premio ya es suyo.

export const PREMIOS = [
  { id: "regalo", label: "Regalo" },
  { id: "estrella", label: "Estrella" },
  { id: "trofeo", label: "Trofeo" },
] as const;

export type PremioId = (typeof PREMIOS)[number]["id"];

const IDS = new Set<string>(PREMIOS.map((p) => p.id));

/** El dibujo que eligió el negocio para su premio. Regalo si no eligió. */
export function premioDe(b: { brand?: { iconoPremio?: string } }): PremioId {
  const elegido = b.brand?.iconoPremio;
  return elegido && IDS.has(elegido) ? (elegido as PremioId) : "regalo";
}

/** El interior del SVG de cada figura, en 24×24.
 *
 *  El contorno se dibuja con `stroke` y el relleno con `fill`: por eso las dos
 *  versiones son trazos distintos y no la misma con un atributo cambiado. Una
 *  figura rellena con el mismo camino del contorno queda como una mancha. */
export const FIGURAS_PREMIO: Record<PremioId, { contorno: string; relleno: string }> = {
  regalo: {
    contorno: `<rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12M12 8S10.5 3.5 8 4.5 9 8 12 8zM12 8s1.5-4.5 4-3.5S15 8 12 8z" />`,
    relleno: `<path d="M3.9 7h6.4C9 6.6 7.7 5.9 7.2 5.2a2.2 2.2 0 0 1 1.5-3.4c1.4-.2 2.6.9 3.3 2.5.7-1.6 1.9-2.7 3.3-2.5a2.2 2.2 0 0 1 1.5 3.4c-.5.7-1.8 1.4-3.1 1.8h6.4c.6 0 1 .4 1 1v3c0 .6-.4 1-1 1H13V8h-2v4H3.9c-.6 0-1-.4-1-1V8c0-.6.4-1 1-1Z" /><path d="M5 13.8h6V21H6.6c-.9 0-1.6-.7-1.6-1.6v-5.6Zm8 0h6v5.6c0 .9-.7 1.6-1.6 1.6H13v-7.2Z" />`,
  },
  estrella: {
    contorno: `<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />`,
    relleno: `<path d="m12 2.4 2.9 6 6.6 1-4.8 4.6 1.1 6.6L12 17.5l-5.8 3.1 1.1-6.6-4.8-4.6 6.6-1 2.9-6Z" />`,
  },
  trofeo: {
    contorno: `<path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4.6a2.4 2.4 0 0 0 2.4 4M17 6h2.4a2.4 2.4 0 0 1-2.4 4M12 14v3M8.5 20h7M9.5 20c0-1.7 1.1-3 2.5-3s2.5 1.3 2.5 3" />`,
    relleno: `<path d="M7 3.4h10c.6 0 1 .4 1 1v4.2a6 6 0 0 1-12 0V4.4c0-.6.4-1 1-1Z" /><path d="M6.6 5.1v1.8h-.9a1.1 1.1 0 0 0 .6 1.9l.6.2.5 1.8-1.5-.4A3.1 3.1 0 0 1 5.3 5.1h1.3Zm10.8 0h1.3a3.1 3.1 0 0 1-.6 5.3l-1.5.4.5-1.8.6-.2a1.1 1.1 0 0 0 .6-1.9h-.9V5.1Z" /><path d="M11 14.2h2v2.3h-2v-2.3Z" /><path d="M12 16.1c1.9 0 3.4 1.6 3.5 3.5H8.5c.1-1.9 1.6-3.5 3.5-3.5Z" /><path d="M8 20.4h8c.4 0 .7.3.7.7 0 .4-.3.7-.7.7H8a.7.7 0 0 1 0-1.4Z" />`,
  },
};

/** La figura como imagen suelta, para la tira del pase, donde no se puede
 *  pintar SVG a mano y el color tiene que ir escrito de una vez. */
export function premioDataUri(id: PremioId, color: string, lleno: boolean): string {
  const f = FIGURAS_PREMIO[id];
  const svg = lleno
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="${color}">${f.relleno}</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${f.contorno}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
