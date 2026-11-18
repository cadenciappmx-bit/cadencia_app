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
  const [scale, setScale] = useState(0.78);

  // Tamaño real del iPhone, reducido solo lo necesario para caber en pantalla.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const byWidth = el.clientWidth / PHONE_W;
      const byHeight = (window.innerHeight * (window.innerWidth >= 1024 ? 0.76 : 0.9)) / PHONE_H;
      setScale(Math.max(0.6, Math.min(1, byWidth, byHeight)));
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
      <div className="inline-flex rounded-full border border-white/15 bg-white/[.04] p-1" role="tablist" aria-label="Qué ve cada quien">
        {VISTAS.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={vista === v.id}
            onClick={() => setVista(v.id)}
            className={`h-10 px-4 sm:px-5 rounded-full text-[15px] transition-colors ${
              vista === v.id ? "bg-crema text-noche font-semibold" : "text-white/75 hover:text-white"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div ref={wrap} className="relative mt-6 w-full flex justify-center">
        <div className="absolute inset-x-10 top-10 bottom-10 rounded-full bg-ambar/10 blur-3xl" aria-hidden />
        {VISTAS.map((v) => (
          <div key={v.id} className={`relative ${vista === v.id ? "" : "hidden"}`}>
            <IPhone src={appUrl(v.path)} title={`App de cadencia: ${v.label}`} statusBg={v.bg} statusFg={v.fg} scale={scale} />
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-white/60 text-center">Es la app real con datos de demostración. Tócala.</p>
    </div>
  );
}
