// La hora de vaciar la cola de avisos del dueño.
//
// La base decide qué avisar y lo deja escrito; aquí nada más se manda, porque
// el sitio es el único que puede hablarle a Apple. Quien mira el reloj es
// pg_cron, cada hora, y llama con su llave.
//
// Si todavía no hay llave de APNs, esto contesta "cero" y deja la cola como
// estaba: nada se pierde ni se marca como enviado por error.

import { rpcServidor } from "@/lib/supabase/servidor";
import { avisarApp, avisosAppListos, type AvisoApp } from "@/lib/avisos/apns-app";

export const runtime = "nodejs";
export const maxDuration = 60;

interface Pendiente {
  id: string;
  token: string;
  plataforma: string;
  titulo: string;
  cuerpo: string;
  ruta: string;
}

export async function POST(req: Request) {
  // La llave no se guarda aquí: viene en la llamada y la base la valida.
  const clave = req.headers.get("x-cadencia-cron") ?? "";
  if (!clave) return Response.json({ ok: false }, { status: 401 });

  const pendientes = await rpcServidor<Pendiente[]>("avisos_app_pendientes", { p_clave: clave });
  if (!pendientes) return Response.json({ ok: false }, { status: 401 });
  if (pendientes.length === 0) return Response.json({ ok: true, enviados: 0 });

  // Sin llave no se manda nada, pero tampoco se marca: la cola espera a que
  // la llave exista y entonces sale sola.
  if (!avisosAppListos()) {
    return Response.json({ ok: true, enviados: 0, pendientes: pendientes.length, falta: "llave de APNs" });
  }

  // Hoy solo iPhone. Un token de Android va por Firebase, que es otro camino;
  // mientras no exista, se quedan en la cola en vez de darse por enviados.
  const iphone = pendientes.filter((p) => p.plataforma === "ios");
  const avisos: AvisoApp[] = iphone.map((p) => ({
    id: p.id,
    token: p.token,
    titulo: p.titulo,
    cuerpo: p.cuerpo,
    ruta: p.ruta,
  }));

  const r = await avisarApp(avisos);

  if (r.enviados.length > 0) {
    await rpcServidor("avisos_app_enviados", { p_clave: clave, p_ids: r.enviados, p_error: null });
  }
  if (r.olvidar.length > 0) {
    await rpcServidor("avisos_app_olvidar", { p_clave: clave, p_tokens: r.olvidar });
  }

  return Response.json({
    ok: true,
    enviados: r.enviados.length,
    olvidados: r.olvidar.length,
    errores: r.errores.slice(0, 5),
  });
}
