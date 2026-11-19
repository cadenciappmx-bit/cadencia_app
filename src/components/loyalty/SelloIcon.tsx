// El sello de la tarjeta. Los dibujos viven en `sellos-figuras.ts`, que es la
// misma fuente que usa el pase de las carteras: así la tarjeta de la página y
// la del celular nunca se despegan.

import { FIGURAS } from "@/lib/sellos-figuras";
import type { SelloId } from "@/lib/sellos";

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
