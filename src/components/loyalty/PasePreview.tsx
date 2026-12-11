"use client";

// La tarjeta como se verá en la cartera del celular, en las dos carteras.
//
// Son maquetas, no los pases: el pase lo arma el servidor y va firmado. Pero
// siguen las mismas reglas —los mismos colores, el mismo sello, el mismo
// acomodo de campos que `lib/wallet/apple.tsx` y `lib/wallet/google.ts`
// mandan de verdad—, para que lo que el dueño ve aquí al configurar sea lo que
// su cliente va a ver en su teléfono.
//
// Apple y Google no acomodan igual la misma información, y por eso aquí hay
// dos composiciones y no una pintada de dos colores:
//
//   · Apple apila: encabezado, la tira de sellos, los campos secundarios, los
//     auxiliares y hasta abajo el código.
//   · Google empieza por el programa (logo y nombre), enseña el código muy
//     arriba —es lo que se escanea— y deja la imagen grande al final.

import type { Business } from "@/lib/types";
import { canRedeem, goalFor, mxnC, premiosDe, siguientePremio, unidadPlural } from "@/lib/loyalty";
import { avisoVigente, recadoFijo } from "@/lib/aviso";
import { selloDe } from "@/lib/sellos";
import { premioDe } from "@/lib/premios-figuras";
import { useClaridad } from "@/components/loyalty/useClaridad";
import { conAlfa, marcaPreferida, placaDeLogo } from "@/lib/color";
import { columnasSello, pintaSello } from "@/lib/sello-estilo";
import { franjaDe } from "@/lib/franja";
import { Franja } from "@/components/loyalty/Franja";
import { PremioIcon, SelloIcon } from "@/components/loyalty/SelloIcon";
import { QR } from "@/components/ui/QR";
import { IconGift } from "@/components/ui/icons";

export interface DatosPase {
  b: Business;
  /** Sellos (o centavos, en cashback). Si no viene, uno a medio camino. */
  saldo?: number;
  titular?: string;
  codigo?: string;
}

/** Lo que dice la tarjeta hoy. Las mismas cuentas que `progreso()` en la tira
 *  del pase; si alguna cambia allá, cambia aquí. */
function lectura({ b, saldo }: DatosPase) {
  const L = b.loyalty;
  const meta = goalFor(L);
  const esCash = L.mecanica === "cashback";
  const esPuntos = L.mecanica === "puntos";
  const valor = saldo ?? Math.max(1, Math.round(meta / 3));
  const listo = canRedeem(b, { stamps: valor, saldoCentavos: valor });
  const faltan = Math.max(0, meta - valor);
  const unidad = esCash ? "Saldo" : esPuntos ? "Puntos" : unidadPlural(L.unidad);
  // Los premios del camino también aquí: la vista previa es para que el
  // dueño vea lo que verá su cliente, y con tres premios repartidos eso
  // cambia en cada tramo. Se supone el caso bueno —cada premio recogido en
  // cuanto se gana—, que es el que le interesa ver.
  const premios = premiosDe(L);
  const recogidos = premios.filter((x) => x.en <= valor).map((x) => x.en);
  const proximo = siguientePremio(b, { stamps: valor, premiosUsados: recogidos });
  const cuantoFalta = (n: number, que: string) =>
    `Te falta${n === 1 ? "" : "n"} ${n} ${n === 1 ? L.unidad : unidadPlural(L.unidad)} para ${que}`;
  return {
    meta, esCash, esPuntos, valor, listo, faltan, premios,
    conSellos: !esCash && !esPuntos && meta > 0 && meta <= 10,
    etiqueta: unidad.charAt(0).toUpperCase() + unidad.slice(1),
    contador: esCash ? mxnC(valor) : `${Math.min(valor, meta)}/${meta}`,
    pie: listo
      ? "Premio disponible"
      : !esCash && !esPuntos && proximo
        ? cuantoFalta(proximo.faltan, proximo.que)
        : cuantoFalta(faltan, "tu recompensa"),
    // El segundo renglón, con la misma regla que la tira: el premio grande
    // mientras el de arriba hable de uno del camino, y nada cuando el de
    // arriba ya es el grande, porque repetirlo no dice nada.
    pieExtra:
      !listo && premios.length > 0 && proximo && proximo.en < meta
        ? `${meta} ${unidadPlural(L.unidad)} · ${L.reward}`
        : "",
  };
}

