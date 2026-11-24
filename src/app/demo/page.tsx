"use client";

// Demo en vivo: tres iPhones con la app real (cliente, personal y dueño),
// conectados entre sí. Lo que pasa en uno se ve al momento en los otros.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { appUrl } from "@/lib/demo";
import { GIROS } from "@/lib/giros";
import { IPhone, BEZEL, SCREEN_H, SCREEN_W } from "@/components/demo/IPhone";
import { Logo } from "@/components/brand/Logo";
import { IconBack } from "@/components/ui/icons";

type Role = "cliente" | "personal" | "dueno";

export default function DemoPage() {
  const { ready, db, businesses, setActiveBusiness, reset, enterDemo } = useStore();
  useEffect(() => {
    enterDemo();
  }, [enterDemo]);
  const b = db.business;
  const [tab, setTab] = useState<Role>("cliente");
  const [keys, setKeys] = useState<Record<Role, number>>({ cliente: 0, personal: 0, dueno: 0 });
  const [confirmReset, setConfirmReset] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1200, h: 900 });

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // Se descuenta el aire de los lados: si no, el teléfono se calcula con
    // un ancho que no tiene y se asoma por el borde en celular.
    const measure = () => setSize({ w: Math.max(0, el.clientWidth - 32), h: window.innerHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ready]);

  const phoneW = SCREEN_W + BEZEL * 2;
  const phoneH = SCREEN_H + BEZEL * 2;
  const wide = size.w >= 1040;
  const gap = 28;
  const scale = wide
    ? Math.min(1, (size.w - gap * 2) / (phoneW * 3), Math.max(0.55, (size.h - 210) / phoneH))
    : Math.min(1, size.w / phoneW);

  const phones: { role: Role; label: string; hint: string; path: string; statusBg: string; statusFg: string }[] = [
    {
      role: "cliente",
      label: "Cliente en el local",
      hint: "Toca el stand: menú, Wi-Fi y su tarjeta",
      path: `/l/${b.slug}`,
      statusBg: b.brand.primary,
      statusFg: b.brand.onPrimary,
    },
    { role: "personal", label: "Personal en caja", hint: "Escanea y suma la visita", path: "/panel/escaner", statusBg: "#16233A", statusFg: "#fff" },
    { role: "dueno", label: "Dueño", hint: "Ve a quién atender hoy", path: "/panel", statusBg: "#16233A", statusFg: "#fff" },
  ];

  const reload = (r: Role) => setKeys((k) => ({ ...k, [r]: k[r] + 1 }));

  if (!ready) return <div className="flex-1 bg-crema" aria-busy="true" />;

  return (
    // `overflow-x-clip`: mientras se mide el ancho real, el primer cuadro se
    // arma con tres teléfonos en fila; sin esto, esa fila deja una barra de
    // desplazamiento horizontal que ya no se va.
    <div className="siempre-claro flex-1 !bg-crema flex flex-col overflow-x-clip">
      <header className="bg-noche text-white">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          <Link href="/" className="text-white/80 inline-flex items-center justify-center h-11 min-w-11 px-2 gap-1.5 text-sm shrink-0" aria-label="Inicio">
            <IconBack size={18} />
            <span className="hidden sm:inline">Inicio</span>
          </Link>
          <Logo size={22} className="shrink-0" />
          <span className="text-sm font-semibold rounded-full bg-ambar text-noche px-2.5 py-0.5 shrink-0">Demo en vivo</span>
          <div className="ml-auto flex items-center gap-2 min-w-0">
            {businesses.length > 1 && (
              <select
                aria-label="Negocio de la demo"
                value={b.id}
                onChange={(e) => setActiveBusiness(e.target.value)}
                className="h-9 max-w-[42vw] rounded-full bg-noche-2 text-white border border-white/15 px-3 text-sm"
              >
                {businesses.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {GIROS[x.giro].label}
                  </option>
                ))}
              </select>
            )}
            {confirmReset ? (
              <span className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    reset();
                    setKeys((k) => ({ cliente: k.cliente + 1, personal: k.personal + 1, dueno: k.dueno + 1 }));
                    setConfirmReset(false);
                  }}
                  className="h-9 px-3 rounded-full bg-alerta text-white text-sm font-semibold"
                >
                  Sí, reiniciar
                </button>
                <button onClick={() => setConfirmReset(false)} className="h-9 px-2 text-sm text-white/75">
                  No
                </button>
              </span>
            ) : (
              <button onClick={() => setConfirmReset(true)} className="h-9 px-3 rounded-full border border-white/20 text-sm shrink-0">
                Reiniciar
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 pt-5 pb-2">
        <ol className="flex flex-wrap gap-x-6 gap-y-1.5 text-[15px] text-pizarra">
          <li>
            <b className="text-noche">1.</b> En el cliente, toca <b className="text-noche">Unirme</b> y crea la tarjeta.
          </li>
          <li>
            <b className="text-noche">2.</b> En el personal, busca ese nombre y suma la visita.
          </li>
          <li>
            <b className="text-noche">3.</b> Mira cómo se actualizan la tarjeta y el panel del dueño.
          </li>
        </ol>
      </div>

      {/* Pestañas en pantallas angostas */}
      {!wide && (
        <div className="px-4 pt-2 pb-3 flex gap-2 overflow-x-auto" role="tablist" aria-label="Teléfono">
          {phones.map((p) => (
            <button
              key={p.role}
              role="tab"
              aria-selected={tab === p.role}
              onClick={() => setTab(p.role)}
              className="pastilla h-10 px-4 text-sm"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div ref={wrap} className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 pb-10 flex-1">
        <div className={wide ? "flex justify-center items-start" : ""} style={wide ? { gap } : undefined}>
          {phones.map((p) => (
            // Los tres quedan montados siempre (así siguen sincronizados); en celular se ve uno a la vez.
            <div key={p.role} className={`flex flex-col items-center ${!wide && tab !== p.role ? "hidden" : ""}`}>
              <div className="mb-3 text-center">
                <div className="font-bold">{p.label}</div>
                <div className="text-sm text-pizarra">
                  {p.hint} ·{" "}
                  <button onClick={() => reload(p.role)} className="underline h-9 px-1">
                    volver al inicio
                  </button>
                </div>
              </div>
              <IPhone
                key={`${p.role}-${keys[p.role]}-${p.role === "cliente" ? b.slug : ""}`}
                src={appUrl(p.path)}
                title={`Teléfono: ${p.label}`}
                statusBg={p.statusBg}
                statusFg={p.statusFg}
                scale={scale}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
