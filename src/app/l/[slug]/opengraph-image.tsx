// La imagen que sale al compartir el enlace de un negocio.
//
// Se dibuja con los colores de ESE negocio, no con los de cadencia: quien
// recibe el enlace por WhatsApp debe reconocer el local, no la plataforma.
// Si el negocio no se puede leer, se cae a la ficha general en azul noche.

import { ImageResponse } from "next/og";
import { negocioPublico, queOfrece } from "@/lib/negocio-publico";
import { puntosDelLogo } from "@/components/brand/Logo";

export const alt = "Tarjeta de lealtad en cadencia";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const NOCHE = "#16233A";
const CREMA = "#F7F5F0";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const b = await negocioPublico(slug);

  const fondo = b?.brand.primary ?? NOCHE;
  const tinta = b?.brand.onPrimary ?? CREMA;
  const sello = b?.brand.accent ?? "#E39B2E";
  const titulo = b?.name ?? "cadencia";
  const bajada = b ? queOfrece(b) : "Tarjeta de lealtad en Apple y Google Wallet.";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          background: fondo,
          color: tinta,
          padding: "84px 96px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 2, opacity: 0.72, textTransform: "uppercase" }}>
          Tarjeta de lealtad
        </div>
        <div
          style={{
            display: "flex",
            fontSize: titulo.length > 22 ? 78 : 104,
            fontWeight: 700,
            letterSpacing: -3,
            lineHeight: 1.05,
            marginTop: 20,
          }}
        >
          {titulo}
        </div>
        <div style={{ display: "flex", fontSize: 38, opacity: 0.82, marginTop: 28, lineHeight: 1.3 }}>{bajada}</div>

        {/* El pie: los cinco puntos de la marca y el dominio. */}
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 56, opacity: 0.75 }}>
          <svg width="40" height="40" viewBox="0 0 100 100">
            {puntosDelLogo().map((d, i) => (
              <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.sello ? sello : tinta} />
            ))}
          </svg>
          <div style={{ display: "flex", fontSize: 30 }}>Hecho con cadencia</div>
        </div>
      </div>
    ),
    size,
  );
}
