"use client";

// La entrada al abrir el enlace del local: la marca un instante y enseguida
// la pantalla.
//
// Vive en el layout, no en la página, y fuera de la rama que decide si los
// datos ya llegaron. Si estuviera adentro, al terminar de cargar React la
// montaría de nuevo y la animación empezaría otra vez; y antes de eso se
// alcanzaría a ver el esqueleto gris, que es justo lo que viene a tapar.
//
// Se va con la animación —sin estado ni temporizadores— para que no exista el
// caso de que se quede encima si algo sale mal.

import { LogoMark } from "@/components/brand/Logo";

export function Portada() {
  return (
    <div aria-hidden className="anim-portada pointer-events-none fixed inset-0 z-50 grid place-items-center bg-noche">
      <span className="anim-portada-marca flex flex-col items-center gap-3 text-white">
        <LogoMark size={64} />
        <span className="text-xl font-bold tracking-tight">cadencia</span>
      </span>
    </div>
  );
}
