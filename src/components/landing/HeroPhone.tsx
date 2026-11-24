"use client";

// Teléfono de la portada con la app REAL (datos de demostración), igual que en
// la demo de 3 teléfonos. Las pestañas cambian entre cliente, personal y dueño;
// los tres quedan cargados para que lo que haga uno se vea en los otros.

import { useEffect, useRef, useState } from "react";
import { appUrl } from "@/lib/demo";
import { BEZEL, IPhone, SCREEN_H, SCREEN_W } from "@/components/demo/IPhone";

type Vista = "cliente" | "personal" | "dueno";
const VISTAS: { id: Vista; label: string; path: string; bg: string; fg: string }[] = [
  { id: "cliente", label: "Cliente", path: "/l/cafe-nogal", bg: "#3B2A20", fg: "#FFF8EE" },
  { id: "personal", label: "Personal", path: "/panel/escaner", bg: "#16233A", fg: "#FFFFFF" },
  { id: "dueno", label: "Dueño", path: "/panel", bg: "#16233A", fg: "#FFFFFF" },
];

const PHONE_W = SCREEN_W + BEZEL * 2;
const PHONE_H = SCREEN_H + BEZEL * 2;

export function HeroPhone() {
  const [vista, setVista] = useState<Vista>("cliente");
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.7);

  // Tamaño real del iPhone, reducido solo lo necesario para caber en
  // pantalla. El tope es .88 y no 1: a tamaño completo el teléfono le ganaba
  // la portada al titular, que es lo que la gente viene a leer. Lo que se
  // encoge es el marco; el contenido se sigue viendo como en un celular.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const byWidth = el.clientWidth / PHONE_W;
      const byHeight = (window.innerHeight * (window.innerWidth >= 1024 ? 0.67 : 0.84)) / PHONE_H;
      setScale(Math.max(0.6, Math.min(0.88, byWidth, byHeight)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div className="flex flex-col items-center w-full">
      <div className="inline-flex rounded-full border border-white/15 bg-white/[.05] p-1" role="tablist" aria-label="Qué ve cada quien">
        {VISTAS.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={vista === v.id}
            onClick={() => setVista(v.id)}
            className={`h-10 px-4 sm:px-5 rounded-full text-[15px] font-semibold transition-[background-color,color,box-shadow] duration-150 ease-[cubic-bezier(.2,.8,.2,1)] ${
              vista === v.id
                ? "bg-crema text-noche shadow-[0_1px_2px_rgba(0,0,0,.25)]"
                : "text-white/70 hover:text-white hover:bg-white/5"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* El resplandor ámbar es un degradado, no un desenfoque: una caja de
          este tamaño con `blur` se repinta en cada cuadro y aquí no hay nada
          que repintar. */}
      <div ref={wrap} className="halo-ambar relative mt-6 w-full flex justify-center">
        {VISTAS.map((v) => (
          <div key={v.id} className={`sobre-luz ${vista === v.id ? "" : "hidden"}`}>
            <IPhone src={appUrl(v.path)} title={`App de cadencia: ${v.label}`} statusBg={v.bg} statusFg={v.fg} scale={scale} />
          </div>
        ))}
      </div>
      <p className="mt-4 text-[15px] text-white/75 text-center">Es la app real con datos de demostración. Tócala.</p>
    </div>
  );
}
