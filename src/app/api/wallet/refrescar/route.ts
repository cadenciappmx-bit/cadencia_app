// Volver a mandar a las carteras lo que cambió en Ajustes.
//
// El pase de Apple es un archivo en el teléfono del cliente, y el programa de
// Google una copia en sus servidores: ninguno se entera solo de que el dueño
// cambió el logo, el color o el recado de la tarjeta. Hasta ahora eso llegaba
// de rebote, cuando a alguien le tocaba una visita. Esto lo manda en el momento.

import { rpcServidor, tablaServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { asegurarClase, walletListo } from "@/lib/wallet/google";
import { emisorApple } from "@/lib/wallet/apple";
import { appleListo, origenDe, SLUG } from "@/lib/wallet/apple-pase";
import { avisarPases } from "@/lib/wallet/apple-push";

export const runtime = "nodejs";

// Le avisa a todos los teléfonos del negocio de una sola vez.
export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return Response.json({ ok: false }, { status: 401 });

  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const { slug } = (cuerpo ?? {}) as { slug?: unknown };
  if (typeof slug !== "string" || !SLUG.test(slug)) return Response.json({ ok: false }, { status: 400 });

  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila) return Response.json({ ok: false }, { status: 404 });

  // Que sea de quien dice ser: la tabla solo le enseña sus negocios.
  const mio = await tablaServidor<Fila>(`negocios?id=eq.${fila.id}&select=id`, token);
  if (!mio?.length) return Response.json({ ok: false }, { status: 403 });

  const b = rowToBusiness(fila);
  const origin = origenDe(req);

  // Google: el programa es "todos los clientes de este negocio", así que con
  // una sola llamada quedan todas las tarjetas al día.
  let google = "apagado";
  if (walletListo()) {
    const r = await asegurarClase(b, origin);
    google = r.ok ? "al día" : `error ${r.estado ?? "?"}`;
  }

  // Apple: a cada iPhone hay que decirle que venga por el pase nuevo.
  let apple = 0;
  const e = emisorApple();
  if (appleListo() && e) {
    const pases = await tablaServidor<Fila>(`pases_apple?negocio_id=eq.${fila.id}&select=dispositivo,push_token`, token);
    if (pases?.length) {
      const r = await avisarPases(
        e.passTypeId,
        pases.map((p) => ({ dispositivo: String(p.dispositivo), push: String(p.push_token) })),
      );
      apple = r.enviados;
      if (r.errores.length) console.warn("[refrescar] Apple:", r.errores.join(" · "));
    }
  }

  return Response.json({ ok: true, google, apple });
}
