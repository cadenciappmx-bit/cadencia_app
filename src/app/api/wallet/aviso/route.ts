// Avisar por la tarjeta: una promo a todos los clientes que ya la guardaron.
//
// Google lo manda como mensaje con notificación. Apple no tiene "mandar
// notificación" suelta: se le pone el aviso al pase y se le avisa al iPhone,
// que viene por la versión nueva y entonces muestra el texto.
//
// El freno (uno al día, seis al mes) y el registro viven en la base, no aquí:
// así valen aunque algún día se mande desde otro lado.

import { rpcServidor, tablaServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { asegurarClase, limpiarAvisos, mandarAviso, walletListo } from "@/lib/wallet/google";
import { emisorApple } from "@/lib/wallet/apple";
import { appleListo, origenDe, SLUG } from "@/lib/wallet/apple-pase";
import { avisarPases } from "@/lib/wallet/apple-push";

export const runtime = "nodejs";

// Un aviso a todos los clientes de un negocio: tantos avisos a Apple como
// teléfonos tenga guardada la tarjeta.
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
  const { slug, texto, dias } = (cuerpo ?? {}) as { slug?: unknown; texto?: unknown; dias?: unknown };
  if (typeof slug !== "string" || !SLUG.test(slug)) return Response.json({ ok: false }, { status: 400 });
  if (typeof texto !== "string" || texto.trim().length < 3) {
    return Response.json({ ok: false, motivo: "Escribe el aviso." }, { status: 400 });
  }
  const vigencia = typeof dias === "number" && dias >= 1 && dias <= 60 ? Math.round(dias) : 7;

  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila) return Response.json({ ok: false }, { status: 404 });

  // La base decide si se puede: ahí están el permiso, el freno y el registro.
  const guardado = await rpcServidor<{ ok: boolean; motivo?: string; id?: string; hasta?: string }>(
    "enviar_aviso",
    { p_negocio: fila.id, p_texto: texto.trim(), p_dias: vigencia },
    token,
  );
  if (!guardado?.ok) {
    return Response.json({ ok: false, motivo: guardado?.motivo ?? "No pudimos guardar el aviso." }, { status: 429 });
  }

  const b = rowToBusiness(fila);
  const origin = origenDe(req);
  const hasta = new Date(guardado.hasta ?? Date.now() + vigencia * 86_400_000);

  // --- Google: el mensaje con notificación ---
  let google = "apagado";
  if (walletListo()) {
    // De paso se pone al día el programa (colores, logo, ubicación).
    await asegurarClase(b, origin);
    const r = await mandarAviso(b, texto.trim(), hasta);
    google = r.ok ? "enviado" : `error ${r.estado ?? "?"}`;
  }

  // --- Apple: avisarle a cada iPhone que tiene el pase de este negocio ---
  let avisados = 0;
  const e = emisorApple();
  if (appleListo() && e) {
    const pases = await tablaServidor<Fila>(
      `pases_apple?negocio_id=eq.${fila.id}&select=dispositivo,push_token`,
      token,
    );
    if (pases?.length) {
      const r = await avisarPases(
        e.passTypeId,
        pases.map((p) => ({ dispositivo: String(p.dispositivo), push: String(p.push_token) })),
      );
      avisados = r.enviados;
      if (r.errores.length) console.warn("[aviso] Apple:", r.errores.join(" · "));
    }
  }

  if (guardado.id) {
    await rpcServidor("anotar_aviso", { p_id: guardado.id, p_google: google, p_apple: avisados }, token);
  }

  return Response.json({ ok: true, google, apple: avisados, hasta: hasta.toISOString() });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Quitar el aviso de las tarjetas, y de paso borrarlo de la lista del dueño si
 * viene el id de uno. No desenvía la notificación —eso no existe— pero la promo
 * deja de verse: se quita del pase de Apple y se borran los mensajes del
 * programa de Google.
 */
export async function DELETE(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return Response.json({ ok: false }, { status: 401 });

  const q = new URL(req.url).searchParams;
  const slug = q.get("slug") ?? "";
  const aviso = q.get("aviso") ?? "";
  if (!SLUG.test(slug)) return Response.json({ ok: false }, { status: 400 });
  if (aviso && !UUID.test(aviso)) return Response.json({ ok: false }, { status: 400 });

  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila) return Response.json({ ok: false }, { status: 404 });

  // Con id: borra ese de la lista (y lo saca de las tarjetas si seguía puesto).
  // Sin id: solo lo quita de las tarjetas.
  let vaciarGoogle = true;
  if (aviso) {
    const r = await rpcServidor<{ ok: boolean; motivo?: string; quitado?: boolean }>(
      "borrar_aviso",
      { p_aviso: aviso },
      token,
    );
    if (!r?.ok) return Response.json({ ok: false, motivo: r?.motivo ?? "No pudimos borrarlo." }, { status: 403 });
    // Si el que borró no era el que traen las tarjetas, los mensajes de Google
    // no se tocan (puede haber otra promo corriendo), pero a los iPhones se les
    // avisa igual: alguno puede traer un pase viejo de cuando sí lo estaba.
    vaciarGoogle = !!r.quitado;
  } else {
    const r = await rpcServidor<{ ok: boolean; texto?: string; avisos_cerrados?: number }>(
      "quitar_aviso",
      { p_negocio: fila.id },
      token,
    );
    if (!r?.ok) return Response.json({ ok: false, motivo: "No pudimos quitarlo." }, { status: 403 });
  }

  const b = rowToBusiness(fila);
  const origin = origenDe(req);

  let google = "apagado";
  if (walletListo()) {
    const r = vaciarGoogle ? await limpiarAvisos(b, origin) : await asegurarClase(b, origin);
    google = r.ok ? (vaciarGoogle ? "limpio" : "al día") : `error ${r.estado ?? "?"}`;
  }

  // A los iPhones hay que avisarles para que se traigan el pase sin la promo.
  let avisados = 0;
  const e = emisorApple();
  if (appleListo() && e) {
    const pases = await tablaServidor<Fila>(`pases_apple?negocio_id=eq.${fila.id}&select=dispositivo,push_token`, token);
    if (pases?.length) {
      const r = await avisarPases(
        e.passTypeId,
        pases.map((p) => ({ dispositivo: String(p.dispositivo), push: String(p.push_token) })),
      );
      avisados = r.enviados;
    }
  }

  return Response.json({ ok: true, google, apple: avisados });
}
