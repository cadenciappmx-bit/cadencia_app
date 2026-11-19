// La tira de progreso del pase: la franja con los sellos que va arriba de la
// tarjeta, en Apple (strip.png) y en Google (heroImage).
//
// Es una imagen porque las carteras no dejan dibujar: solo aceptan campos de
// texto y PNG. Por eso se arma aquí, con el color y el sello de cada negocio,
// y se vuelve a generar cada vez que cambia el saldo.
//
// Dos cosas que se ven feas si se olvidan:
//   · Cada cartera reserva una franja con su propia proporción, y si la imagen
//     no cuadra, la estira y la recorta. Por eso aquí no hay panel con bordes
//     ni esquinas: el fondo va a sangre, los sellos quedan bien adentro, y un
//     recorte de la cartera no se lleva nada.
//   · La franja es ancha y baja: los sellos en una sola fila salen más grandes
//     que repartidos en dos. Solo de nueve en adelante se parten en dos filas.

import { ImageResponse } from "next/og";
import { fuentes } from "./fuentes";
import { selloDe } from "@/lib/sellos";
import { regaloDataUri, selloDataUri } from "@/lib/sellos-figuras";
import { canRedeem, goalFor, mxnC, unidadPlural } from "@/lib/loyalty";
import type { Business, Customer } from "@/lib/types";

export type Tarjeta = Pick<Customer, "code" | "name" | "stamps" | "saldoCentavos">;

const AMBAR = "#E39B2E";

/** Sube de número cuando cambia el dibujo de la tira. Viaja en la dirección de
 *  la imagen de Google: sin eso, Google y la CDN se quedan con la de antes
 *  (la guardamos un día, a propósito, porque casi nunca cambia). */
export const VERSION_TIRA = 2;

const hex = (c: string | undefined, porOmision: string) =>
  /^#[0-9a-fA-F]{6}$/.test(c ?? "") ? (c as string) : porOmision;

/** Dos colores mezclados, para el fondo de la franja: apenas más clara que el
 *  pase, sin bordes ni esquinas que la cartera pueda recortar. */
function mezcla(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const c = (d: number) => {
    const v = Math.round((((x >> d) & 255) * (1 - t)) + (((y >> d) & 255) * t));
    return v.toString(16).padStart(2, "0");
  };
  return `#${c(16)}${c(8)}${c(0)}`;
}

/** El mismo color con transparencia, para los sellos que faltan. */
function conAlfa(color: string, a: number): string {
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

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
        : `Te falta${faltan === 1 ? "" : "n"} ${faltan} ${faltan === 1 ? L.unidad : unidadPlural(L.unidad)} para tu recompensa`;

  return { meta, listo, valor, faltan, contador, etiqueta, pie, conSellos: !esCash && !esPuntos && meta > 0 && meta <= 10 };
}

