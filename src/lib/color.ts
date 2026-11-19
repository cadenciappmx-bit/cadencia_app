// Cuentas de color que necesitan por igual el navegador y el servidor.
// Viven aparte porque lo que arma el pase usa Node, y la tarjeta de la página
// corre en el celular del cliente: las reglas tienen que ser las mismas.

export const hexValido = (c: string | undefined, porOmision: string) =>
  /^#[0-9a-fA-F]{6}$/.test(c ?? "") ? (c as string) : porOmision;

/** El mismo color, con transparencia. */
export function conAlfa(color: string, a: number): string {
  const n = parseInt(hexValido(color, "#000000").slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Dos colores mezclados: para aclarar u oscurecer el de la marca. */
export function mezclaColor(a: string, b: string, t: number): string {
  const x = parseInt(hexValido(a, "#000000").slice(1), 16);
  const y = parseInt(hexValido(b, "#000000").slice(1), 16);
  const c = (d: number) => {
    const v = Math.round(((x >> d) & 255) * (1 - t) + ((y >> d) & 255) * t);
    return v.toString(16).padStart(2, "0");
  };
  return `#${c(16)}${c(8)}${c(0)}`;
}

/** Qué tan claro es un color, de 0 (negro) a 1 (blanco). */
export function claridadColor(hex: string): number {
  const n = parseInt(hexValido(hex, "#000000").slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

/** Una imagen que puede traer transparencia (un JPEG nunca la trae). */
export const conAlfaImagen = (dataUrl?: string) => Boolean(dataUrl) && !/^data:image\/jpe?g/i.test(dataUrl!);

/** La marca que mejor se ve suelta sobre un color: la que tenga transparencia. */
export function marcaPreferida(logo?: string, sello?: string): string {
  if (conAlfaImagen(logo)) return logo!;
  if (conAlfaImagen(sello)) return sello!;
  return logo || sello || "";
}

/** ¿Hace falta ponerle una placa detrás para que el logo no se pierda en el
 *  fondo? Devuelve el color de la placa, o "" si no hace falta. */
export function placaDeLogo(claridadLogo: number | null, fondo: string): string {
  if (claridadLogo == null) return "";
  if (Math.abs(claridadLogo - claridadColor(fondo)) >= 0.3) return "";
  return claridadLogo > 0.55 ? mezclaColor(fondo, "#000000", 0.55) : "#FFFFFF";
}
