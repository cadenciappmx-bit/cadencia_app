"use client";

// La tarjeta como se verá en la cartera del celular.
//
// Es una maqueta, no el pase: el pase lo arma el servidor y va firmado. Pero
// sigue las mismas reglas (mismos colores, mismo sello, mismo acomodo), para
// que lo que el dueño ve aquí al configurar sea lo que su cliente va a ver.

import { useEffect, useState } from "react";
import type { Business } from "@/lib/types";
import { canRedeem, goalFor, mxnC, unidadPlural } from "@/lib/loyalty";
import { selloDe } from "@/lib/sellos";
import { SelloIcon } from "@/components/loyalty/SelloIcon";

/** Qué tan clara es la tinta del logo. Se mide en el navegador, igual que lo
 *  hace el servidor al armar el pase: un logo blanco sobre un círculo blanco
 *  desaparece, y hay que saberlo antes de pintarlo. */
function useClaridad(src?: string): number | null {
  const [medidas, setMedidas] = useState<Record<string, number | null>>({});
  useEffect(() => {
    if (!src || src in medidas) return;
    let vivo = true;
    const img = new Image();
    img.onload = () => {
      let valor: number | null = null;
      try {
        const lado = 32;
        const c = document.createElement("canvas");
        c.width = c.height = lado;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(img, 0, 0, lado, lado);
        const d = ctx.getImageData(0, 0, lado, lado).data;
        let suma = 0;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 140) continue;
          suma += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
          n++;
        }
        valor = n > 20 ? suma / n : null;
      } catch {}
      if (vivo) setMedidas((m) => ({ ...m, [src]: valor }));
    };
    img.onerror = () => vivo && setMedidas((m) => ({ ...m, [src]: null }));
    img.src = src;
    return () => {
      vivo = false;
    };
  }, [src, medidas]);
  return src ? medidas[src] ?? null : null;
}

