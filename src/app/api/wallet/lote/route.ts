// Poner al día las carteras de un lote recién sellado (o recién deshecho).
//
// Es el mismo trabajo que hace `/api/wallet/sync` después de un sello en el
// escáner, nada más que para toda la lista de un jalón: doscientas idas a
// Google y a Apple desde el servidor valen más que doscientas peticiones
// desde el navegador del dueño.
//
// Y si esto se cae a la mitad no pasa nada grave: la repasada de cada hora
// (`tarjetas_pendientes`) recoge a quien se haya quedado, porque el sello ya
// movió su `actualizado_en`. Esto solo sirve para que se vea en el momento.

import { rpcServidor, tablaServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { actualizarSaldo, asegurarClase, walletListo } from "@/lib/wallet/google";
import { emisorApple } from "@/lib/wallet/apple";
import { appleListo, origenDe, SLUG } from "@/lib/wallet/apple-pase";
import { avisarPases } from "@/lib/wallet/apple-push";

export const runtime = "nodejs";

// Hasta doscientas tarjetas, cada una con su llamada a Google y a Apple.
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const { slug, lote } = (cuerpo ?? {}) as { slug?: unknown; lote?: unknown };
  if (typeof slug !== "string" || !SLUG.test(slug)) return Response.json({ ok: false }, { status: 400 });
  if (typeof lote !== "string" || !UUID.test(lote)) return Response.json({ ok: false }, { status: 400 });

  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila) return Response.json({ ok: false }, { status: 404 });

  // Quién está en el lote lo dice la base, con la sesión de quien pregunta:
  // si el lote no es suyo, no le contesta nada.
  const renglones = await rpcServidor<{ cliente_id: string | null; resultado: string }[]>(
    "lote_detalle",
    { p_lote: lote },
    token,
  );
  const ids = [...new Set((renglones ?? []).filter((r) => r.resultado === "sellado" && r.cliente_id).map((r) => r.cliente_id!))];
  if (!ids.length) return Response.json({ ok: true, tarjetas: 0 });

  const b = rowToBusiness(fila);
  const origin = origenDe(req);
  const google = walletListo();
  const e = emisorApple();
  if (google) await asegurarClase(b, origin);

  let conGoogle = 0;
  let conApple = 0;
  for (const id of ids.slice(0, 200)) {
    const filas = await tablaServidor<Fila>(
      `clientes?id=eq.${id}&select=codigo,nombre,saldo,saldo_centavos,premios_usados,negocio_id`,
      token,
    );
    const c = filas?.[0];
    if (!c || c.negocio_id !== fila.id) continue;
    const tarjeta = {
      code: String(c.codigo),
      name: String(c.nombre ?? ""),
      stamps: Number(c.saldo ?? 0),
      saldoCentavos: Number(c.saldo_centavos ?? 0),
      premiosUsados: (c.premios_usados as number[]) ?? [],
    };

    if (google && (await actualizarSaldo(b, tarjeta, origin)) === "actualizada") conGoogle += 1;

    if (appleListo() && e) {
      const pases = await tablaServidor<Fila>(`pases_apple?cliente_id=eq.${id}&select=dispositivo,push_token`, token);
      if (pases?.length) {
        const r = await avisarPases(
          e.passTypeId,
          pases.map((p) => ({ dispositivo: String(p.dispositivo), push: String(p.push_token) })),
        );
        conApple += r.enviados;
        if (r.olvidar.length) await rpcServidor("apple_depurar", { p_cliente: id, p_dispositivos: r.olvidar }, token);
      }
    }

    await rpcServidor("carteras_al_dia", { p_cliente: id }, token);
  }

  return Response.json({ ok: true, tarjetas: ids.length, google: conGoogle, apple: conApple });
}
