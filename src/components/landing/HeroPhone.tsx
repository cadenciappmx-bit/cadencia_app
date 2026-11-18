"use client";

// Teléfono ilustrativo de la portada: muestra lo que ve cada quien
// (cliente, personal y dueño). Rota solo hasta que la persona toca una pestaña.

import { useEffect, useState } from "react";
import { IconArrow, IconCheck, IconGift, IconWhats, IconWifi } from "@/components/ui/icons";

type Vista = "cliente" | "personal" | "dueno";
const VISTAS: { id: Vista; label: string }[] = [
  { id: "cliente", label: "Cliente" },
  { id: "personal", label: "Personal" },
  { id: "dueno", label: "Dueño" },
];

export function HeroPhone() {
  const [vista, setVista] = useState<Vista>("cliente");
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      setVista((v) => (v === "cliente" ? "personal" : v === "personal" ? "dueno" : "cliente"));
    }, 5200);
    return () => clearInterval(t);
  }, [auto]);

  return (
    <div className="flex flex-col items-center">
      <div className="inline-flex rounded-full border border-white/15 bg-white/[.04] p-1" role="tablist" aria-label="Qué ve cada quien">
        {VISTAS.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={vista === v.id}
            onClick={() => {
              setVista(v.id);
              setAuto(false);
            }}
            className={`h-10 px-4 sm:px-5 rounded-full text-[15px] transition-colors ${
              vista === v.id ? "bg-crema text-noche font-semibold" : "text-white/75 hover:text-white"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="relative mt-6 w-[300px] sm:w-[330px]">
        <div className="absolute -inset-10 rounded-full bg-ambar/10 blur-3xl" aria-hidden />
        <div className="relative rounded-[46px] bg-[#2a3a57] p-2.5 shadow-[0_40px_80px_-30px_rgba(0,0,0,.6)] ring-1 ring-white/10">
          <div className="rounded-[38px] bg-crema text-noche overflow-hidden h-[520px] sm:h-[560px] flex flex-col">
            <div className="flex items-center justify-between px-6 pt-4 pb-2 text-[13px] font-semibold">
              <span className="tabular">9:41</span>
              <span className="h-[22px] w-[84px] rounded-full bg-noche" aria-hidden />
              <span className="flex items-center gap-1" aria-hidden>
                <span className="h-2.5 w-5 rounded-[3px] border border-noche/70 p-[1.5px]">
                  <span className="block h-full w-3/4 rounded-[1px] bg-noche" />
                </span>
              </span>
            </div>
            <div key={vista} className="flex-1 px-5 pb-5 pt-3 anim-sube overflow-hidden">
              {vista === "cliente" && <Cliente />}
              {vista === "personal" && <Personal />}
              {vista === "dueno" && <Dueno />}
            </div>
          </div>
        </div>
      </div>
      <p className="mt-4 text-sm text-white/55">Vista ilustrativa · datos de demostración</p>
    </div>
  );
}

function Cliente() {
  return (
    <div className="flex flex-col h-full">
      <p className="text-[11px] font-semibold tracking-[.18em] text-pizarra uppercase">Qué gusto verte de nuevo</p>
      <h3 className="mt-1.5 text-[26px] font-bold tracking-tight">Café Nogal</h3>
      <p className="text-[14px] text-pizarra">Tu próxima pausa empieza aquí.</p>
      <div className="mt-5 rounded-3xl bg-noche text-white p-4">
        <p className="text-[14px] text-white/85">Tu tarjeta de lealtad</p>
        <div className="mt-3 flex items-center gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="size-8 rounded-full bg-ambar text-noche grid place-items-center">
              <IconCheck size={15} />
            </span>
          ))}
          <span className="size-8 rounded-full border border-white/40 grid place-items-center text-[13px]">5</span>
          <span className="size-8 rounded-full border-2 border-ambar text-ambar grid place-items-center">
            <IconGift size={15} />
          </span>
        </div>
        <p className="mt-3 text-[14px] text-white/85">Un buen motivo para volver.</p>
      </div>
      <div className="mt-3 space-y-2">
        <Row label="Explorar el menú" icon={<IconArrow size={17} className="-rotate-45" />} />
        <Row label="Conectarte al Wi-Fi" icon={<IconWifi size={17} />} />
      </div>
    </div>
  );
}

function Personal() {
  return (
    <div className="flex flex-col h-full">
      <p className="text-[11px] font-semibold tracking-[.18em] text-pizarra uppercase">Escáner · caja</p>
      <h3 className="mt-1.5 text-[26px] font-bold tracking-tight">Atiende Ana</h3>
      <div className="mt-4 rounded-3xl bg-white border border-linea p-4">
        <div className="flex items-center gap-3">
          <span className="size-10 rounded-full bg-crema border border-linea grid place-items-center font-semibold text-[14px]">MR</span>
          <div>
            <p className="font-semibold text-[15px]">Mariana Ruiz</p>
            <p className="text-[13px] text-pizarra">Frecuente · cada 6 días</p>
          </div>
        </div>
        <div className="mt-3 h-2.5 rounded-full bg-crema overflow-hidden">
          <div className="h-full w-[62%] rounded-full bg-ambar" />
        </div>
        <p className="mt-1.5 text-[13px] text-pizarra">5 de 8 sellos</p>
        <div className="mt-3 rounded-2xl border border-linea px-3 h-11 flex items-center text-[15px]">
          <span className="text-pizarra mr-1.5">$</span>145 <span className="ml-auto text-pizarra text-[13px]">MXN</span>
        </div>
        <div className="mt-3 h-11 rounded-full bg-noche text-white font-semibold grid place-items-center text-[15px]">Sumar sello</div>
      </div>
      <div className="mt-3 rounded-2xl bg-exito text-white px-4 py-3 text-[14px] font-semibold flex items-center gap-2">
        <IconCheck size={16} /> Sello sumado · ahora 6 de 8
      </div>
    </div>
  );
}

function Dueno() {
  const rows = [
    { n: "Luis Moreno", d: "Cumple hoy", c: "text-ambar" },
    { n: "Sofía Durazo", d: "A un sello de su premio", c: "text-pizarra" },
    { n: "Diego Félix", d: "Venía cada 8 días · hace 21", c: "text-alerta" },
  ];
  return (
    <div className="flex flex-col h-full">
      <p className="text-[11px] font-semibold tracking-[.18em] text-pizarra uppercase">Tu panel</p>
      <h3 className="mt-1.5 text-[26px] font-bold tracking-tight">Hoy</h3>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          ["144", "visitas"],
          ["33", "regresaron"],
          ["3", "por tu mensaje"],
        ].map(([v, l]) => (
          <div key={l} className="rounded-2xl bg-white border border-linea p-2.5">
            <p className="text-[20px] font-bold tabular leading-none">{v}</p>
            <p className="text-[11px] text-pizarra mt-1 leading-tight">{l}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[13px] font-semibold">A quién atender hoy</p>
      <ul className="mt-2 rounded-2xl bg-white border border-linea divide-y divide-linea">
        {rows.map((r) => (
          <li key={r.n} className="flex items-center gap-3 px-3 py-2.5">
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-semibold truncate">{r.n}</span>
              <span className={`block text-[12px] ${r.c}`}>{r.d}</span>
            </span>
            <span className="size-8 rounded-full bg-[#1f8f4e] text-white grid place-items-center shrink-0">
              <IconWhats size={15} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Row({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white border border-linea h-12 px-4 flex items-center justify-between text-[15px] font-semibold">
      {label}
      <span className="text-noche">{icon}</span>
    </div>
  );
}
