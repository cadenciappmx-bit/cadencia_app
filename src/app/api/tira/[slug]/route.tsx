// La tira de progreso como imagen pública, para Google Wallet.
//
// Google no acepta imágenes pegadas dentro del pase: va a buscarlas a una
// dirección. Por eso el saldo viaja en la dirección misma (`n` sellos o `c`
// centavos): así, cuando cambia, cambia la dirección y Google trae la nueva.
// No hay nada privado aquí: es el dibujo del programa con un número.

import { rpcServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { tiraPng } from "@/lib/wallet/tira";

export const runtime = "nodejs";

export const ANCHO = 1032;
export const ALTO = 336;

const entero = (v: string | null, tope: number) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), tope) : 0;
};

export async function GET(req: Request, ctx: RouteContext<"/api/tira/[slug]">) {
  const { slug } = await ctx.params;
  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila) return new Response("No encontramos este local.", { status: 404 });

  const sp = new URL(req.url).searchParams;
  const png = await tiraPng(
    rowToBusiness(fila),
    { code: "", name: "", stamps: entero(sp.get("n"), 9999), saldoCentavos: entero(sp.get("c"), 99_999_999) },
    ANCHO,
    ALTO,
  );
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=86400, immutable" },
  });
}
