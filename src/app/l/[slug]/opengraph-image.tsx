// La imagen que sale al compartir el enlace de un negocio.
//
// Se dibuja con el logo y los colores de ESE negocio, no con los de cadencia:
// quien recibe el enlace por WhatsApp debe reconocer el local, no la
// plataforma. Si el negocio no se puede leer, se cae a la ficha general.
//
// Reusa lo que ya resuelve el logo del pase (`/api/logo/[slug]`): qué imagen
// preferir entre el logo y el sello, y si hace falta una placa detrás para
// que no se pierda contra el color de la marca. Sin logo, las iniciales.

import { ImageResponse } from "next/og";
import { negocioPublico, queOfrece } from "@/lib/negocio-publico";
import { puntosDelLogo } from "@/components/brand/Logo";
import { claridadMarca } from "@/lib/wallet/imagen";
import { fuentes } from "@/lib/wallet/fuentes";
import { hexValido, marcaPreferida, mezclaColor, placaDeLogo } from "@/lib/color";

export const alt = "Tarjeta de lealtad en cadencia";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// La caja del logo va apaisada: muchos logos de negocio son más anchos que
// altos y en un cuadrado quedaban diminutos. Los cuadrados se centran igual.
const ANCHO_LOGO = 250;
const ALTO_LOGO = 200;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const b = await negocioPublico(slug);

  const fondo = hexValido(b?.brand?.primary, "#16233A");
  const tinta = hexValido(b?.brand?.onPrimary, "#F7F5F0");
  const sello = hexValido(b?.brand?.accent, "#E39B2E");
  const titulo = b?.name ?? "cadencia";
  const bajada = b ? queOfrece(b) : "Tarjeta de lealtad en Apple y Google Wallet.";

  const logo = b ? marcaPreferida(b.brand?.logoDataUrl, b.brand?.selloDataUrl) : "";
  const placa = logo ? placaDeLogo(claridadMarca(logo), fondo) : "";
  const iniciales = ((b?.brand?.logoText || b?.name || "").slice(0, 3)).toUpperCase();
  const simbolo = (lado: number) => (
    <svg width={lado} height={lado} viewBox="0 0 100 100">
      {puntosDelLogo().map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.sello ? sello : tinta} />
      ))}
    </svg>
  );
  const hueco = Math.round(ALTO_LOGO * 0.11);
  // Cuando el logo no necesita placa igual hace falta un recuadro que lo
  // sostenga; si no, en una marca de fondo claro el logo queda flotando. Una
  // pizca de la tinta sobre el fondo funciona en marcas claras y oscuras.
  const recuadro = placa || mezclaColor(fondo, tinta, 0.08);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 56,
          background: fondo,
          color: tinta,
          padding: "0 92px",
          fontFamily: "Inter",
        }}
      >
        {/* El logo del negocio, entero y nunca recortado. */}
        <div
          style={{
            width: ANCHO_LOGO,
            height: ALTO_LOGO,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 36,
            background: recuadro,
            color: tinta,
            fontSize: iniciales.length > 2 ? 62 : 80,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            padding: logo ? hueco : 0,
          }}
        >
          {logo ? (
            <img
              src={logo}
              width={ANCHO_LOGO - hueco * 2}
              height={ALTO_LOGO - hueco * 2}
              style={{ objectFit: "contain" }}
              alt=""
            />
          ) : iniciales ? (
            iniciales
          ) : (
            simbolo(96)
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 27, letterSpacing: 3, opacity: 0.7 }}>TARJETA DE LEALTAD</div>
          <div
            style={{
              display: "flex",
              fontSize: titulo.length > 20 ? 72 : 92,
              fontWeight: 700,
              letterSpacing: -2,
              lineHeight: 1.06,
              marginTop: 16,
            }}
          >
            {titulo}
          </div>
          <div style={{ display: "flex", fontSize: 35, opacity: 0.82, marginTop: 22, lineHeight: 1.3 }}>{bajada}</div>
          {b && (
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 40, opacity: 0.7 }}>
              {simbolo(34)}
              <div style={{ display: "flex", fontSize: 27 }}>Hecho con cadencia</div>
            </div>
          )}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: await fuentes(),
      headers: { "cache-control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}
