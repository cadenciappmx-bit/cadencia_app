// Pone al día la tarjeta guardada en Google Wallet después de un movimiento
// (una visita, un canje). Lo llama el escáner con la sesión del dueño; las
// reglas RLS de Supabase se encargan de que solo vea a sus propios clientes.

import { rpcServidor, tablaServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { actualizarSaldo, walletListo } from "@/lib/wallet/google";

export const runtime = "nodejs";

const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(req: Request) {
  if (!walletListo()) return Response.json({ ok: false, motivo: "apagado" }, { status: 503 });

  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return Response.json({ ok: false }, { status: 401 });

  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const { slug, clienteId } = (cuerpo ?? {}) as { slug?: unknown; clienteId?: unknown };
  if (typeof slug !== "string" || typeof clienteId !== "string" || !UUID.test(clienteId)) {
    return Response.json({ ok: false }, { status: 400 });
  }

  const filas = await tablaServidor<Fila>(
    `clientes?id=eq.${clienteId}&select=codigo,nombre,saldo,saldo_centavos,negocio_id`,
    token,
  );
  const c = filas?.[0];
  if (!c) return Response.json({ ok: false, motivo: "sin-permiso" }, { status: 403 });

  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila || fila.id !== c.negocio_id) return Response.json({ ok: false }, { status: 400 });

  const estado = await actualizarSaldo(rowToBusiness(fila), {
    code: String(c.codigo),
    name: String(c.nombre ?? ""),
    stamps: Number(c.saldo ?? 0),
    saldoCentavos: Number(c.saldo_centavos ?? 0),
  });
  return Response.json({ ok: estado === "actualizada", estado });
}
