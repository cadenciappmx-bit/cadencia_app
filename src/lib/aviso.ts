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

/** El aviso que lleva la tarjeta de esta persona: el suyo si tiene uno
 *  vigente, y si no, la promo que el negocio tiene puesta para todos. Lo
 *  personal gana, que para eso se mandó. */
export function avisoDeLaTarjeta(b: Pick<Business, "aviso">, c?: { aviso?: Business["aviso"] }): string {
  return (c ? avisoVigente(c) : "") || avisoVigente(b);
}

/** Lo que se lee al pasar cerca del local. El dueño manda; si no escribió
 *  nada, se usa la promo puesta, y si tampoco hay, el nombre del negocio. */
export function textoAlPasarCerca(b: Pick<Business, "textoCerca" | "aviso">, nombre: string): string {
  const suyo = (b.textoCerca ?? "").trim();
  return recorta(suyo || avisoVigente(b) || `Tu tarjeta de ${nombre}`, 120);
}

/** El recado fijo del negocio, listo para la tarjeta. "" si no puso ninguno. */
export function recadoFijo(b: Pick<Business, "avisoFijo">): string {
  return recorta((b.avisoFijo ?? "").trim(), 60);
}
