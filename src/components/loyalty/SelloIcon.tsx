// El sello de la tarjeta. Los dibujos viven en `sellos-figuras.ts`, que es la
// misma fuente que usa el pase de las carteras: así la tarjeta de la página y
// la del celular nunca se despegan.

import { FIGURAS } from "@/lib/sellos-figuras";
import type { SelloId } from "@/lib/sellos";
import { FIGURAS_PREMIO, type PremioId } from "@/lib/premios-figuras";

export function SelloIcon({ id, size = 24, className }: { id: SelloId; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      // Son figuras nuestras, fijas y sin nada de nadie más.
      dangerouslySetInnerHTML={{ __html: FIGURAS[id] }}
    />
  );
}

/** El dibujo del premio, el de la última casilla. En contorno mientras falten
 *  sellos; relleno cuando la meta ya está cumplida. */
export function PremioIcon({
  id,
  size = 24,
  lleno,
  className,
}: {
  id: PremioId;
  size?: number;
  lleno?: boolean;
  className?: string;
}) {
  const f = FIGURAS_PREMIO[id];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={lleno ? "currentColor" : "none"}
      stroke={lleno ? "none" : "currentColor"}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: lleno ? f.relleno : f.contorno }}
    />
  );
}
