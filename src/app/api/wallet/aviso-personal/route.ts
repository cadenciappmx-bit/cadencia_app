// Avisarle a una persona, no a toda la lista.
//
// El aviso general va al programa: le llega igual a quien viene cada semana
// que a quien se registró y no volvió. Este va a la tarjeta de alguien, y por
// eso puede decir lo suyo: "te falta un sello", "tus puntos vencen el jueves".
//
// Cada cartera a su manera. Apple: el pase es de esa persona, se le pone el
// aviso y se le avisa a sus teléfonos. Google: hay un endpoint por tarjeta,
// aparte del del programa.
//
// El freno lo pone la base, no esta ruta: una vez por semana y por persona.

import { rpcServidor, tablaServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { asegurarClase, asegurarObjeto, limpiarAvisoPersonal, mandarAvisoPersonal, walletListo } from "@/lib/wallet/google";
import { emisorApple } from "@/lib/wallet/apple";
import { appleListo, origenDe, SLUG } from "@/lib/wallet/apple-pase";
import { avisarPases } from "@/lib/wallet/apple-push";

export const runtime = "nodejs";

// Hasta 200 personas de un golpe, cada una con su llamada a Google y a Apple.
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const { slug, clientes, texto, dias, motivo } = (cuerpo ?? {}) as {
    slug?: unknown;
    clientes?: unknown;
    texto?: unknown;
    dias?: unknown;
    motivo?: unknown;
  };
  if (typeof slug !== "string" || !SLUG.test(slug)) return Response.json({ ok: false }, { status: 400 });
  if (!Array.isArray(clientes) || clientes.length === 0 || clientes.length > 200) {
    return Response.json({ ok: false }, { status: 400 });
  }
  const ids = clientes.filter((x): x is string => typeof x === "string" && UUID.test(x));
  if (!ids.length) return Response.json({ ok: false }, { status: 400 });
  if (typeof texto !== "string" || texto.trim().length < 3) {
    return Response.json({ ok: false, motivo: "Escribe el aviso." }, { status: 400 });
  }
  const vigencia = typeof dias === "number" && dias >= 1 && dias <= 60 ? Math.round(dias) : 7;

  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila) return Response.json({ ok: false }, { status: 404 });

  // La base decide a quién sí: ahí viven el permiso y el freno por persona.
  const guardado = await rpcServidor<{ ok: boolean; motivo?: string; enviados?: string[]; esperando?: string[]; hasta?: string }>(
    "enviar_aviso_personal",
    {
      p_negocio: fila.id,
      p_clientes: ids,
      p_texto: texto.trim(),
      p_dias: vigencia,
      p_motivo: typeof motivo === "string" ? motivo.slice(0, 40) : null,
    },
    token,
  );
  if (!guardado?.ok) {
    return Response.json({ ok: false, motivo: guardado?.motivo ?? "No pudimos mandar el aviso." }, { status: 429 });
  }

  const enviados = guardado.enviados ?? [];
  const esperando = (guardado.esperando ?? []).length;
  if (!enviados.length) {
    return Response.json({ ok: true, avisados: 0, esperando, google: "", apple: 0 });
  }

  const b = rowToBusiness(fila);
  const origin = origenDe(req);
  const hasta = new Date(guardado.hasta ?? Date.now() + vigencia * 86_400_000);
  const e = emisorApple();
  const google = walletListo();
  if (google) await asegurarClase(b, origin);

  let conGoogle = 0;
  let conApple = 0;

  for (const id of enviados) {
    const filas = await tablaServidor<Fila>(
      `clientes?id=eq.${id}&select=codigo,nombre,saldo,saldo_centavos,premios_usados,aviso`,
      token,
    );
    const c = filas?.[0];
    if (!c) continue;
    const tarjeta = {
      code: String(c.codigo),
      name: String(c.nombre ?? ""),
      stamps: Number(c.saldo ?? 0),
      saldoCentavos: Number(c.saldo_centavos ?? 0),
      premiosUsados: (c.premios_usados as number[]) ?? [],
    };

    let respGoogle = "apagado";
    if (google) {
      // Crear su tarjeta si no la tiene, y de paso dejar la lista de mensajes
      // vacía: Google guarda hasta 10 por tarjeta y los viejos ya no se ven,
      // pero ahí se quedan. Así nunca pasa de uno.
      await asegurarObjeto(b, tarjeta, origin);
      await limpiarAvisoPersonal(b, tarjeta, origin);
      const r = await mandarAvisoPersonal(b, tarjeta, texto.trim(), hasta);
      respGoogle = r.ok ? "enviado" : `error ${r.estado ?? "?"}`;
      if (r.ok) conGoogle += 1;
    }

    let apple = 0;
    if (appleListo() && e) {
      const pases = await tablaServidor<Fila>(`pases_apple?cliente_id=eq.${id}&select=dispositivo,push_token`, token);
      if (pases?.length) {
        const r = await avisarPases(
          e.passTypeId,
          pases.map((p) => ({ dispositivo: String(p.dispositivo), push: String(p.push_token) })),
        );
        apple = r.enviados;
        conApple += r.enviados;
        if (r.olvidar.length) {
          await rpcServidor("apple_depurar", { p_cliente: id, p_dispositivos: r.olvidar }, token);
        }
      }
    }

    await rpcServidor("anotar_aviso_personal", { p_cliente: id, p_google: respGoogle, p_apple: apple }, token);
    await rpcServidor("carteras_al_dia", { p_cliente: id }, token);
  }

  return Response.json({ ok: true, avisados: enviados.length, esperando, google: conGoogle, apple: conApple });
}
