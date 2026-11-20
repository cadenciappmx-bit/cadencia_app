// "Agregar a Google Wallet": arma el enlace firmado para la tarjeta de quien
// lo pide. La prueba de que es su tarjeta es el token de su sesión, el mismo
// con el que la app le muestra su saldo.

import { rpcServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { asegurarClase, enlaceGuardar, revisarCuenta, revisarPrograma, walletListo } from "@/lib/wallet/google";

export const runtime = "nodejs";

export async function GET(req: Request) {
  // ?revisar=1 pregunta a Google si nos reconoce; sin eso solo dice si hay cuenta.
  const sp = new URL(req.url).searchParams;
  if (sp.get("revisar") === "1") {
    const slug = sp.get("slug");
    if (slug && /^[a-z0-9][a-z0-9-]{0,58}$/.test(slug)) {
      const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
      if (!fila) return Response.json({ error: "no encontramos ese local" }, { status: 404 });
      const b = rowToBusiness(fila);
      const salida: Record<string, unknown> = { ...(await revisarCuenta()), ...(await revisarPrograma(b)) };
      // ?revisar=1&probar=1 intenta de verdad guardar el programa y cuenta qué
      // contestó Google. Es la única forma de ver el porqué de un 400.
      if (sp.get("probar") === "1") {
        const paso = await asegurarClase(b, new URL(req.url).origin);
        salida.prueba_programa = { ok: paso.ok, estado: paso.estado, error: paso.error ?? null };
      }
      return Response.json(salida);
    }
    return Response.json(await revisarCuenta());
  }
  return Response.json({ listo: walletListo() });
}

export async function POST(req: Request) {
  if (!walletListo()) return Response.json({ ok: false, motivo: "apagado" }, { status: 503 });

  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const { slug, token } = (cuerpo ?? {}) as { slug?: unknown; token?: unknown };
  if (typeof slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,58}$/.test(slug)) return Response.json({ ok: false }, { status: 400 });
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return Response.json({ ok: false }, { status: 400 });

  const [fila, tarjeta] = await Promise.all([
    rpcServidor<Fila>("pagina_publica", { p_slug: slug }),
    rpcServidor<Fila>("mi_tarjeta", { p_token: token }),
  ]);
  if (!fila || !tarjeta?.cliente) return Response.json({ ok: false, motivo: "sin-tarjeta" }, { status: 404 });

  const b = rowToBusiness(fila);
  const c = tarjeta.cliente as Fila;
  if (c.negocio_id !== b.id) return Response.json({ ok: false, motivo: "sin-tarjeta" }, { status: 404 });

  const cliente = {
    code: String(c.codigo),
    name: String(c.nombre ?? ""),
    stamps: Number(c.saldo ?? 0),
    saldoCentavos: Number(c.saldo_centavos ?? 0),
    premiosUsados: (c.premios_usados as number[]) ?? [],
  };
  const origin = new URL(req.url).origin;
  const r = await enlaceGuardar(b, cliente, origin, token);
  if (!r.ok) {
    // `paso` dice dónde se cayó y `estado` qué contestó Google: 403 suele ser
    // permiso de la cuenta de servicio, 400 algo mal en el pase.
    return Response.json({ ok: false, motivo: "google", paso: r.paso, estado: r.estado }, { status: 502 });
  }
  return Response.json({ ok: true, url: r.url });
}
