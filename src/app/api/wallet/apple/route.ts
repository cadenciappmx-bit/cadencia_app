// "Agregar a Apple Wallet": entrega el archivo .pkpass de quien lo pide.
//
// La prueba de que es su tarjeta es el token de su sesión, el mismo con el que
// la app le muestra su saldo. Viene en la cookie que puso el servidor y, si por
// alguna razón no está, se acepta en la dirección.

import { cookies } from "next/headers";
import { rpcServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { avisoVigente, recadoFijo, textoAlPasarCerca } from "@/lib/aviso";
import { revisarCertificado } from "@/lib/wallet/apple-firma";
import { appleListo, origenDe, paseDeToken, SLUG, TOKEN } from "@/lib/wallet/apple-pase";
import { emisorApple, nombreCorto } from "@/lib/wallet/apple";

export const runtime = "nodejs";

const COOKIE = "cadencia_tarjetas";

async function tokenDeCookie(slug: string): Promise<string | null> {
  try {
    const valor = (await cookies()).get(COOKIE)?.value;
    if (!valor) return null;
    const obj: unknown = JSON.parse(valor);
    const t = obj && typeof obj === "object" ? (obj as Record<string, unknown>)[slug] : null;
    return typeof t === "string" && TOKEN.test(t) ? t : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;

  // ?revisar=1 dice qué falta, sin soltar nada secreto. Con &slug= dice además
  // qué textos lleva hoy la tarjeta de ese negocio y cuándo vino por ella cada
  // iPhone: eso es lo que se quiere ver cuando alguien dice "me sigue saliendo
  // la promo vieja".
  if (sp.get("revisar") === "1") {
    const quien = sp.get("slug");
    let tarjeta: Record<string, unknown> | null = null;
    if (quien && SLUG.test(quien)) {
      const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: quien });
      if (fila) {
        const b = rowToBusiness(fila);
        tarjeta = {
          promo: avisoVigente(b) || "(ninguna)",
          al_pasar_cerca: textoAlPasarCerca(b, nombreCorto(b)),
          recado: recadoFijo(b) || "(ninguno)",
          aviso_guardado: b.aviso ?? null,
          con_ubicacion: Boolean(b.coords),
          pases: await rpcServidor("apple_pases_estado", { p_slug: quien }),
        };
      }
    }
    const e = emisorApple();
    const r = revisarCertificado();
    return Response.json({
      ...(tarjeta ? { tarjeta } : {}),
      listo: appleListo(),
      emisor: Boolean(e),
      passTypeId: e?.passTypeId ?? null,
      certificado: {
        configurado: r.configurado,
        valida: r.valida ?? null,
        motivo: r.motivo ?? null,
        vence: r.vence ?? null,
        diasParaVencer: r.diasParaVencer ?? null,
        // Que el certificado sea del identificador que decimos usar.
        coincide: r.passTypeId && e ? r.passTypeId === e.passTypeId : null,
      },
    });
  }

  const slug = sp.get("slug");
  if (!slug) return Response.json({ listo: appleListo() });
  if (!SLUG.test(slug)) return Response.json({ ok: false }, { status: 400 });
  if (!appleListo()) return Response.json({ ok: false, motivo: "apagado" }, { status: 503 });

  const enlace = sp.get("token");
  const token = (await tokenDeCookie(slug)) ?? (typeof enlace === "string" && TOKEN.test(enlace) ? enlace : null);
  if (!token) return Response.json({ ok: false, motivo: "sin-tarjeta" }, { status: 401 });

  // ?prueba=1 solo dice si podemos entregar el pase, sin armarlo: así el botón
  // sabe si llevar al cliente a la cartera o explicarle que todavía no.
  if (sp.get("prueba") === "1") {
    const t = await rpcServidor<Fila>("mi_tarjeta", { p_token: token });
    return Response.json({ ok: Boolean(t?.cliente) });
  }

  const pase = await paseDeToken(slug, token, origenDe(req));
  if (!pase) return Response.json({ ok: false, motivo: "sin-tarjeta" }, { status: 404 });

  return new Response(new Uint8Array(pase.zip), {
    headers: {
      "content-type": "application/vnd.apple.pkpass",
      "content-disposition": `attachment; filename="${slug}.pkpass"`,
      "cache-control": "no-store",
    },
  });
}
