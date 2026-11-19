// El iPhone registra (o da de baja) un pase para que le avisemos cuando cambie.
// Así lo define Apple: POST para registrar con su "push token", DELETE para
// dejar de recibir avisos. Quien manda es el iPhone, no nuestra app.

import { rpcServidor } from "@/lib/supabase/servidor";
import { appleListo, partirSerial, TOKEN } from "@/lib/wallet/apple-pase";
import { emisorApple } from "@/lib/wallet/apple";

export const runtime = "nodejs";

/** El pase manda "Authorization: ApplePass <token de la sesión del cliente>". */
const pase = (req: Request) => {
  const a = req.headers.get("authorization") ?? "";
  const t = /^ApplePass\s+(.+)$/i.exec(a.trim())?.[1]?.trim() ?? "";
  return TOKEN.test(t) ? t : null;
};

type Ctx = RouteContext<"/api/wallet/apple/v1/devices/[dispositivo]/registrations/[tipo]/[serial]">;

export async function POST(req: Request, ctx: Ctx) {
  if (!appleListo()) return new Response(null, { status: 503 });
  const { dispositivo, tipo, serial } = await ctx.params;
  const token = pase(req);
  if (!token) return new Response(null, { status: 401 });
  if (tipo !== emisorApple()?.passTypeId || !partirSerial(serial)) return new Response(null, { status: 404 });

  let push = "";
  try {
    const cuerpo = (await req.json()) as { pushToken?: unknown };
    if (typeof cuerpo?.pushToken === "string") push = cuerpo.pushToken.trim();
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!push) return new Response(null, { status: 400 });

  const r = await rpcServidor<{ ok: boolean; nuevo?: boolean; motivo?: string }>("apple_registrar", {
    p_token: token, p_serial: serial, p_dispositivo: dispositivo, p_push: push,
  });
  if (!r?.ok) return new Response(null, { status: r?.motivo === "sin-tarjeta" ? 401 : 400 });
  // Apple pide 201 la primera vez y 200 si ya estaba.
  return new Response(null, { status: r.nuevo ? 201 : 200 });
}

export async function DELETE(req: Request, ctx: Ctx) {
  const { dispositivo, tipo, serial } = await ctx.params;
  const token = pase(req);
  if (!token) return new Response(null, { status: 401 });
  if (tipo !== emisorApple()?.passTypeId) return new Response(null, { status: 404 });

  const r = await rpcServidor<{ ok: boolean }>("apple_borrar", {
    p_token: token, p_serial: serial, p_dispositivo: dispositivo,
  });
  return new Response(null, { status: r?.ok ? 200 : 401 });
}