/** El dibujo de la tira. `alto` manda: todo se mide a partir de él. */
export function tiraNodo(b: Business, c: Tarjeta, ancho: number, alto: number) {
  const marca = hex(b.brand?.primary, "#16233A");
  const tinta = hex(b.brand?.onPrimary, "#FFFFFF");
  const p = progreso(b, c);
  const esc = alto / 144;

  // Todo vive dentro de un margen holgado: si la cartera recorta la imagen
  // para que cuadre en su franja, se lleva fondo y nada más.
  const margenX = Math.round(ancho * 0.07);
  const margenY = Math.round(alto * 0.1);
  const hueco = ancho - margenX * 2;
  const pieTam = Math.round(15 * esc);
  const respiro = Math.round(8 * esc);
  const libre = alto - margenY * 2 - pieTam - respiro;

  const filas = p.meta <= 8 ? 1 : 2;
  const columnas = Math.ceil(p.meta / filas);
  const claro = Math.round(11 * esc);
  const diam = Math.max(
    Math.round(18 * esc),
    Math.min(
      Math.floor((hueco - (columnas - 1) * claro) / columnas),
      Math.floor((libre - (filas - 1) * claro) / filas),
      Math.round(66 * esc),
    ),
  );
  const dibujo = selloDataUri(selloDe(b), marca);
  const dibujoTenue = selloDataUri(selloDe(b), conAlfa(tinta, 0.5));
  const selloImg = b.brand?.selloDataUrl;

  const lugar = (i: number) => {
    const puesto = i < Math.min(p.valor, p.meta);
    const premio = i === p.meta - 1;
    const base = {
      width: diam, height: diam, borderRadius: diam, display: "flex",
      alignItems: "center", justifyContent: "center",
    } as const;
    if (premio) {
      return (
        <div
          key={i}
          style={{
            ...base,
            background: puesto ? AMBAR : "transparent",
            border: `${Math.max(2, Math.round(3 * esc))}px solid ${AMBAR}`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={regaloDataUri(puesto ? marca : AMBAR)} width={Math.round(diam * 0.5)} height={Math.round(diam * 0.5)} alt="" />
        </div>
      );
    }
    return (
      <div
        key={i}
        style={{
          ...base,
          background: puesto ? tinta : conAlfa(tinta, 0.12),
          ...(puesto ? {} : { border: `${Math.max(1, Math.round(2 * esc))}px solid ${conAlfa(tinta, 0.3)}` }),
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={puesto ? selloImg || dibujo : dibujoTenue}
          width={Math.round(diam * 0.54)}
          height={Math.round(diam * 0.54)}
          alt=""
        />
      </div>
    );
  };

  const porFila = Array.from({ length: filas }, (_, f) =>
    Array.from({ length: p.meta }, (_, i) => i).slice(f * columnas, (f + 1) * columnas),
  );

  return (
    <div
      style={{
        width: "100%", height: "100%", display: "flex", fontFamily: "Inter",
        // Una franja apenas más clara que el pase: se ve como parte de él.
        background: mezcla(marca, tinta, 0.09), padding: `${margenY}px ${margenX}px`,
      }}
    >
      <div
        style={{
          flex: 1, display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", gap: respiro,
        }}
      >
        {p.conSellos ? (
          <div style={{ display: "flex", flexDirection: "column", gap: claro }}>
            {porFila.map((fila, f) => (
              <div key={f} style={{ display: "flex", gap: claro, justifyContent: "center" }}>
                {fila.map(lugar)}
              </div>
            ))}
          </div>
        ) : (
          // Puntos y cashback no se cuentan de a uno: una barra que se llena.
          <div style={{ display: "flex", flexDirection: "column", width: hueco, gap: Math.round(9 * esc) }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
              <span style={{ fontSize: Math.round(34 * esc), fontWeight: 700, color: tinta }}>{p.contador}</span>
              <span style={{ fontSize: pieTam, color: conAlfa(tinta, 0.7) }}>
                {p.meta > 0 ? `de ${b.loyalty.mecanica === "cashback" ? mxnC(p.meta) : p.meta}` : ""}
              </span>
            </div>
            <div style={{ display: "flex", height: Math.round(13 * esc), borderRadius: 999, background: conAlfa(tinta, 0.18), overflow: "hidden" }}>
              <div
                style={{
                  width: `${Math.round((p.meta > 0 ? Math.min(1, p.valor / p.meta) : 1) * 100)}%`,
                  height: "100%", background: AMBAR, borderRadius: 999,
                }}
              />
            </div>
          </div>
        )}
        <div style={{ display: "flex", fontSize: pieTam, fontWeight: 700, color: p.listo ? AMBAR : conAlfa(tinta, 0.85) }}>
          {p.pie}
        </div>
      </div>
    </div>
  );
}

export async function tiraPng(b: Business, c: Tarjeta, ancho: number, alto: number): Promise<Buffer> {
  const r = new ImageResponse(tiraNodo(b, c, ancho, alto), { width: ancho, height: alto, fonts: await fuentes() });
  return Buffer.from(await r.arrayBuffer());
}
