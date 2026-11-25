// La imagen detrás de los sellos, pintada.
//
// Pinta siempre la versión ya cocida (`render`), nunca la que subió el dueño:
// esa imagen es la misma que viaja al pase del iPhone y al de Android, así que
// las tres vistas no pueden desafinar aunque quieran.
//
// Encima va un velo del color de la marca, de arriba hacia abajo. No es un
// adorno: abajo de la franja va el renglón que dice si el premio está listo, y
// sobre una foto cualquiera ese texto se pierde.

import type { FranjaFondo } from "@/lib/types";

export function Franja({ franja, marca }: { franja: FranjaFondo; marca: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={franja.render}
        alt=""
        aria-hidden
        className="absolute inset-0 size-full object-cover pointer-events-none"
        style={{ opacity: Math.min(1, Math.max(0, franja.opacidad)) }}
      />
      <span
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ background: `linear-gradient(to bottom, ${velo(marca, 0.08)}, ${velo(marca, 0.42)})` }}
      />
    </>
  );
}

function velo(hex: string, a: number): string {
  const h = /^#([0-9a-f]{6})$/i.exec(hex ?? "")?.[1] ?? "16233A";
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
