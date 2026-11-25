// El iPhone viene por la versión nueva del pase. Trae el token del pase, que es
// la sesión del cliente: si le cambiaron el número, deja de servir y el iPhone
// se entera (401), igual que si alguien reparte el archivo por ahí.

import { appleListo, origenDe, paseDeSerial, TOKEN } from "@/lib/wallet/apple-pase";
import { rpcDetallado, rpcServidor } from "@/lib/supabase/servidor";
import { emisorApple } from "@/lib/wallet/apple";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: RouteContext<"/api/wallet/apple/v1/passes/[tipo]/[serial]">) {
  if (!appleListo()) return new Response(null, { status: 503 });
  const { tipo, serial } = await ctx.params;
  if (tipo !== emisorApple()?.passTypeId) return new Response(null, { status: 404 });

  const a = req.headers.get("authorization") ?? "";
  const token = /^ApplePass\s+(.+)$/i.exec(a.trim())?.[1]?.trim() ?? "";
  if (!TOKEN.test(token)) return new Response(null, { status: 401 });

  const { pase, hubo } = await paseDeSerial(serial, token, origenDe(req));
  if (!pase) {
    // Un 401 hace que Apple dé de baja el pase del teléfono, y eso no se
    // deshace. Solo se contesta 401 cuando la base dijo que esa tarjeta no
    // existe. Si la base no contestó —estaba caída, se cayó la conexión—,
    // nadie puede afirmar eso, y un 401 ahí borraría de golpe los pases de
    // todos los clientes que preguntaran en ese rato. Entonces: "ahorita no".
    if (!hubo) return new Response(null, { status: 503 });
    // Y si el negocio solo está en pausa, lo honesto también es "ahorita no".
    const slug = serial.slice(0, serial.lastIndexOf("-"));
    const pausa = await rpcDetallado<boolean>("negocio_en_pausa", { p_slug: slug });
    if (!pausa.hubo) return new Response(null, { status: 503 });
    return new Response(null, { status: pausa.datos ? 503 : 401 });
  }

  // Si no cambió nada desde la última vez, no hay nada que mandar.
  const desde = req.headers.get("if-modified-since");
  const cambio = pase.actualizado ? new Date(pase.actualizado) : null;
  if (desde && cambio && new Date(desde).getTime() >= Math.floor(cambio.getTime() / 1000) * 1000) {
    return new Response(null, { status: 304 });
  }

  // Para saber después si el iPhone de verdad vino por la versión nueva.
  void rpcServidor("apple_bajado", { p_serial: serial });

  return new Response(new Uint8Array(pase.zip), {
    headers: {
      "content-type": "application/vnd.apple.pkpass",
      "content-disposition": `attachment; filename="${serial}.pkpass"`,
      "cache-control": "no-store",
      ...(cambio ? { "last-modified": cambio.toUTCString() } : {}),
    },
  });
}
