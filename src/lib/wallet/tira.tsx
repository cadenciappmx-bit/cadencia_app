// La tira de progreso del pase: la franja con los sellos que va arriba de la
// tarjeta, en Apple (strip.png) y en Google (heroImage).
//
// Es una imagen porque las carteras no dejan dibujar: solo aceptan campos de
// texto y PNG. Por eso se arma aquí, con el color y el sello de cada negocio,
// y se vuelve a generar cada vez que cambia el saldo.

import { ImageResponse } from "next/og";
import { fuentes } from "./fuentes";
import { selloDe } from "@/lib/sellos";
import { selloDataUri } from "@/lib/sellos-figuras";
import { canRedeem, goalFor, mxnC, unidadPlural } from "@/lib/loyalty";
import type { Business, Customer } from "@/lib/types";

export type Tarjeta = Pick<Customer, "code" | "name" | "stamps" | "saldoCentavos">;

const PANEL = "#F3F5F7"; // el panel claro sobre el que van los sellos
const TENUE = "#C9D1D9"; // los sellos que faltan

const hex = (c: string | undefined, porOmision: string) =>
  /^#[0-9a-fA-F]{6}$/.test(c ?? "") ? (c as string) : porOmision;

/** Cuántos sellos lleva, cuántos faltan y qué decir debajo. */
export function progreso(b: Business, c: Tarjeta) {
  const L = b.loyalty;
  const meta = goalFor(L);
  const listo = canRedeem(b, c);
  const esCash = L.mecanica === "cashback";
  const esPuntos = L.mecanica === "puntos";
  const valor = esCash ? c.saldoCentavos ?? 0 : c.stamps;
  const faltan = Math.max(0, meta - valor);

  const contador = esCash
    ? mxnC(valor)
    : esPuntos && L.canje === "descuento"
      ? `${valor}`
      : `${Math.min(valor, meta)}/${meta}`;

  // Con mayúscula inicial: Google la muestra tal cual y Apple la pone en
  // versales; "visitas" en minúscula se veía descuidado.
  const cruda = esCash ? "Saldo" : esPuntos ? "Puntos" : unidadPlural(L.unidad);
  const etiqueta = cruda.charAt(0).toUpperCase() + cruda.slice(1);

  const pie = listo
    ? "Recompensa disponible"
    : esCash
      ? `Te faltan ${mxnC(faltan)} para usarlo`
      : esPuntos
        ? `Te faltan ${faltan} ${faltan === 1 ? "punto" : "puntos"}`
        : `Te falta${faltan === 1 ? "" : "n"} ${faltan} ${faltan === 1 ? L.unidad : unidadPlural(L.unidad)}`;

  return { meta, listo, valor, faltan, contador, etiqueta, pie, conSellos: !esCash && !esPuntos && meta > 0 && meta <= 10 };
}

/** El dibujo de la tira. `alto` manda: todo se mide a partir de él. */
export function tiraNodo(b: Business, c: Tarjeta, ancho: number, alto: number) {
  const marca = hex(b.brand?.primary, "#16233A");
  const tinta = hex(b.brand?.onPrimary, "#FFFFFF");
  const p = progreso(b, c);
  const esc = alto / 144;

  const orilla = Math.round(10 * esc);
  const radio = Math.round(18 * esc);
  const pieTam = Math.round(15 * esc);

  // Los círculos se miden para que quepan todos en el ancho disponible.
  const hueco = ancho - orilla * 2 - Math.round(22 * esc);
  const n = p.conSellos ? p.meta : 0;
  const paso = n > 0 ? hueco / n : 0;
  const diam = Math.max(16, Math.min(Math.round(52 * esc), Math.round(paso * 0.82)));
  const selloImg = b.brand?.selloDataUrl;
  const dibujo = selloDataUri(selloDe(b), tinta);

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: marca, padding: orilla, fontFamily: "Inter" }}>
      <div
        style={{
          flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          background: PANEL, borderRadius: radio, gap: Math.round(10 * esc),
        }}
      >
        {p.conSellos ? (
          <div style={{ display: "flex", gap: Math.round(paso - diam), alignItems: "center" }}>
            {Array.from({ length: n }, (_, i) => {
              const puesto = i < Math.min(p.valor, p.meta);
              return (
                <div
                  key={i}
                  style={{
                    width: diam, height: diam, borderRadius: diam, display: "flex",
                    alignItems: "center", justifyContent: "center",
                    background: puesto ? marca : TENUE,
                    color: puesto ? tinta : "#7A8694",
                    fontSize: Math.round(diam * 0.42), fontWeight: 700,
                  }}
                >
                  {puesto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={selloImg || dibujo} width={Math.round(diam * 0.6)} height={Math.round(diam * 0.6)} alt="" />
                  ) : (
                    String(i + 1)
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          // Puntos y cashback no se cuentan de a uno: una barra que se llena.
          <div style={{ display: "flex", flexDirection: "column", width: hueco, gap: Math.round(8 * esc) }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
              <span style={{ fontSize: Math.round(30 * esc), fontWeight: 700, color: marca }}>{p.contador}</span>
              <span style={{ fontSize: pieTam, color: "#6B7683" }}>
                {p.meta > 0 ? `de ${b.loyalty.mecanica === "cashback" ? mxnC(p.meta) : p.meta}` : ""}
              </span>
            </div>
            <div style={{ display: "flex", height: Math.round(12 * esc), borderRadius: 999, background: TENUE, overflow: "hidden" }}>
              <div
                style={{
                  width: `${Math.round((p.meta > 0 ? Math.min(1, p.valor / p.meta) : 1) * 100)}%`,
                  height: "100%", background: marca, borderRadius: 999,
                }}
              />
            </div>
          </div>
        )}
        <div style={{ display: "flex", fontSize: pieTam, fontWeight: 700, color: marca }}>{p.pie}</div>
      </div>
    </div>
  );
}

export async function tiraPng(b: Business, c: Tarjeta, ancho: number, alto: number): Promise<Buffer> {
  const r = new ImageResponse(tiraNodo(b, c, ancho, alto), { width: ancho, height: alto, fonts: await fuentes() });
  return Buffer.from(await r.arrayBuffer());
}
