"use client";

import { forwardRef } from "react";

// Marco de iPhone (390 × 844 pt) con isla dinámica, barra de estado e
// indicador de inicio. El contenido real va en un iframe con el ancho exacto
// del teléfono, así la app se ve como en un celular de verdad.

export const SCREEN_W = 390;
export const SCREEN_H = 844;
export const BEZEL = 12;
export const STATUS_H = 47;

export const IPhone = forwardRef<HTMLIFrameElement, {
  src: string;
  title: string;
  statusBg: string;
  statusFg: string;
  scale: number;
}>(function IPhone({ src, title, statusBg, statusFg, scale }, ref) {
  const outerW = SCREEN_W + BEZEL * 2;
  const outerH = SCREEN_H + BEZEL * 2;
  return (
    <div style={{ width: outerW * scale, height: outerH * scale }} className="shrink-0">
      <div
        style={{ width: outerW, height: outerH, transform: `scale(${scale})`, transformOrigin: "top left", padding: BEZEL }}
        className="relative rounded-[62px] bg-[#0d0d0f] shadow-[0_50px_110px_-40px_rgba(0,0,0,.75),0_18px_40px_-24px_rgba(0,0,0,.5),inset_0_0_0_2px_#3a3a3f,inset_0_1px_0_0_rgba(255,255,255,.14)]"
      >
        {/* botones laterales */}
        <span className="absolute -left-[3px] top-[170px] h-8 w-[3px] rounded-l bg-[#2a2a2e]" aria-hidden />
        <span className="absolute -left-[3px] top-[225px] h-14 w-[3px] rounded-l bg-[#2a2a2e]" aria-hidden />
        <span className="absolute -left-[3px] top-[290px] h-14 w-[3px] rounded-l bg-[#2a2a2e]" aria-hidden />
        <span className="absolute -right-[3px] top-[250px] h-20 w-[3px] rounded-r bg-[#2a2a2e]" aria-hidden />

        <div className="relative size-full overflow-hidden rounded-[50px] bg-white">
          {/* barra de estado */}
          <div
            className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-8 text-[15px] font-semibold"
            style={{ height: STATUS_H, background: statusBg, color: statusFg }}
          >
            <span className="tabular w-14 text-center">9:41</span>
            <span className="flex items-center gap-1.5" aria-hidden>
              <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">
                <rect x="0" y="8" width="3" height="4" rx="1" />
                <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
                <rect x="10" y="3" width="3" height="9" rx="1" />
                <rect x="15" y="0" width="3" height="12" rx="1" />
              </svg>
              <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor">
                <path d="M8 2.5c2.3 0 4.4.9 6 2.4l1.2-1.3A10.2 10.2 0 0 0 8 .7 10.2 10.2 0 0 0 .8 3.6L2 4.9a8.4 8.4 0 0 1 6-2.4Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.2-1.3A6.6 6.6 0 0 0 8 4.3a6.6 6.6 0 0 0-4.6 1.8l1.2 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.6c.4 0 .8.2 1.1.4L8 11.3 6.9 10.1c.3-.2.7-.4 1.1-.4Z" />
              </svg>
              <svg width="27" height="13" viewBox="0 0 27 13" fill="none">
                <rect x=".5" y=".5" width="23" height="12" rx="3.5" stroke="currentColor" opacity=".4" />
                <rect x="2" y="2" width="18" height="9" rx="2" fill="currentColor" />
                <path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity=".4" />
              </svg>
            </span>
          </div>
          {/* isla dinámica */}
          <div className="absolute left-1/2 top-[11px] z-20 h-[34px] w-[124px] -translate-x-1/2 rounded-full bg-black" aria-hidden />

          <iframe
            ref={ref}
            src={src}
            title={title}
            allow="camera; clipboard-write"
            className="absolute left-0 border-0 bg-white"
            style={{ top: STATUS_H, width: SCREEN_W, height: SCREEN_H - STATUS_H }}
          />

          {/* indicador de inicio */}
          <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-black/80" aria-hidden />
        </div>
      </div>
    </div>
  );
});
