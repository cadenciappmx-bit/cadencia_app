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
//   · Si el negocio subió su logo, ese es el sello, en todos los lugares. Nada
//     de dibujos genéricos al lado de una marca propia.

import { ImageResponse } from "next/og";
import { fuentes } from "./fuentes";
import { selloDe } from "@/lib/sellos";
import { palomaDataUri, selloDataUri } from "@/lib/sellos-figuras";
import { claridadColor, claridadMarca, mezclaColor, tieneAlfa } from "./imagen";
import { canRedeem, goalFor, mxnC, unidadPlural } from "@/lib/loyalty";
import type { Business, Customer } from "@/lib/types";

export type Tarjeta = Pick<Customer, "code" | "name" | "stamps" | "saldoCentavos">;

const AMBAR = "#E39B2E";

/** Sube de número cuando cambia el dibujo de la tira. Viaja en la dirección de
 *  la imagen de Google: sin eso, Google y la CDN se quedan con la de antes
 *  (la guardamos un día, a propósito, porque casi nunca cambia). */
export const VERSION_TIRA = 3;

const hex = (c: string | undefined, porOmision: string) =>
  /^#[0-9a-fA-F]{6}$/.test(c ?? "") ? (c as string) : porOmision;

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
  const acento = hex(b.brand?.accent, AMBAR);
  const claridadColorAcento = claridadColor(acento);
  const p = progreso(b, c);
  const esc = alto / 144;

  // Todo vive dentro de un margen holgado: si la cartera recorta la imagen
  // para que cuadre en su franja, se lleva fondo y nada más.
  const margenX = Math.round(ancho * 0.06);
  const margenY = Math.round(alto * 0.07);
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
  // El sello es, en este orden: la imagen que subió para el sello, su logo, o
  // el dibujo que eligió. Lo mismo en todos los lugares, puestos y pendientes.
  const propia = b.brand?.selloDataUrl || b.brand?.logoDataUrl || "";
  const conFondo = propia ? !tieneAlfa(propia) : false; // un JPEG trae su fondo
  // De qué color es la tinta del logo: un logo blanco sobre un círculo blanco
  // desaparece, y eso es justo lo que pasaba.
  const claridad = propia ? claridadMarca(propia) ?? 0.3 : 0.3;
  const tintaClara = claridad > 0.6;
  const fondoPuesto = propia
    ? tintaClara
      ? mezclaColor(marca, "#000000", 0.22) // logo claro: moneda oscura
      : tinta //                               logo oscuro: moneda clara
    : tinta;
  const fondoPendiente = propia && tintaClara ? "transparent" : conAlfa(tinta, 0.2);
  const dibujo = selloDataUri(selloDe(b), marca);
  const dibujoTenue = selloDataUri(selloDe(b), conAlfa(tinta, 0.55));
  const paloma = palomaDataUri(claridadColorAcento > 0.55 ? marca : "#FFFFFF");

  const lugar = (i: number) => {
    const puesto = i < Math.min(p.valor, p.meta);
    const insignia = Math.round(diam * 0.3);
    const aro = Math.max(1, Math.round(2 * esc));
    return (
      <div key={i} style={{ display: "flex", position: "relative", width: diam, height: diam }}>
        <div
          style={{
            width: diam, height: diam, borderRadius: diam, display: "flex",
            alignItems: "center", justifyContent: "center", overflow: "hidden",
            // Puesto: moneda sólida, con aro del color de acento si el logo es
            // claro. Pendiente: hueco, con un aro discreto. La imagen es la
            // misma en los dos; cambia cuánto se ve.
            background: puesto ? fondoPuesto : fondoPendiente,
            border: puesto
              ? tintaClara && propia
                ? `${aro}px solid ${acento}`
                : "none"
              : `${aro}px solid ${conAlfa(tinta, 0.34)}`,
            opacity: puesto ? 1 : 0.5,
          }}
        >
          {propia ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={propia}
              width={conFondo ? diam : Math.round(diam * 0.68)}
              height={conFondo ? diam : Math.round(diam * 0.68)}
              style={{ objectFit: conFondo ? "cover" : "contain" }}
              alt=""
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={puesto ? dibujo : dibujoTenue} width={Math.round(diam * 0.56)} height={Math.round(diam * 0.56)} alt="" />
          )}
        </div>
        {puesto && diam >= Math.round(30 * esc) && (
          <div
            style={{
              position: "absolute", right: 0, bottom: 0,
              width: insignia, height: insignia, borderRadius: insignia,
              display: "flex", alignItems: "center", justifyContent: "center",
              background: acento,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={paloma} width={Math.round(insignia * 0.64)} height={Math.round(insignia * 0.64)} alt="" />
          </div>
        )}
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
        // El mismo fondo del pase: así no se ve un bloque pegado encima, sino
        // una parte más de la tarjeta.
        background: marca, padding: `${margenY}px ${margenX}px`,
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
                  height: "100%", background: acento, borderRadius: 999,
                }}
              />
            </div>
          </div>
        )}
        <div style={{ display: "flex", fontSize: pieTam, fontWeight: 700, color: p.listo ? acento : conAlfa(tinta, 0.88) }}>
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
