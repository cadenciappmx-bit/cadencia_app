// Los datos de un negocio para la vista previa del enlace.
//
// Cuando alguien pega appcadencia.com/l/su-negocio en WhatsApp, lo que se ve
// sale de aquí: el nombre del local y lo que su tarjeta ofrece. Se lee con la
// misma función pública que usa el navegador, así que no hay permisos nuevos
// ni datos de más.

import { rpcServidor, supabaseListo } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { goalFor, unidadPlural } from "@/lib/loyalty";
import type { Business } from "@/lib/types";

export async function negocioPublico(slug: string): Promise<Business | null> {
  if (!supabaseListo) return null;
  try {
    const fila = await rpcServidor<Fila | null>("pagina_publica", { p_slug: slug });
    return fila ? rowToBusiness(fila) : null;
  } catch {
    // Una vista previa no vale romper la página: si no se puede leer, se
    // cae a los textos generales de cadencia.
    return null;
  }
}

/** Lo que ofrece la tarjeta, en una línea. Es la frase que acompaña al nombre
 *  del negocio en la vista previa del enlace. */
export function queOfrece(b: Business): string {
  const L = b.loyalty;
  const premio = (L.reward ?? "").trim();
  if (L.mecanica === "cashback") {
    const pct = L.cashbackPct;
    return pct ? `Te regresamos el ${pct}% de cada compra.` : "Acumula saldo en cada compra.";
  }
  if (L.mecanica === "puntos") {
    return premio ? `Junta puntos y llévate ${premio}.` : "Junta puntos en cada compra.";
  }
  const meta = goalFor(L);
  if (meta > 0 && premio) return `Junta ${meta} ${unidadPlural(L.unidad)} y llévate ${premio}.`;
  return premio ? `Junta visitas y llévate ${premio}.` : "Junta visitas y gana premios.";
}
