// Pone al día la tarjeta guardada en la cartera del celular después de un
// movimiento (una visita, un canje). Lo llama el escáner con la sesión del
// dueño; las reglas RLS de Supabase se encargan de que solo vea a sus clientes.
//
// Google recibe el saldo nuevo directo. Apple no: a Apple se le avisa y es el
// iPhone el que viene por la versión nueva del pase.

import { rpcServidor, tablaServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { actualizarSaldo, walletListo } from "@/lib/wallet/google";
import { emisorApple } from "@/lib/wallet/apple";
import { appleListo, origenDe } from "@/lib/wallet/apple-pase";
import { avisarPases } from "@/lib/wallet/apple-push";

export const runtime = "nodejs";

const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(req: Request) {
  const google = walletListo();
  const apple = appleListo();
  if (!google && !apple) return Response.json({ ok: false, motivo: "apagado" }, { status: 503 });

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
    `clientes?id=eq.${clienteId}&select=codigo,nombre,saldo,saldo_centavos,premios_usados,negocio_id`,
    token,
  );
  const c = filas?.[0];
  if (!c) return Response.json({ ok: false, motivo: "sin-permiso" }, { status: 403 });

  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila || fila.id !== c.negocio_id) return Response.json({ ok: false }, { status: 400 });

  const b = rowToBusiness(fila);
  const tarjeta = {
    code: String(c.codigo),
    name: String(c.nombre ?? ""),
    stamps: Number(c.saldo ?? 0),
    saldoCentavos: Number(c.saldo_centavos ?? 0),
    premiosUsados: (c.premios_usados as number[]) ?? [],
  };

  const estado = google ? await actualizarSaldo(b, tarjeta, origenDe(req)) : "apagado";

  // --- Apple: un aviso por cada iPhone que tenga el pase guardado ---
  let avisados = 0;
  let fallas: string[] = [];
  const e = emisorApple();
  if (apple && e) {
    const pases = await tablaServidor<Fila>(
      `pases_apple?cliente_id=eq.${clienteId}&select=dispositivo,push_token`,
      token,
    );
    if (pases?.length) {
      const r = await avisarPases(
        e.passTypeId,
        pases.map((p) => ({ dispositivo: String(p.dispositivo), push: String(p.push_token) })),
      );
      avisados = r.enviados;
      fallas = r.errores;
      if (r.olvidar.length) {
        await rpcServidor("apple_depurar", { p_cliente: clienteId, p_dispositivos: r.olvidar }, token);
      }
      if (r.errores.length) console.warn("[apple wallet] avisos con error:", r.errores.join(" · "));
    }
  }

  // Queda anotado que a su cartera ya se le avisó, para que la limpieza de la
  // hora no vuelva a pasar por él.
  await rpcServidor("carteras_al_dia", { p_cliente: clienteId }, token);

  // `ok` solo sirve para mirar desde afuera: el escáner no espera respuesta.
  // Es false cuando este cliente no tiene ninguna tarjeta guardada todavía.
  return Response.json({
    ok: estado === "actualizada" || avisados > 0,
    google: estado,
    apple: { avisados, errores: fallas.length },
  });
}
