"use client";

// Una fila de pestañas que no cabe en la pantalla.
//
// El problema de una fila que se desplaza no es que se desplace: es que no
// se nota que hay más. Aquí la orilla se desvanece —y solo del lado donde
// de verdad queda algo—, así que la fila dice sola "sigo hacia allá".
//
// Y cuando se elige una pestaña con el teclado, o se llega con una ya puesta
// desde un enlace, se trae a la vista. Si no, la pestaña activa puede estar
// fuera de la pantalla y la fila se ve como si nada estuviera elegido.

import { useCallback, useEffect, useRef, useState } from "react";

export function FilaPestanas({
  children,
  className = "",
  etiqueta,
}: {
  children: React.ReactNode;
  className?: string;
  etiqueta: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [orillas, setOrillas] = useState({ izq: false, der: false });

  const medir = useCallback(() => {
    const el = caja.current;
    if (!el) return;
    const sobra = el.scrollWidth - el.clientWidth;
    setOrillas({ izq: el.scrollLeft > 4, der: sobra > 4 && el.scrollLeft < sobra - 4 });
  }, []);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    el.addEventListener("scroll", medir, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", medir);
    };
  }, [medir]);

  // La pestaña puesta, a la vista. Se mira el atributo y no una prop: así
  // sirve igual para aria-pressed que para aria-selected.
  //
  // El efecto corre en cada pintada —no hay forma de declarar "cuando cambie
  // ese atributo"— pero solo hace algo cuando la puesta cambió de verdad. Si
  // no, cada tecla escrita en la pantalla volvería a desplazar la fila.
  const ultima = useRef<Element | null>(null);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const puesta = el.querySelector<HTMLElement>('[aria-pressed="true"], [aria-selected="true"]');
    if (!puesta || puesta === ultima.current) return;
    ultima.current = puesta;
    const c = el.getBoundingClientRect();
    const p = puesta.getBoundingClientRect();
    if (p.left < c.left || p.right > c.right) {
      puesta.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    }
  });

  return (
    <div className="relative">
      <div
        ref={caja}
        role="group"
        aria-label={etiqueta}
        className={`flex gap-2 overflow-x-auto sin-barra scroll-px-4 ${className}`}
      >
        {children}
      </div>
      {/* Las orillas. Son decorado y no se pueden picar. */}
      <span className="orilla-pestanas orilla-izq" data-ver={orillas.izq ? "si" : "no"} aria-hidden />
      <span className="orilla-pestanas orilla-der" data-ver={orillas.der ? "si" : "no"} aria-hidden />
    </div>
  );
}
