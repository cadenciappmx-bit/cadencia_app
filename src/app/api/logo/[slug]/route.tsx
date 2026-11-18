// Logo del negocio en PNG, para el pase de Google Wallet (que necesita una
// dirección pública, no una imagen pegada dentro de la app).

import { ImageResponse } from "next/og";
import { rpcServidor } from "@/lib/supabase/servidor";
import { rowToBusiness, type Fila } from "@/lib/fila";

export const runtime = "nodejs";
const LADO = 512;

export async function GET(_req: Request, ctx: RouteContext<"/api/logo/[slug]">) {
  const { slug } = await ctx.params;
  const fila = await rpcServidor<Fila>("pagina_publica", { p_slug: slug });
  if (!fila) return new Response("No encontramos este local.", { status: 404 });
  const b = rowToBusiness(fila);
  const fondo = /^#[0-9a-fA-F]{6}$/.test(b.brand?.primary ?? "") ? b.brand.primary : "#16233A";
  const tinta = /^#[0-9a-fA-F]{6}$/.test(b.brand?.onPrimary ?? "") ? b.brand.onPrimary : "#FFFFFF";
  const iniciales = (b.brand?.logoText || b.name || "?").slice(0, 3).toUpperCase();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
          background: fondo, color: tinta, fontSize: iniciales.length > 2 ? 170 : 220, fontWeight: 700,
          letterSpacing: "-0.02em",
        }}
      >
        {b.brand?.logoDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.brand.logoDataUrl} width={LADO} height={LADO} style={{ objectFit: "cover" }} alt="" />
        ) : (
          iniciales
        )}
      </div>
    ),
    { width: LADO, height: LADO, headers: { "cache-control": "public, max-age=3600, s-maxage=86400" } },
  );
}
