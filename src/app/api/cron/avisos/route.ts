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
import { actualizarSaldo, asegurarClase, limpiarAvisos, walletListo } from "@/lib/wallet/google";
import { emisorApple } from "@/lib/wallet/apple";
import { appleListo, origenDe } from "@/lib/wallet/apple-pase";
import { avisarPases } from "@/lib/wallet/apple-push";

export const runtime = "nodejs";

// Esta corrida puede tocar hasta 50 tarjetas, y cada una son varias idas y
// vueltas: Supabase, Google y Apple. Sin esto se queda en el tiempo de
// siempre (10-15 s) y se corta a la mitad en cuanto haya clientes de verdad.
export const maxDuration = 60;

interface Vencido {
  id: string;
  slug: string;
  texto: string;
}

interface Pendiente {
  cliente_id: string;
  slug: string;
  codigo: string;
  nombre: string;
  saldo: number;
  saldo_centavos: number;
  premios_usados: number[] | null;
  /** Si lo que cambió fue el negocio (color, logo, premio) y no el saldo. */
  negocio_cambio: boolean | null;
  /** Si esta tarjeta viene porque se le venció la promo y hay que apagarla. */
  aviso_vencido: boolean | null;
}

/** Las tarjetas que cambiaron y cuya cartera no se enteró.
 *
 *  Esta es la red de seguridad: no importa quién movió el saldo ni desde
 *  dónde. El caso que no cubre ninguna otra cosa es el vencimiento de saldos,
 *  que corre de madrugada dentro de la base, donde no hay navegador que avise.
 */
async function ponerTarjetasAlDia(clave: string, origin: string) {
  const pendientes = await rpcServidor<Pendiente[]>("tarjetas_pendientes", { p_clave: clave, p_cuantas: 50 });
  if (!pendientes?.length) return { tarjetas: 0 };

  const e = emisorApple();
  let hechas = 0;
  const negocios = new Map<string, ReturnType<typeof rowToBusiness> | null>();
  // El color, el logo y el premio viven en el *programa* de Google, no en la
  // tarjeta de cada quien. Si lo que cambió fue el negocio, hay que tocar el
  // programa una vez; poner al día las tarjetas una por una no lo cambiaría.
  const programasAlDia = new Set<string>();

  for (const p of pendientes) {
    if (!negocios.has(p.slug)) {
      const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: p.slug });
      negocios.set(p.slug, fila ? rowToBusiness(fila) : null);
    }
    const b = negocios.get(p.slug);
    if (!b) continue;

    if (p.negocio_cambio && walletListo() && !programasAlDia.has(p.slug)) {
      programasAlDia.add(p.slug);
      await asegurarClase(b, origin);
    }

    // Una promo vencida se apaga *antes* de tocarle la puerta al teléfono.
    //
    // Si se apagara después, entre una cosa y la otra pasan un par de segundos
    // y los teléfonos contestan en ese rato: llegan, la promo todavía está
    // puesta, la fecha del pase no se ha movido, les contestamos 304 "no
    // cambió nada" y se quedan con la promo vencida hasta la hora siguiente.
    const apagarPrimero = Boolean(p.aviso_vencido);
    if (apagarPrimero) await rpcServidor("carteras_al_dia", { p_cliente: p.cliente_id, p_clave: clave });

    const tarjeta = {
      code: p.codigo,
      name: p.nombre ?? "",
      stamps: Number(p.saldo ?? 0),
      saldoCentavos: Number(p.saldo_centavos ?? 0),
      premiosUsados: p.premios_usados ?? [],
    };

    if (walletListo()) await actualizarSaldo(b, tarjeta, origin);

    if (appleListo() && e) {
      const pases = await rpcServidor<{ dispositivo: string; push_token: string }[]>("pases_del_cliente", {
        p_clave: clave,
        p_cliente: p.cliente_id,
      });
      if (pases?.length) {
        const r = await avisarPases(e.passTypeId, pases.map((x) => ({ dispositivo: x.dispositivo, push: x.push_token })));
        if (r.olvidar.length) await rpcServidor("apple_olvidar", { p_clave: clave, p_dispositivos: r.olvidar });
      }
    }

    // Las demás se marcan al final, cuando ya se avisó: si el aviso falla, la
    // tarjeta sigue pendiente y se vuelve a intentar a la hora siguiente.
    if (!apagarPrimero) await rpcServidor("carteras_al_dia", { p_cliente: p.cliente_id, p_clave: clave });
    hechas += 1;
  }
  return { tarjetas: hechas };
}

export async function POST(req: Request) {
  // La llave no se guarda aquí: viene en la llamada y la base la valida.
  const clave = req.headers.get("x-cadencia-cron") ?? "";
  if (!clave) return Response.json({ ok: false }, { status: 401 });

  const pendientes = await rpcServidor<Vencido[]>("avisos_vencidos", { p_clave: clave });
  if (!pendientes) return Response.json({ ok: false }, { status: 401 });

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
        // Los teléfonos que Apple dice que ya no existen se borran: si no, se
        // les toca la puerta cada hora para siempre.
        if (r.olvidar.length) await rpcServidor("apple_olvidar", { p_clave: clave, p_dispositivos: r.olvidar });
        fallo = r.enviados === 0 && pases.length > r.olvidar.length;
        if (r.errores.length) console.warn("[cron/avisos]", v.slug, r.errores.join(" · "));
      }
    }

    // Si no se le pudo avisar a ningún iPhone, se desmarca y se vuelve a
    // intentar a la hora siguiente. Mejor insistir que dejarlo pegado.
    if (fallo) await rpcServidor("limpiar_aviso_vencido", { p_clave: clave, p_negocio: v.id, p_listo: false });

    hechos.push({ negocio: v.slug, google, apple: String(apple), reintenta: String(fallo) });
  }

  const alDia = await ponerTarjetasAlDia(clave, origin);

  return Response.json({ ok: true, limpiados: hechos.length, detalle: hechos, ...alDia });
}
