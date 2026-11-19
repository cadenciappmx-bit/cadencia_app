// El aviso (la promo) que el negocio tiene puesto en la tarjeta de sus
// clientes. Vive aquí, suelto, porque lo usan por igual el pase de la cartera
// (servidor) y las pantallas del panel (navegador).

import type { Business } from "./types";

const recorta = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** El aviso del negocio, si todavía está vigente. "" si no hay o ya venció. */
export function avisoVigente(b: Pick<Business, "aviso">): string {
  const a = b.aviso;
  if (!a?.texto || !a.hasta) return "";
  return new Date(a.hasta).getTime() > Date.now() ? recorta(a.texto, 120) : "";
}