// --- La tira de sellos ------------------------------------------------------
// Es la misma imagen que se manda a las dos carteras (strip.png en Apple,
// heroImage en Google), así que vive en un solo lugar y las dos la usan.

function TiraSellos({ datos, alto = 148 }: { datos: DatosPase; alto?: number }) {
  const { b } = datos;
  const p = lectura(datos);
  const marca = b.brand.primary;
  const tinta = b.brand.onPrimary;
  const acento = b.brand.accent;

  // El sello es la imagen que el negocio subió *para el sello*. Y si no subió
  // ninguna, el dibujo que eligió —no su logo—. Antes caía al logo, y por eso
  // alguien que elegía la taza o la huella seguía viendo su logotipo en la
  // cartera y no entendía por qué.
  const propia = b.brand.selloDataUrl || "";
  const pinta = pintaSello({
    marca, tinta, acento,
    conImagen: Boolean(propia),
    fondoElegido: b.brand.selloFondo,
    claridad: useClaridad(propia || undefined),
  });
  const franja = franjaDe(b);
  const icono = premioDe(b);
  const columnas = columnasSello(p.meta, true); // la franja del pase: de un renglón
  const filas = Math.ceil(p.meta / columnas);
  const premios = premiosDe(b.loyalty);

  return (
    <div className="relative flex flex-col items-center justify-center gap-2 px-3" style={{ background: marca, minHeight: alto }}>
      {franja && <Franja franja={franja} marca={marca} />}
      <div className="relative flex flex-col items-center gap-2 py-3">
        {p.conSellos ? (
          <div className="flex flex-col gap-2 items-center">
            {Array.from({ length: filas }, (_, f) => (
              <div key={f} className="flex gap-2 justify-center">
                {Array.from({ length: p.meta }, (_, i) => i)
                  .slice(f * columnas, (f + 1) * columnas)
                  .map((i) => {
                    const puesto = i < Math.min(p.valor, p.meta);
                    const fin = i === p.meta - 1;
                    const premio = premios.find((x) => x.en === i + 1);
                    const debido = Boolean(premio) && puesto;
                    const lado = p.meta > 6 ? 34 : 42;
                    return (
                      <span key={i} className="relative inline-flex" style={{ width: lado, height: lado }}>
                        <span
                          className="grid place-items-center overflow-hidden rounded-full"
                          style={{
                            width: lado,
                            height: lado,
                            background: puesto ? pinta.fondoPuesto : pinta.fondoPendiente,
                            border:
                              debido || (fin && !puesto)
                                ? `3px solid ${acento}`
                                : puesto
                                  ? pinta.aroPuesto === "none"
                                    ? "none"
                                    : `2px solid ${pinta.aroPuesto}`
                                  : `2px solid ${pinta.aroPendiente}`,
                            opacity: puesto || fin ? 1 : pinta.opacidadPendiente,
                            color:
                              (premio || fin) && !puesto ? acento : puesto ? pinta.dibujoPuesto : pinta.dibujoPendiente,
                          }}
                        >
                          {fin ? (
                            <PremioIcon id={icono} size={Math.round(lado * 0.54)} lleno={puesto} />
                          ) : premio ? (
                            <IconGift size={Math.round(lado * 0.52)} />
                          ) : propia ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={propia} alt="" className="object-contain" style={{ width: lado * 0.68, height: lado * 0.68 }} />
                          ) : (
                            <SelloIcon id={selloDe(b)} size={Math.round(lado * 0.56)} />
                          )}
                        </span>
                        {puesto && (
                          <span
                            className="absolute right-0 bottom-0 grid place-items-center rounded-full"
                            style={{ width: lado * 0.3, height: lado * 0.3, background: pinta.insignia }}
                          >
                            <svg viewBox="0 0 24 24" width={lado * 0.19} height={lado * 0.19} fill="none" stroke={pinta.insigniaTinta} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M5 12.5 10 17.5 19 7" />
                            </svg>
                          </span>
                        )}
                      </span>
                    );
                  })}
              </div>
            ))}
          </div>
        ) : (
          <div className="w-full px-1">
            <div className="flex items-end justify-between" style={{ color: tinta }}>
              <span className="text-[22px] font-bold tabular">{p.contador}</span>
              <span className="text-xs opacity-70">de {p.esCash ? mxnC(p.meta) : p.meta}</span>
            </div>
            {/* Los premios del camino, encima de la barra y en su lugar, igual
                que en la tira del pase. */}
            {p.premios.length > 0 && p.meta > 0 && (
              <div className="relative h-4 mt-1">
                {[...p.premios.map((x) => x.en), p.meta].map((en) => (
                  <span
                    key={en}
                    className="absolute top-0 -translate-x-1/2"
                    style={{ left: `${Math.min(97, Math.max(3, (en / p.meta) * 100))}%`, color: p.valor >= en ? acento : conAlfa(tinta, 0.4) }}
                  >
                    <PremioIcon id={en === p.meta ? icono : "regalo"} size={15} lleno={en === p.meta && p.valor >= p.meta} />
                  </span>
                ))}
              </div>
            )}
            <div className="relative h-2.5 rounded-full mt-1.5 overflow-hidden" style={{ background: conAlfa(tinta, 0.18) }}>
              <div className="h-full rounded-full" style={{ width: `${p.meta ? Math.min(100, (p.valor / p.meta) * 100) : 100}%`, background: acento }} />
              {p.premios.map((x) => (
                <span key={x.en} className="absolute top-0 h-full w-[3px]" style={{ left: `${(x.en / p.meta) * 100}%`, marginLeft: -1.5, background: marca }} />
              ))}
            </div>
          </div>
        )}
        {/* La misma placa que lleva la tira del pase cuando hay foto detrás. */}
        <div
          className={`text-[13px] font-bold text-center ${franja ? "rounded-full px-3 py-1" : ""}`}
          style={{ color: p.listo ? acento : conAlfa(tinta, 0.88), background: franja ? marca : undefined }}
        >
          {p.pie}
        </div>
        {p.pieExtra ? (
          <div className="text-[11px] font-semibold text-center" style={{ color: conAlfa(tinta, 0.62) }}>
            {p.pieExtra}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** El logo del negocio con su placa, si le hace falta para verse. */
function Logo({ b, lado }: { b: Business; lado: number }) {
  const logo = marcaPreferida(b.brand.logoDataUrl, b.brand.selloDataUrl);
  const placa = placaDeLogo(useClaridad(logo || undefined), b.brand.primary);
  if (!logo) {
    return (
      <span
        className="shrink-0 grid place-items-center rounded-full font-bold"
        style={{ width: lado, height: lado, background: conAlfa(b.brand.onPrimary, 0.18), color: b.brand.onPrimary, fontSize: lado * 0.4 }}
      >
        {(b.brand.logoText || b.name || "?").slice(0, 2)}
      </span>
    );
  }
  return (
    <span
      className="shrink-0 grid place-items-center overflow-hidden"
      style={{ width: lado, height: lado, background: placa || "transparent", borderRadius: placa ? lado * 0.22 : 0, padding: placa ? lado * 0.08 : 0 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" className="size-full object-contain" />
    </span>
  );
}

function Campo({ rotulo, valor, tinta, derecha }: { rotulo: string; valor: string; tinta: string; derecha?: boolean }) {
  return (
    <div className={`min-w-0 ${derecha ? "text-right" : ""}`} style={{ color: tinta }}>
      <div className="text-[10px] uppercase tracking-wider opacity-75">{rotulo}</div>
      <div className="font-semibold truncate">{valor}</div>
    </div>
  );
}

// --- Apple Wallet -----------------------------------------------------------

export function PaseApple(datos: DatosPase) {
  const { b, titular = "Uziel", codigo = "450870" } = datos;
  const p = lectura(datos);
  const tinta = b.brand.onPrimary;
  const promo = avisoVigente(b);
  const recado = recadoFijo(b);

  return (
    <div
      className="rounded-[18px] overflow-hidden shadow-[0_14px_30px_-14px_rgba(22,35,58,.5)] w-full max-w-[375px]"
      style={{ background: b.brand.primary, color: tinta }}
    >
      {/* El encabezado: en el pase de verdad el logo y el nombre son una sola
          imagen, y el contador va en el único campo de encabezado. */}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Logo b={b} lado={40} />
          <span className="font-bold leading-tight text-[15px] truncate">{b.name}</span>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[10px] uppercase tracking-wider opacity-80">{p.etiqueta}</div>
          <div className="text-[17px] font-semibold tabular">{p.contador}</div>
        </div>
      </div>

      <TiraSellos datos={datos} />

      <div className="flex justify-between gap-4 px-4 py-3">
        <Campo rotulo="Recompensa" valor={b.loyalty.reward || "Tu premio"} tinta={tinta} />
        <Campo rotulo="Titular" valor={titular} tinta={tinta} derecha />
      </div>

      {(promo || recado) && (
        <div className="px-4 pb-3 flex gap-4">
          {promo && (
            <div className="min-w-0 flex-1">
              <Campo rotulo="Promoción" valor={promo} tinta={tinta} />
            </div>
          )}
          {recado && (
            <div className="min-w-0 flex-1">
              <Campo rotulo="Del negocio" valor={recado} tinta={tinta} />
            </div>
          )}
        </div>
      )}

      <div className="pb-4 flex justify-center">
        <div className="bg-white rounded-md p-2 pb-1 text-center">
          <QR value={`cadencia:${b.slug}:${codigo}`} size={120} />
          <div className="text-[11px] tracking-[.14em] text-noche pt-1">{codigo}</div>
        </div>
      </div>
    </div>
  );
}

// --- Google Wallet ----------------------------------------------------------

export function PaseGoogle(datos: DatosPase) {
  const { b, codigo = "450870" } = datos;
  const p = lectura(datos);
  const tinta = b.brand.onPrimary;

  return (
    <div
      className="rounded-[22px] overflow-hidden shadow-[0_14px_30px_-14px_rgba(22,35,58,.5)] w-full max-w-[375px]"
      style={{ background: b.brand.primary, color: tinta }}
    >
      {/* Google empieza por el programa: el logo redondo y el nombre, que es
          lo que manda la clase del programa, no la tarjeta del cliente. */}
      <div className="flex flex-col items-center gap-2 px-5 pt-5">
        <Logo b={b} lado={56} />
        <div className="font-bold text-[17px] text-center leading-tight">{b.name}</div>
      </div>

      {/* El código va arriba: en la Billetera es lo primero a la mano. */}
      <div className="flex justify-center pt-4 pb-1">
        <div className="bg-white rounded-xl p-2.5 pb-1 text-center">
          <QR value={`cadencia:${b.slug}:${codigo}`} size={132} />
          <div className="text-[11px] tracking-[.14em] text-noche pt-1">{codigo}</div>
        </div>
      </div>

      {/* Los dos campos que de verdad lleva el programa en Google: el contador
          y la recompensa. Ni uno más: lo que falta para el premio viaja en la
          imagen, no en un campo. */}
      <div className="flex justify-between gap-4 px-5 py-4">
        <div className="min-w-0">
          <div className="text-[12px] opacity-75">{p.etiqueta}</div>
          <div className="text-[17px] font-bold tabular">{p.contador}</div>
        </div>
        <div className="min-w-0 text-right">
          <div className="text-[12px] opacity-75">Recompensa</div>
          <div className="text-[17px] font-bold truncate">{b.loyalty.reward || "Tu premio"}</div>
        </div>
      </div>

      {/* Y la imagen grande, al final. */}
      <TiraSellos datos={datos} alto={140} />
    </div>
  );
}

/** El nombre de siempre: la vista de Apple, que es la que ya usaban el alta y
 *  la pantalla de avisos. */
export function PasePreview({ b, saldo, titular = "Uziel" }: { b: Business; saldo?: number; titular?: string }) {
  return <PaseApple b={b} saldo={saldo} titular={titular} />;
}
