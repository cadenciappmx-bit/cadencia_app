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
import { palomaDataUri, regaloDataUri, selloDataUri } from "@/lib/sellos-figuras";
import { premioDataUri, premioDe } from "@/lib/premios-figuras";
import { franjaDe } from "@/lib/franja";
import { claridadMarca, tieneAlfa } from "./imagen";
import { conAlfa, hexValido } from "@/lib/color";
import { columnasSello, pintaSello } from "@/lib/sello-estilo";
import { canRedeem, goalFor, mxnC, premioPendiente, premiosDe, siguientePremio, unidadPlural } from "@/lib/loyalty";
import type { Business, Customer } from "@/lib/types";

export type Tarjeta = Pick<Customer, "code" | "name" | "stamps" | "saldoCentavos" | "premiosUsados" | "aviso">;

const AMBAR = "#E39B2E";

/** Sube de número cuando cambia alguna imagen del pase (la tira o el logo).
 *  Viaja en la dirección de las imágenes de Google: sin eso, Google y la CDN
 *  se quedan con las de antes (las guardamos un día, a propósito, porque casi
 *  nunca cambian). */
export const VERSION_TIRA = 8;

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

  // Qué decir abajo. Con premios en el camino, lo que importa es el más
  // cercano: el que ya se ganó y no le han dado, o el que sigue.
  const debido = premioPendiente(b, c);
  const proximo = siguientePremio(b, c);
  const cuantoFalta = (n: number, que: string) =>
    `Te falta${n === 1 ? "" : "n"} ${n} ${n === 1 ? L.unidad : unidadPlural(L.unidad)} para ${que}`;
  const pie = debido
    ? `Te ganaste: ${debido.que}`
    : listo
      ? "Premio disponible"
      : esCash
        ? `Te faltan ${mxnC(faltan)} para usarlo`
        : esPuntos
          ? `Te faltan ${faltan} ${faltan === 1 ? "punto" : "puntos"}`
          : proximo
            ? cuantoFalta(proximo.faltan, proximo.que)
            : cuantoFalta(faltan, "tu recompensa");

  // Y el segundo renglón, para las tarjetas que tienen premios en el camino.
  //
  // El de arriba solo puede hablar de una cosa, y con tres premios en el
  // camino eso deja fuera casi todo. Este dice lo que faltó por decir, y en
  // chico, para que no le pelee al de arriba:
  //
  //   · si tiene un premio ganado y sin recoger, el de arriba se queda
  //     pegado en él —puede quedarse nueve lavados—, así que aquí va el
  //     siguiente del camino, o el premio grande cuando ya no hay otro;
  //   · si va rumbo a un premio del camino, aquí va el premio grande, que si
  //     no desaparece de la vista;
  //   · y nada cuando el de arriba ya habla del premio grande, porque
  //     repetirlo no dice nada nuevo.
  const alFinal = `${meta} ${unidadPlural(L.unidad)} · ${L.reward}`;
  let pieExtra = "";
  if (premiosDe(L).length > 0) {
    if (debido) {
      pieExtra = listo
        ? "Premio disponible"
        : proximo && proximo.en < meta
          ? cuantoFalta(proximo.faltan, proximo.que)
          : alFinal;
    } else if (proximo && proximo.en < meta) {
      pieExtra = alFinal;
    }
  }

  return { meta, listo: listo || Boolean(debido), valor, faltan, contador, etiqueta, pie, pieExtra, conSellos: !esCash && !esPuntos && meta > 0 && meta <= 10 };
}

