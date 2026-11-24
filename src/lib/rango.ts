// Un periodo de tiempo, para mirar los números de una semana o de un mes.
//
// Las fechas se arman en la hora del navegador, que es la del dueño mirando
// su panel. No se usa la zona del negocio a propósito: ahí lo que importa es
// que "esta semana" sea la semana que él tiene en la cabeza, no la de un
// servidor en otro huso.

export type ClaveRango = "7" | "30" | "90" | "semana" | "mes" | "mes-pasado" | "ano" | "todo" | "personalizado";

export interface Rango {
  desde: Date;
  hasta: Date;
  etiqueta: string;
}

const inicioDelDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const finDelDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

export const RANGOS: { id: ClaveRango; label: string }[] = [
  { id: "semana", label: "Esta semana" },
  { id: "mes", label: "Este mes" },
  { id: "mes-pasado", label: "Mes pasado" },
  { id: "7", label: "7 días" },
  { id: "30", label: "30 días" },
  { id: "90", label: "90 días" },
  { id: "ano", label: "Este año" },
  { id: "todo", label: "Todo" },
  { id: "personalizado", label: "Entre dos fechas" },
];

/** El periodo que corresponde a una opción. "todo" arranca en 2020, que es
 *  antes de que existiera cualquier dato de esta app. */
export function rangoDe(clave: ClaveRango, hoy = new Date(), desdeTexto?: string, hastaTexto?: string): Rango {
  const hasta = finDelDia(hoy);
  switch (clave) {
    case "semana": {
      // La semana empieza el lunes, como la vive un negocio.
      const dia = (hoy.getDay() + 6) % 7;
      const lunes = inicioDelDia(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - dia));
      return { desde: lunes, hasta, etiqueta: "Esta semana" };
    }
    case "mes":
      return { desde: new Date(hoy.getFullYear(), hoy.getMonth(), 1), hasta, etiqueta: "Este mes" };
    case "mes-pasado": {
      const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
      return {
        desde,
        hasta: finDelDia(new Date(hoy.getFullYear(), hoy.getMonth(), 0)),
        etiqueta: desde.toLocaleDateString("es-MX", { month: "long", year: "numeric" }),
      };
    }
    case "ano":
      return { desde: new Date(hoy.getFullYear(), 0, 1), hasta, etiqueta: String(hoy.getFullYear()) };
    case "todo":
      return { desde: new Date(2020, 0, 1), hasta, etiqueta: "Todo" };
    case "personalizado": {
      // Las fechas de un <input type="date"> vienen como "2026-11-24" y hay
      // que armarlas a mano: new Date("2026-11-24") las lee en UTC y en
      // México se corre un día hacia atrás.
      const d = fechaDeTexto(desdeTexto) ?? new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      const h = fechaDeTexto(hastaTexto);
      return {
        desde: inicioDelDia(d),
        hasta: h ? finDelDia(h) : hasta,
        etiqueta: `${comoDia(d)} a ${comoDia(h ?? hoy)}`,
      };
    }
    default: {
      const dias = Number(clave);
      return {
        desde: inicioDelDia(new Date(hoy.getTime() - (dias - 1) * 86_400_000)),
        hasta,
        etiqueta: `Últimos ${dias} días`,
      };
    }
  }
}

export function fechaDeTexto(t?: string): Date | null {
  if (!t) return null;
  const [a, m, d] = t.split("-").map(Number);
  if (!a || !m || !d) return null;
  return new Date(a, m - 1, d);
}

export const comoDia = (d: Date) => d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

/** El periodo en texto, para el encabezado y para el archivo que se baja. */
export const comoPeriodo = (r: Rango) => `${comoDia(r.desde)} – ${comoDia(r.hasta)}`;

/** Para el nombre del archivo: 2026-11-24. */
export const comoArchivo = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
