// La franja: la imagen que el negocio pone detrás de los sellos.
//
// Aquí vive solo lo que entienden por igual el navegador y el servidor: las
// medidas, los topes y cómo se encuadra. Cocer la imagen (que necesita un
// canvas) es cosa de `franja-horno.ts`, que solo corre en el navegador.

import type { Business, FranjaFondo } from "./types";

/** El tamaño al que se cuece la franja.
 *
 *  Es la proporción exacta de la tira del pase de Apple (375 × 144), que es la
 *  más estrecha de las tres. Si se cociera más cuadrada, la cartera la
 *  recortaría por su cuenta y el encuadre del dueño dejaría de ser el suyo. */
export const FRANJA_RENDER = { ancho: 1000, alto: 384 };

/** De cuánto es el desenfoque "1" del control.
 *
 *  El dueño mueve el control mirando una tarjeta de unos 375 px de ancho, pero
 *  la franja se cuece a 1000. Sin esta cuenta, lo que ve velado aquí sale casi
 *  nítido en el celular. */
export const ESCALA_RENDER = FRANJA_RENDER.ancho / 375;

export const TOPE_DESENFOQUE = 12;
export const TOPE_ZOOM = 2.5;

export const FRANJA_NUEVA = {
  opacidad: 0.4,
  desenfoque: 0,
  zoom: 1,
  x: 0,
  y: 0,
} as const;

/** La franja del negocio, si tiene una que de verdad se pueda pintar. */
export function franjaDe(b: Pick<Business, "brand">): FranjaFondo | null {
  const f = b.brand?.franja;
  return f && f.render ? f : null;
}

/** Dónde cae la imagen dentro del marco.
 *
 *  Primero cabe cubriendo (como `object-fit: cover`), después el zoom del
 *  dueño, y al final su arrastre. El arrastre va de -1 a 1 y significa "todo
 *  lo que se puede correr para ese lado": así el encuadre no se sale nunca,
 *  por grande o chica que sea la imagen que subió. */
export function encuadre(
  f: Pick<FranjaFondo, "zoom" | "x" | "y">,
  marco: { ancho: number; alto: number },
  imagen: { ancho: number; alto: number },
): { x: number; y: number; ancho: number; alto: number } {
  const zoom = Math.min(TOPE_ZOOM, Math.max(1, f.zoom || 1));
  const cubre = Math.max(marco.ancho / imagen.ancho, marco.alto / imagen.alto) * zoom;
  const ancho = imagen.ancho * cubre;
  const alto = imagen.alto * cubre;
  // Lo que sobra a cada lado es lo que se puede arrastrar.
  const sobraX = (ancho - marco.ancho) / 2;
  const sobraY = (alto - marco.alto) / 2;
  const corre = (v: number) => Math.min(1, Math.max(-1, v || 0));
  return {
    x: -sobraX + corre(f.x) * sobraX,
    y: -sobraY + corre(f.y) * sobraY,
    ancho,
    alto,
  };
}

/** El desenfoque en pixeles de la imagen cocida. */
export function desenfoqueCocido(f: Pick<FranjaFondo, "desenfoque">): number {
  const d = Math.min(TOPE_DESENFOQUE, Math.max(0, f.desenfoque || 0));
  return d * ESCALA_RENDER;
}

/** Una franja con todos sus números en su sitio. Lo que llega de la base
 *  puede venir de una versión anterior o a medias. */
export function franjaSana(f: FranjaFondo): FranjaFondo {
  return {
    fuente: f.fuente ?? "",
    render: f.render ?? "",
    opacidad: Math.min(1, Math.max(0, f.opacidad ?? FRANJA_NUEVA.opacidad)),
    desenfoque: Math.min(TOPE_DESENFOQUE, Math.max(0, f.desenfoque ?? 0)),
    zoom: Math.min(TOPE_ZOOM, Math.max(1, f.zoom ?? 1)),
    x: Math.min(1, Math.max(-1, f.x ?? 0)),
    y: Math.min(1, Math.max(-1, f.y ?? 0)),
  };
}