const claridadColor = (hex: string) => {
  const n = parseInt((hex || "#000000").slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
const mezcla = (a: string, b: string, t: number) => {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const c = (d: number) => Math.round(((x >> d) & 255) * (1 - t) + ((y >> d) & 255) * t).toString(16).padStart(2, "0");
  return `#${c(16)}${c(8)}${c(0)}`;
};
const conAlfa = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

export function PasePreview({ b, saldo }: { b: Business; saldo?: number }) {
  const L = b.loyalty;
  const marca = b.brand.primary;
  const tinta = b.brand.onPrimary;
  const acento = b.brand.accent;
  const meta = goalFor(L);
  const esCash = L.mecanica === "cashback";
  const esPuntos = L.mecanica === "puntos";
  const valor = saldo ?? Math.max(1, Math.round(meta / 3));
  const listo = canRedeem(b, { stamps: valor, saldoCentavos: valor });
  const faltan = Math.max(0, meta - valor);

  const propia = b.brand.selloDataUrl || b.brand.logoDataUrl || "";
  const claridad = useClaridad(propia || undefined);
  const tintaClara = (claridad ?? 0.3) > 0.6;
  const conSellos = !esCash && !esPuntos && meta > 0 && meta <= 10;
  const filas = meta <= 8 ? 1 : 2;

  const logo = b.brand.logoDataUrl || b.brand.selloDataUrl || "";
  const claridadLogo = useClaridad(logo || undefined);
  const placa =
    logo && claridadLogo != null && Math.abs(claridadLogo - claridadColor(marca)) < 0.3
      ? claridadLogo > 0.55
        ? mezcla(marca, "#000000", 0.55)
        : "#FFFFFF"
      : "";

  const unidad = esCash ? "Saldo" : esPuntos ? "Puntos" : unidadPlural(L.unidad);
  const contador = esCash ? mxnC(valor) : `${Math.min(valor, meta)}/${meta}`;
  const pie = listo
    ? "Recompensa disponible"
    : `Te falta${faltan === 1 ? "" : "n"} ${faltan} ${faltan === 1 ? L.unidad : unidadPlural(L.unidad)} para tu recompensa`;

  return (
    <div className="rounded-[18px] overflow-hidden shadow-[0_14px_30px_-14px_rgba(22,35,58,.5)] max-w-[375px]" style={{ background: marca, color: tinta }}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {logo && (
            <span
              className="shrink-0 grid place-items-center overflow-hidden"
              style={{ width: 40, height: 40, background: placa || "transparent", borderRadius: placa ? 8 : 0, padding: placa ? 3 : 0 }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt="" className="size-full object-contain" />
            </span>
          )}
          <span className="font-bold leading-tight text-[15px]">{b.name}</span>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[10px] uppercase tracking-wider opacity-80">{unidad}</div>
          <div className="text-[17px] font-semibold tabular">{contador}</div>
        </div>
      </div>

      <div className="px-3 pb-3 pt-1 flex flex-col items-center gap-2">
        {conSellos ? (
          <div className="flex flex-col gap-2 items-center">
            {Array.from({ length: filas }, (_, f) => (
              <div key={f} className="flex gap-2 justify-center">
                {Array.from({ length: meta }, (_, i) => i)
                  .slice(f * Math.ceil(meta / filas), (f + 1) * Math.ceil(meta / filas))
                  .map((i) => {
                    const puesto = i < Math.min(valor, meta);
                    const lado = meta > 6 ? 34 : 42;
                    return (
                      <span key={i} className="relative inline-flex" style={{ width: lado, height: lado }}>
                        <span
                          className="grid place-items-center overflow-hidden rounded-full"
                          style={{
                            width: lado,
                            height: lado,
                            background: puesto
                              ? propia && tintaClara
                                ? mezcla(marca, "#000000", 0.22)
                                : tinta
                              : propia && tintaClara
                                ? "transparent"
                                : conAlfa(tinta, 0.2),
                            border: puesto
                              ? propia && tintaClara
                                ? `2px solid ${acento}`
                                : "none"
                              : `2px solid ${conAlfa(tinta, 0.34)}`,
                            opacity: puesto ? 1 : 0.5,
                            color: marca,
                          }}
                        >
                          {propia ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={propia} alt="" className="object-contain" style={{ width: lado * 0.68, height: lado * 0.68 }} />
                          ) : (
                            <SelloIcon id={selloDe(b)} size={Math.round(lado * 0.56)} />
                          )}
                        </span>
                        {puesto && (
                          <span
                            className="absolute right-0 bottom-0 grid place-items-center rounded-full"
                            style={{ width: lado * 0.3, height: lado * 0.3, background: acento }}
                          >
                            <svg viewBox="0 0 24 24" width={lado * 0.19} height={lado * 0.19} fill="none" stroke={claridadColor(acento) > 0.55 ? marca : "#fff"} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M5 12.5 10 17.5 19 7" />
                            </svg>
                          </span>
                        )}
                      </span>
                    );
                  })}
              </div>
            ))}
          </div>
        ) : (
          <div className="w-full px-1">
            <div className="flex items-end justify-between">
              <span className="text-[22px] font-bold tabular">{contador}</span>
              <span className="text-xs opacity-70">de {esCash ? mxnC(meta) : meta}</span>
            </div>
            <div className="h-2.5 rounded-full mt-1.5 overflow-hidden" style={{ background: conAlfa(tinta, 0.18) }}>
              <div className="h-full rounded-full" style={{ width: `${meta ? Math.min(100, (valor / meta) * 100) : 100}%`, background: acento }} />
            </div>
          </div>
        )}
        <div className="text-[13px] font-bold" style={{ color: listo ? acento : conAlfa(tinta, 0.88) }}>
          {pie}
        </div>
      </div>

      <div className="flex justify-between gap-4 px-4 py-3">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider opacity-80">Recompensa</div>
          <div className="font-semibold truncate">{L.reward || "Tu premio"}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[10px] uppercase tracking-wider opacity-80">Titular</div>
          <div className="font-semibold">Uziel</div>
        </div>
      </div>

      <div className="pb-4 flex justify-center">
        <div className="bg-white rounded-md p-2 pb-1 text-center">
          <div className="size-[120px] grid place-items-center" style={{ background: "repeating-conic-gradient(#16233A 0% 25%, #fff 0% 50%) 50% / 10px 10px" }} aria-hidden />
          <div className="text-[11px] tracking-[.14em] text-noche pt-1">450870</div>
        </div>
      </div>
    </div>
  );
}