/** El dibujo de la tira. `alto` manda: todo se mide a partir de él. */
export function tiraNodo(b: Business, c: Tarjeta, ancho: number, alto: number) {
  const marca = hexValido(b.brand?.primary, "#16233A");
  const tinta = hexValido(b.brand?.onPrimary, "#FFFFFF");
  const acento = hexValido(b.brand?.accent, AMBAR);
  const p = progreso(b, c);
  const esc = alto / 144;

  // Todo vive dentro de un margen holgado: si la cartera recorta la imagen
  // para que cuadre en su franja, se lleva fondo y nada más.
  const margenX = Math.round(ancho * 0.06);
  const margenY = Math.round(alto * 0.07);
  const hueco = ancho - margenX * 2;
  const pieTam = Math.round(15 * esc);
  const respiro = Math.round(8 * esc);
  // El renglón chico, cuando lo hay, le quita su alto a los sellos. Mejor
  // monedas un pelo más chicas que un texto cortado.
  const extraTam = Math.round(12 * esc);
  const altoExtra = p.pieExtra ? extraTam + Math.round(3 * esc) : 0;
  const libre = alto - margenY * 2 - pieTam - respiro - altoExtra;

  const columnas = columnasSello(p.meta, true);
  const filas = Math.ceil(p.meta / columnas);
  const claro = Math.round(11 * esc);
  const diam = Math.max(
    Math.round(18 * esc),
    Math.min(
      Math.floor((hueco - (columnas - 1) * claro) / columnas),
      Math.floor((libre - (filas - 1) * claro) / filas),
      Math.round(66 * esc),
    ),
  );
  // El sello es la imagen que el negocio subió *para el sello*. Y si no subió
  // ninguna, el dibujo que eligió —no su logo—. Antes caía al logo, y por eso
  // alguien que elegía la taza o la huella seguía viendo su logotipo en la
  // cartera y no entendía por qué.
  const propia = b.brand?.selloDataUrl || "";
  const conFondo = propia ? !tieneAlfa(propia) : false; // un JPEG trae su fondo
  // Las mismas reglas que la tarjeta de la página y la vista previa: el fondo
  // del sello depende de qué tan clara sea la tinta del logo.
  const pinta = pintaSello({
    marca, tinta, acento,
    conImagen: Boolean(propia),
    fondoElegido: b.brand?.selloFondo,
    claridad: propia ? claridadMarca(propia) : null,
  });
  const dibujo = selloDataUri(selloDe(b), marca);
  const dibujoTenue = selloDataUri(selloDe(b), pinta.dibujoPendiente);
  const paloma = palomaDataUri(pinta.insigniaTinta);

  // Los premios del camino se marcan con un regalo en su lugar: ahí sabe el
  // cliente que al llegar a esa visita le toca algo.
  const premios = premiosDe(b.loyalty);
  const dados = c.premiosUsados ?? [];

  // Y cuando en vez de monedas hay barra, el regalo va encima de ella, en el
  // punto que le toca. `enLaBarra` centra el dibujo en ese punto sin dejar que
  // se salga por ninguna de las dos orillas.
  const regaloTam = Math.round(17 * esc);
  const enLaBarra = (en: number) =>
    Math.max(0, Math.min(hueco - regaloTam, Math.round((en / p.meta) * hueco) - Math.round(regaloTam / 2)));

  // La última casilla no es un sello más: es el premio. Lleva el dibujo que
  // eligió el negocio, en contorno mientras falte y relleno cuando ya es suyo.
  const icono = premioDe(b);
  const finContorno = premioDataUri(icono, acento, false);
  const finLleno = premioDataUri(icono, pinta.dibujoPuesto, true);

  const lugar = (i: number) => {
    const puesto = i < Math.min(p.valor, p.meta);
    const fin = i === p.meta - 1;
    const premio = premios.find((x) => x.en === i + 1);
    const debido = Boolean(premio) && puesto && !dados.includes(i + 1);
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
            background: puesto ? pinta.fondoPuesto : pinta.fondoPendiente,
            // Un premio ganado y no entregado lleva aro del color de acento:
            // es lo que el negocio le debe. La casilla del premio también,
            // ganada o no: es el final del camino y se ve desde lejos.
            border: debido || (fin && !puesto)
              ? `${Math.max(2, aro + 1)}px solid ${acento}`
              : puesto
                ? pinta.aroPuesto === "none"
                  ? "none"
                  : `${aro}px solid ${pinta.aroPuesto}`
                : `${aro}px solid ${pinta.aroPendiente}`,
            opacity: puesto ? 1 : pinta.opacidadPendiente,
          }}
        >
          {fin ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={puesto ? finLleno : finContorno}
              width={Math.round(diam * 0.58)}
              height={Math.round(diam * 0.58)}
              alt=""
            />
          ) : premio ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={regaloDataUri(puesto ? pinta.dibujoPuesto : acento)}
              width={Math.round(diam * 0.56)}
              height={Math.round(diam * 0.56)}
              alt=""
            />
          ) : propia ? (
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
              background: pinta.insignia,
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

  // La imagen de fondo, si el negocio puso una. Va ya cocida: el encuadre y el
  // desenfoque los resolvió el navegador del dueño, porque aquí no hay forma
  // de desenfocar nada.
  const franja = franjaDe(b);

  return (
    <div
      style={{
        width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Inter",
        // El mismo fondo del pase: así no se ve un bloque pegado encima, sino
        // una parte más de la tarjeta.
        background: marca,
      }}
    >
      {franja && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={franja.render}
            width={ancho}
            height={alto}
            style={{ position: "absolute", top: 0, left: 0, objectFit: "cover", opacity: Math.min(1, Math.max(0, franja.opacidad)) }}
            alt=""
          />
          {/* El velo: abajo va el renglón del premio y sobre una foto se pierde. */}
          <div
            style={{
              position: "absolute", top: 0, left: 0, width: ancho, height: alto, display: "flex",
              backgroundImage: `linear-gradient(to bottom, ${conAlfa(marca, 0.08)}, ${conAlfa(marca, 0.42)})`,
            }}
          />
        </>
      )}
      <div
        style={{
          flex: 1, display: "flex", flexDirection: "column", position: "relative",
          alignItems: "center", justifyContent: "center", gap: respiro,
          padding: `${margenY}px ${margenX}px`,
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
          // Una barra que se llena. Es lo de puntos y cashback, y también lo
          // de las tarjetas de muchos sellos: pasados diez, las monedas salen
          // tan chicas que no se distinguen.
          <div style={{ display: "flex", flexDirection: "column", width: hueco, gap: Math.round(9 * esc) }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
              <span style={{ fontSize: Math.round(34 * esc), fontWeight: 700, color: tinta }}>{p.contador}</span>
              <span style={{ fontSize: pieTam, color: conAlfa(tinta, 0.7) }}>
                {p.meta > 0 ? `de ${b.loyalty.mecanica === "cashback" ? mxnC(p.meta) : p.meta}` : ""}
              </span>
            </div>
            {/* Los premios del camino, encima de la barra y en su lugar: con
                tres repartidos a lo largo, el texto solo alcanza a nombrar uno
                y el resto se volvía invisible. Así se ve de un vistazo dónde
                cae cada uno y cuáles ya pasó. El de la derecha es el grande. */}
            {premios.length > 0 && p.meta > 0 && (
              <div style={{ display: "flex", position: "relative", width: hueco, height: regaloTam }}>
                {premios.map((x) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={x.en}
                    src={regaloDataUri(p.valor >= x.en ? acento : conAlfa(tinta, 0.4))}
                    width={regaloTam}
                    height={regaloTam}
                    alt=""
                    style={{ position: "absolute", left: enLaBarra(x.en), top: 0 }}
                  />
                ))}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={premioDataUri(icono, p.valor >= p.meta ? acento : conAlfa(tinta, 0.4), p.valor >= p.meta)}
                  width={regaloTam}
                  height={regaloTam}
                  alt=""
                  style={{ position: "absolute", left: enLaBarra(p.meta), top: 0 }}
                />
              </div>
            )}
            <div style={{ display: "flex", position: "relative", height: Math.round(13 * esc), borderRadius: 999, background: conAlfa(tinta, 0.18), overflow: "hidden" }}>
              <div
                style={{
                  width: `${Math.round((p.meta > 0 ? Math.min(1, p.valor / p.meta) : 1) * 100)}%`,
                  height: "100%", background: acento, borderRadius: 999,
                }}
              />
              {/* Una muesca del color de la tarjeta donde cae cada premio: la
                  barra deja de ser un trazo largo y se vuelve tramos. */}
              {premios.map((x) => (
                <div
                  key={x.en}
                  style={{
                    position: "absolute", left: Math.round((x.en / p.meta) * hueco) - Math.round(1.5 * esc), top: 0,
                    width: Math.max(2, Math.round(3 * esc)), height: "100%", background: marca,
                  }}
                />
              ))}
            </div>
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: Math.round(3 * esc) }}>
          {/* Con una foto detrás, el renglón va sobre una placa del color de la
              tarjeta, del mismo color y sin transparencia. No es un parche:
              sobre una imagen cualquiera un texto suelto deja de leerse, y este
              es justo el que dice si el premio está listo. Así se lee igual que
              sin foto, porque el fondo del renglón es exactamente el mismo.
              Sin foto, el fondo ya es ese color y la placa no hace falta. */}
          <div
            style={{
              display: "flex", fontSize: pieTam, fontWeight: 700,
              color: p.listo ? acento : conAlfa(tinta, 0.88),
              ...(franja
                ? {
                    background: marca,
                    borderRadius: 999,
                    padding: `${Math.round(4 * esc)}px ${Math.round(12 * esc)}px`,
                  }
                : {}),
            }}
          >
            {p.pie}
          </div>
          {/* El premio grande, en chico y debajo. Sobre una foto lleva su
              propia placa, igual que el de arriba y por lo mismo. */}
          {p.pieExtra ? (
            <div
              style={{
                display: "flex", fontSize: extraTam,
                // Cuando el premio grande ya está listo, este renglón deja de
                // ser una nota al pie y pasa a ser la noticia: toma el color
                // de acento, como el de arriba cuando le toca.
                fontWeight: p.listo ? 700 : 600,
                color: p.listo ? acento : conAlfa(tinta, 0.62),
                ...(franja
                  ? {
                      background: marca,
                      borderRadius: 999,
                      padding: `${Math.round(2 * esc)}px ${Math.round(10 * esc)}px`,
                    }
                  : {}),
              }}
            >
              {p.pieExtra}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export async function tiraPng(b: Business, c: Tarjeta, ancho: number, alto: number): Promise<Buffer> {
  const r = new ImageResponse(tiraNodo(b, c, ancho, alto), { width: ancho, height: alto, fonts: await fuentes() });
  return Buffer.from(await r.arrayBuffer());
}
