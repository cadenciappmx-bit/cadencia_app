// Qué pases de este iPhone cambiaron desde la última vez. Apple hace esta
// pregunta sin identificarse: por eso solo contesta con los pases de ese
// aparato y nada más.

import { rpcServidor } from "@/lib/supabase/servidor";
import { emisorApple } from "@/lib/wallet/apple";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: RouteContext<"/api/wallet/apple/v1/devices/[dispositivo]/registrations/[tipo]">) {
  const { dispositivo, tipo } = await ctx.params;
  if (tipo !== emisorApple()?.passTypeId) return new Response(null, { status: 404 });

  const desde = new URL(req.url).searchParams.get("passesUpdatedSince");
  const fecha = desde && /^[0-9]{10,13}$/.test(desde) ? new Date(Number(desde.length > 10 ? desde : desde + "000")) : null;

  const r = await rpcServidor<{ seriales: string[]; ultimo: string | null }>("apple_seriales", {
    p_dispositivo: dispositivo, p_desde: fecha ? fecha.toISOString() : null,
  });
  const seriales = r?.seriales ?? [];
  // 204 significa "nada cambió"; con lista vacía el iPhone se queda esperando.
  if (seriales.length === 0) return new Response(null, { status: 204 });

  return Response.json({
    serialNumbers: seriales,
    lastUpdated: String(r?.ultimo ? new Date(r.ultimo).getTime() : Date.now()),
  });
}
