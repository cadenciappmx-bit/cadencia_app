// Logo del negocio en PNG, para Google Wallet (que necesita una dirección
// pública, no una imagen pegada dentro del pase).
//
// Sigue las mismas reglas que el pase de Apple y la tarjeta de la página: el
// logo entra entero, nunca recortado, y solo lleva una placa detrás si fuera a
// perderse con el color de la marca.

import { ImageResponse } from "next/og";
import { rpcServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";
import { claridadMarca } from "@/lib/wallet/imagen";
import { fuentes } from "@/lib/wallet/fuentes";
import { hexValido, marcaPreferida, placaDeLogo } from "@/lib/color";

export const runtime = "nodejs";
const LADO = 512;

export async function GET(_req: Request, ctx: RouteContext<"/api/logo/[slug]">) {
  const { slug } = await ctx.params;
  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila) return new Response("No encontramos este local.", { status: 404 });
  const b = rowToBusiness(fila);
  const fondo = hexValido(b.brand?.primary, "#16233A");
  const tinta = hexValido(b.brand?.onPrimary, "#FFFFFF");
  const iniciales = (b.brand?.logoText || b.name || "?").slice(0, 3).toUpperCase();

  const logo = marcaPreferida(b.brand?.logoDataUrl, b.brand?.selloDataUrl);
  const placa = logo ? placaDeLogo(claridadMarca(logo), fondo) : "";
  const hueco = Math.round(LADO * 0.12);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
          background: placa || fondo, color: tinta, fontFamily: "Inter",
          fontSize: iniciales.length > 2 ? 170 : 220, fontWeight: 700, letterSpacing: "-0.02em",
          padding: logo ? hueco : 0,
        }}
      >
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} width={LADO - hueco * 2} height={LADO - hueco * 2} style={{ objectFit: "contain" }} alt="" />
        ) : (
          iniciales
        )}
      </div>
    ),
    {
      width: LADO,
      height: LADO,
      fonts: await fuentes(),
      headers: { "cache-control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}
