"use client";

// Qué tan clara es la tinta de una imagen, medida en el navegador. Es la misma
// cuenta que hace el servidor al armar el pase; aquí se usa para que la
// tarjeta de la página se vea igual.

import { useEffect, useState } from "react";

export function useClaridad(src?: string): number | null {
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
    img.onerror = () => {
      if (vivo) setMedidas((m) => ({ ...m, [src]: null }));
    };
    img.src = src;
    return () => {
      vivo = false;
    };
  }, [src, medidas]);
  return src ? medidas[src] ?? null : null;
}
