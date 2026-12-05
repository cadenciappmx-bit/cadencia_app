// Leer una lista de celulares pegada a mano.
//
// Lo que llega aquí es lo que alguien copió de donde pudo: una columna de
// Excel, un mensaje de WhatsApp, una lista escrita a mano. Lo que sale son
// números en E.164 listos para comparar contra los que tenemos guardados.
//
// La regla que manda: nunca adivinar. Si un renglón no es un número de
// celular que se pueda leer, sale marcado como inválido y se le enseña al
// dueño tal como él lo escribió. Más vale que corrija ocho renglones a que el
// sistema le invente a quién sellar.

import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { LADAS, banderaDe } from "./telefono";

/** Cuántos celulares aguanta un lote. El mismo número está en la base. */
export const TOPE_LOTE = 1000;
/** De cuántos en cuántos se mandan. La base cobra un bcrypt por cada uno. */
export const TANDA = 100;

export interface Renglon {
  /** Tal como venía en la lista. Es lo que el dueño reconoce. */
  crudo: string;
  /** Dígitos con lada, sin "+". `null` si no se pudo leer. */
  e164: string | null;
}

/** Los países del selector, con la bandera y el nombre que ya usa la app. */
export const PAISES: { iso: CountryCode; lada: string; nombre: string; bandera: string }[] = [
  { iso: "MX", lada: "52" },
  { iso: "US", lada: "1" },
  { iso: "ES", lada: "34" },
  { iso: "CO", lada: "57" },
  { iso: "AR", lada: "54" },
  { iso: "CL", lada: "56" },
  { iso: "PE", lada: "51" },
  { iso: "BR", lada: "55" },
  { iso: "EC", lada: "593" },
  { iso: "GT", lada: "502" },
  { iso: "SV", lada: "503" },
  { iso: "HN", lada: "504" },
  { iso: "NI", lada: "505" },
  { iso: "CR", lada: "506" },
  { iso: "PA", lada: "507" },
  { iso: "UY", lada: "598" },
].map((p) => ({
  ...p,
  iso: p.iso as CountryCode,
  nombre: LADAS.find((l) => l.code === p.lada)?.label ?? p.iso,
  bandera: banderaDe(p.lada),
}));

/** El país que le toca a un negocio por su lada. México si no se sabe. */
export function paisDeLada(lada: string | undefined): CountryCode {
  const d = (lada ?? "").replace(/\D/g, "");
  return PAISES.find((p) => p.lada === d)?.iso ?? "MX";
}

// Un celular mexicano con el "1" de antes: +52 1 662 123 4567. México quitó
// ese "1" en agosto de 2019 y libphonenumber ya lo da por inválido, pero las
// agendas y los respaldos de WhatsApp siguen llenos de números así. Quitarlo
// no es adivinar: es el mismo número escrito como se escribía antes.
const MX_CON_UNO = /^(?:\+?52)1(\d{10})$/;

function limpiar(crudo: string): string {
  const d = crudo.replace(/[^\d+]/g, "");
  const m = MX_CON_UNO.exec(d);
  return m ? `+52${m[1]}` : d;
}

/** Un renglón suelto, leído con el país que se eligió por omisión. */
export function normalizar(crudo: string, pais: CountryCode): Renglon {
  const limpio = limpiar(crudo.trim());
  if (!limpio) return { crudo: crudo.trim(), e164: null };
  // Con "+" el número trae su propia lada y el país por omisión no pinta.
  const n = parsePhoneNumberFromString(limpio, limpio.startsWith("+") ? undefined : pais);
  return { crudo: crudo.trim(), e164: n?.isValid() ? n.number.replace("+", "") : null };
}

/** Partir lo pegado en renglones.
 *
 *  Separa por saltos de línea, comas, puntos y comas y tabuladores. Los
 *  espacios son el caso delicado: "+52 662 123 4567" trae tres, y partir por
 *  espacio lo haría pedazos. Así que un pedazo se parte por espacios **solo
 *  si no se pudo leer entero**. Quien pegó una fila de números separados por
 *  espacios queda cubierto, y a quien pegó un número con espacios no se le
 *  rompe nada.
 */
export function leerLista(texto: string, pais: CountryCode): Renglon[] {
  const pedazos = texto
    .split(/[\n\r,;\t]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: Renglon[] = [];
  for (const p of pedazos) {
    const entero = normalizar(p, pais);
    if (entero.e164 || !/\s/.test(p)) {
      out.push(entero);
      continue;
    }
    const sueltos = p.split(/\s+/).filter(Boolean);
    const leidos = sueltos.map((s) => normalizar(s, pais));
    // Solo vale la pena partirlo si así sí se entienden; si no, se queda el
    // renglón completo y se reporta inválido, que es lo que el dueño pegó.
    out.push(...(leidos.some((r) => r.e164) ? leidos : [entero]));
  }
  return out;
}

/** Partir la lista en tandas para no pasarse del tiempo de una consulta. */
export function enTandas<T>(xs: T[], de = TANDA): T[][] {
  const t: T[][] = [];
  for (let i = 0; i < xs.length; i += de) t.push(xs.slice(i, i + de));
  return t;
}

/** Los nombres de cada resultado, como se le dicen a una persona. */
export const RESULTADOS: Record<string, { titulo: string; nota: string }> = {
  sellado: { titulo: "Se les sella", nota: "Tienen tarjeta y les toca su sello." },
  no_encontrado: { titulo: "Sin tarjeta", nota: "Ese celular no está registrado en tu negocio." },
  invalido: { titulo: "No se entienden", nota: "No parecen números de celular." },
  repetido: { titulo: "Repetidos en la lista", nota: "Venían dos veces; se cuenta una." },
  ya_en_lote: { titulo: "Ya sellados en este lote", nota: "Ya tenían su sello de esta jornada." },
  ya_hoy: { titulo: "Ya sellados hoy", nota: "Hoy ya habían sumado su visita." },
  rechazado: { titulo: "No se pudo", nota: "La tarjeta no aceptó el sello." },
};
