// La hora de apagar lo que ya se venció.
//
// Un pase de Apple es un archivo que vive en el teléfono del cliente: dice lo
// que decía el día que se lo bajó. Nosotros no podemos cambiarlo, solo avisarle
// al teléfono que venga por otro. Y una promo que se vence no avisa a nadie:
// simplemente llega su fecha. Sin esto, la promo del Buen Fin seguiría escrita
// en la tarjeta —y saliendo al pasar cerca del local— hasta la visita siguiente.
//
// Quien mira el reloj es pg_cron, cada hora, y nos llama aquí con su llave.
// Nosotros somos los que podemos hablarle a Apple y a Google.

import { rpcServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { limpiarAvisos, walletListo } from "@/lib/wallet/google";
import { emisorApple } from "@/lib/wallet/apple";
import { appleListo, origenDe } from "@/lib/wallet/apple-pase";
import { avisarPases } from "@/lib/wallet/apple-push";

export const runtime = "nodejs";

interface Vencido {
  id: string;
  slug: string;
  texto: string;
}

export async function POST(req: Request) {
  // La llave no se guarda aquí: viene en la llamada y la base la valida.
  const clave = req.headers.get("x-cadencia-cron") ?? "";
  if (!clave) return Response.json({ ok: false }, { status: 401 });

  const pendientes = await rpcServidor<Vencido[]>("avisos_vencidos", { p_clave: clave });
  if (!pendientes) return Response.json({ ok: false }, { status: 401 });
  if (!pendientes.length) return Response.json({ ok: true, limpiados: 0 });

  const origin = origenDe(req);
  const e = emisorApple();
  const hechos: Record<string, string>[] = [];

  for (const v of pendientes) {
    // Primero la base, luego las carteras: si avisáramos antes, el teléfono
    // vendría por el pase y se llevaría la promo otra vez.
    const limpio = await rpcServidor<{ ok: boolean }>("limpiar_aviso_vencido", {
      p_clave: clave,
      p_negocio: v.id,
    });
    if (!limpio?.ok) continue;

    const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: v.slug });
    const b = fila ? rowToBusiness(fila) : null;

    let google = "apagado";
    if (b && walletListo()) {
      const r = await limpiarAvisos(b, origin);
      google = r.ok ? "limpio" : `error ${r.estado ?? "?"}`;
    }

    let apple = 0;
    let fallo = false;
    if (appleListo() && e) {
      const pases = await rpcServidor<{ dispositivo: string; push_token: string }[]>("avisos_pases", {
        p_clave: clave,
        p_negocio: v.id,
      });
      if (pases?.length) {
        const r = await avisarPases(
          e.passTypeId,
          pases.map((p) => ({ dispositivo: p.dispositivo, push: p.push_token })),
        );
        apple = r.enviados;
        fallo = r.enviados === 0 && pases.length > 0;
        if (r.errores.length) console.warn("[cron/avisos]", v.slug, r.errores.join(" · "));
      }
    }

    // Si no se le pudo avisar a ningún iPhone, se desmarca y se vuelve a
    // intentar a la hora siguiente. Mejor insistir que dejarlo pegado.
    if (fallo) await rpcServidor("limpiar_aviso_vencido", { p_clave: clave, p_negocio: v.id, p_listo: false });

    hechos.push({ negocio: v.slug, google, apple: String(apple), reintenta: String(fallo) });
  }

  return Response.json({ ok: true, limpiados: hechos.length, detalle: hechos });
}
