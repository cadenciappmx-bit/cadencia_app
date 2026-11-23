// Teléfonos de cualquier país.
//
// Se guarda el número completo en formato internacional, solo dígitos
// (526621234567). Quien escribe, escribe su número local y elige su lada;
// la app arma el número completo y lo manda con "+" adelante, que es la
// señal para el servidor de que ya trae lada.

export const LADAS: { code: string; label: string; bandera: string }[] = [
  { code: "52", label: "México", bandera: "🇲🇽" },
  { code: "1", label: "EE. UU. y Canadá", bandera: "🇺🇸" },
  { code: "34", label: "España", bandera: "🇪🇸" },
  { code: "57", label: "Colombia", bandera: "🇨🇴" },
  { code: "54", label: "Argentina", bandera: "🇦🇷" },
  { code: "56", label: "Chile", bandera: "🇨🇱" },
  { code: "51", label: "Perú", bandera: "🇵🇪" },
  { code: "55", label: "Brasil", bandera: "🇧🇷" },
  { code: "593", label: "Ecuador", bandera: "🇪🇨" },
  { code: "502", label: "Guatemala", bandera: "🇬🇹" },
  { code: "503", label: "El Salvador", bandera: "🇸🇻" },
  { code: "504", label: "Honduras", bandera: "🇭🇳" },
  { code: "505", label: "Nicaragua", bandera: "🇳🇮" },
  { code: "506", label: "Costa Rica", bandera: "🇨🇷" },
  { code: "507", label: "Panamá", bandera: "🇵🇦" },
  { code: "598", label: "Uruguay", bandera: "🇺🇾" },
];

/** La bandera de una lada, para enseñarla junto al número. 🌐 si no es de la
 *  lista (el campo acepta cualquier país escribiendo la lada a mano). */
export const banderaDe = (code: string) => LADAS.find((l) => l.code === code)?.bandera ?? "🌐";

export const LADA_POR_OMISION = "52";

const soloDigitos = (s: string) => (s ?? "").replace(/\D/g, "");

/** Número completo listo para el servidor: "+<lada><número>". */
export function telCompleto(lada: string, numero: string): string {
  const d = soloDigitos(numero);
  return d ? `+${soloDigitos(lada) || LADA_POR_OMISION}${d}` : "";
}

/** La lada más larga de la lista que encabeza este número. */
export function ladaDe(e164: string): string {
  const d = soloDigitos(e164);
  const halladas = LADAS.map((l) => l.code).filter((c) => d.startsWith(c));
  return halladas.sort((a, b) => b.length - a.length)[0] ?? "";
}

/** Lo que ve una persona: "+52 662 123 4567". */
export function telMostrar(e164: string): string {
  const d = soloDigitos(e164);
  if (!d) return "";
  const lada = ladaDe(d);
  const resto = lada ? d.slice(lada.length) : d;
  const grupos =
    resto.length === 10 ? [resto.slice(0, 3), resto.slice(3, 6), resto.slice(6)] : (resto.match(/.{1,3}/g) ?? [resto]);
  return `+${lada || ""}${lada ? " " : ""}${grupos.join(" ")}`.trim();
}

/** Los últimos 4, que es como se identifica a alguien en el mostrador. */
export const telFinal = (e164: string) => soloDigitos(e164).slice(-4);

/** Para escribirle por WhatsApp: el número ya trae su lada. */
export const telWhatsApp = (e164: string, texto: string) =>
  `https://wa.me/${soloDigitos(e164)}?text=${encodeURIComponent(texto)}`;

/** Agrupa mientras se escribe, sin estorbar. */
export function telEscribiendo(v: string, lada: string): string {
  const d = soloDigitos(v);
  if (lada === "52" || lada === "1") {
    const p = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)].filter(Boolean);
    return p.join(" ");
  }
  return (d.match(/.{1,3}/g) ?? []).join(" ");
}
