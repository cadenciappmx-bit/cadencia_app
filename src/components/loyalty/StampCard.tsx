"use client";

import { useState } from "react";
import type { Business, Customer, CustomerPackage } from "@/lib/types";
import {
  canRedeem, goalFor, mxnC, premioPendiente, premiosDe, progressFor, siguientePremio, unidadPlural,
} from "@/lib/loyalty";
import { BizLogo } from "@/components/local/LocalView";
import { PremioIcon, SelloIcon } from "@/components/loyalty/SelloIcon";
import { IconGift } from "@/components/ui/icons";
import { useClaridad } from "@/components/loyalty/useClaridad";
import { selloDe } from "@/lib/sellos";
import { premioDe } from "@/lib/premios-figuras";
import { columnasSello, pintaSello } from "@/lib/sello-estilo";
import { franjaDe } from "@/lib/franja";
import { conAlfa } from "@/lib/color";
import { Franja } from "@/components/loyalty/Franja";

// Tarjeta con la marca del negocio. Los sellos son su propia imagen si subió
// una, y si no el dibujo que eligió; los mismos que verá en la cartera del
// celular. Con puntos o cashback, una barra que se llena.
export function StampCard({ business, customer, justStamped }: { business: Business; customer: Customer; justStamped?: boolean }) {
  const L = business.loyalty;
  const { goal, reward, mecanica, unidad } = L;
  const isCash = mecanica === "cashback";
  const isDiscount = mecanica === "puntos" && L.canje === "descuento";
  const isPoints = mecanica === "puntos" || isCash; // barra en lugar de sellos
  const filled = Math.min(customer.stamps, goal);
  const left = goal - customer.stamps;
  const barGoal = goalFor(L);
  const ready = canRedeem(business, customer);
  const cols = columnasSello(goal);
  const sello = selloDe(business);
  // El sello es la imagen que el negocio subió *para el sello*. Y si no subió
  // ninguna, el dibujo que eligió —no su logo—. Antes caía al logo, y por eso
  // alguien que elegía la taza o la huella seguía viendo su logotipo en la
  // cartera y no entendía por qué.
  const selloImg = business.brand.selloDataUrl || "";
  // Los premios del camino: en su lugar va un regalo, y si ya se lo ganó y no
  // se lo han dado, el aro se pinta del color de acento.
  const premios = premiosDe(L);
  const dados = customer.premiosUsados ?? [];
  // El premio más cercano: el que ya se ganó y no le han dado, o el siguiente.
  const debido = premioPendiente(business, customer);
  const proximo = siguientePremio(business, customer);
  // El segundo renglón, con la misma regla que la tira del pase: el de arriba
  // solo puede hablar de un premio, y con varios en el camino eso deja fuera
  // casi todo. Aquí va lo que faltó por decir —el siguiente del camino
  // cuando hay uno ganado sin recoger, el premio grande mientras se va por el
  // camino— y nada cuando arriba ya se habla del grande.
  const cuantoFalta = (n: number, que: string) =>
    `Te falta${n === 1 ? "" : "n"} ${n} ${n === 1 ? unidad : unidadPlural(unidad)} para ${que}`;
  const alFinal = `${goal} ${unidadPlural(unidad)} · ${reward}`;
  let pieExtra = "";
  if (!isCash && !isDiscount && premios.length > 0) {
    if (debido) {
      pieExtra =
        left <= 0
          ? `Premio disponible: ${reward}`
          : proximo && proximo.en < goal
            ? cuantoFalta(proximo.faltan, proximo.que)
            : alFinal;
    } else if (proximo && proximo.en < goal) {
      pieExtra = alFinal;
    }
  }
  const pinta = pintaSello({
    marca: business.brand.primary,
    tinta: business.brand.onPrimary,
    acento: business.brand.accent,
    conImagen: Boolean(selloImg),
    fondoElegido: business.brand.selloFondo,
    claridad: useClaridad(selloImg || undefined),
  });
  // El dibujo de la última casilla y la imagen que va detrás de los sellos.
  const premioFinal = premioDe(business);
  const franja = franjaDe(business);

  return (
    <div
      className="rounded-[28px] p-5 shadow-[0_18px_40px_-18px_rgba(22,35,58,.45)] relative overflow-hidden"
      style={{ background: business.brand.primary, color: business.brand.onPrimary }}
    >
      {/* El adorno de antes cruzaba el nombre y los sellos; ahora se queda en
          la esquina, detrás de todo, como en el pase de la cartera. */}
      <div className="absolute -right-10 -top-12 size-28 rounded-full opacity-10" style={{ background: business.brand.accent }} aria-hidden />
      <div className="flex items-center justify-between relative">
        <div className="flex items-center gap-3 min-w-0">
          <BizLogo b={business} size={44} radius={999} />
          <div className="min-w-0">
            <div className="font-semibold leading-tight truncate">{business.name}</div>
            <div className="text-sm opacity-75">{customer.name.split(" ")[0]}</div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-xs uppercase tracking-wider opacity-70">{isCash ? "Saldo" : isPoints ? "Puntos" : unidadPlural(unidad)}</div>
          <div className="text-2xl font-bold tabular">
            {isCash ? mxnC(customer.saldoCentavos ?? 0) : isPoints ? customer.stamps : filled}
            {!isCash && !isDiscount && <span className="opacity-60 text-base font-semibold">/{goal}</span>}
          </div>
          {isDiscount && <div className="text-xs opacity-75 tabular">= {mxnC(customer.stamps * L.valorPuntoCentavos)}</div>}
        </div>
      </div>

      {isPoints ? (
        // La franja va igual detrás de la barra: en la cartera del celular la
        // imagen ocupa toda la tira, haya sellos o haya barra, y las dos
        // tarjetas tienen que contar lo mismo.
        <div className={`mt-7 relative ${franja ? "rounded-2xl overflow-hidden p-4 -mx-1" : ""}`}>
          {franja && <Franja franja={franja} marca={business.brand.primary} />}
          <div className="relative">
            <div className="h-4 rounded-full overflow-hidden" style={{ background: `${business.brand.onPrimary}33` }}>
              <div
                className={`h-full rounded-full transition-[width] duration-700 ${justStamped ? "anim-brillo" : ""}`}
                style={{ width: `${progressFor(business, customer) * 100}%`, background: "var(--ambar)" }}
              />
            </div>
            {barGoal > 0 && (
              <div className="flex justify-between text-xs mt-1.5 opacity-70 tabular">
                <span>0</span>
                <span>{isCash ? `Úsalo desde ${mxnC(barGoal)}` : isDiscount ? `Úsalos desde ${barGoal}` : barGoal}</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`relative mt-6 ${franja ? "rounded-2xl overflow-hidden p-3 -mx-1" : ""}`}
        >
          {franja && <Franja franja={franja} marca={business.brand.primary} />}
          <div className="grid gap-3 relative" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {Array.from({ length: goal }, (_, i) => {
            const isFilled = i < filled;
            const isNew = justStamped && i === filled - 1;
            const fin = i === goal - 1;
            const premio = premios.find((x) => x.en === i + 1);
            const debido = Boolean(premio) && isFilled && !dados.includes(i + 1);
            return (
              <div key={i} className="aspect-square grid place-items-center max-h-16">
                <div className="relative" style={{ width: "78%", height: "78%", maxWidth: 52, maxHeight: 52 }}>
                  <div
                    className={`size-full rounded-full grid place-items-center overflow-hidden ${isNew ? "anim-estampa" : ""}`}
                    style={{
                      background: isFilled ? pinta.fondoPuesto : pinta.fondoPendiente,
                      border: debido || (fin && !isFilled)
                        ? `3px solid ${business.brand.accent}`
                        : isFilled
                          ? pinta.aroPuesto === "none"
                            ? "none"
                            : `2px solid ${pinta.aroPuesto}`
                          : `2px solid ${pinta.aroPendiente}`,
                      color:
                        (premio || fin) && !isFilled
                          ? business.brand.accent
                          : isFilled
                            ? pinta.dibujoPuesto
                            : pinta.dibujoPendiente,
                      // La casilla del premio no se apaga: es a donde va todo
                      // esto, y en gris no se entiende que haya algo al final.
                      opacity: isFilled || fin ? 1 : pinta.opacidadPendiente,
                      transition: "all .3s",
                    }}
                    aria-label={fin ? (isFilled ? "Premio disponible" : "Tu premio") : isFilled ? "Sello" : "Sello pendiente"}
                  >
                    {fin ? (
                      <PremioIcon id={premioFinal} size={23} lleno={isFilled} />
                    ) : premio ? (
                      <IconGift size={22} className={isFilled ? "" : "opacity-90"} />
                    ) : selloImg ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={selloImg} alt="" className="size-[68%] object-contain" />
                    ) : (
                      <SelloIcon id={sello} size={22} />
                    )}
                  </div>
                  {isFilled && (
                    <span
                      className="absolute right-0 bottom-0 grid place-items-center rounded-full size-[30%]"
                      style={{ background: pinta.insignia }}
                      aria-hidden
                    >
                      <svg viewBox="0 0 24 24" className="size-[62%]" fill="none" stroke={pinta.insigniaTinta} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12.5 10 17.5 19 7" />
                      </svg>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      <div className="mt-5 text-sm relative">
        {isCash ? (
          ready ? (
            <span className="font-semibold">Puedes usar tu saldo al pagar. Ganas el {L.cashbackPct}% de cada compra.</span>
          ) : (
            <>Ganas el {L.cashbackPct}% de cada compra. Te faltan {mxnC(Math.max(0, barGoal - (customer.saldoCentavos ?? 0)))} para usarlo.</>
          )
        ) : isDiscount ? (
          ready ? (
            <span className="font-semibold">Pide tu descuento de {mxnC(customer.stamps * L.valorPuntoCentavos)} al pagar.</span>
          ) : (
            <>Cada punto vale {mxnC(L.valorPuntoCentavos)}. Te faltan {Math.max(0, barGoal - customer.stamps)} puntos para usarlos.</>
          )
        ) : debido ? (
          <span className="font-semibold">¡Te ganaste {debido.que}! Pídelo al pagar.</span>
        ) : left <= 0 ? (
          <span className="font-semibold">Premio disponible: {reward}. Muéstralo al pagar.</span>
        ) : isPoints ? (
          <>
            Te faltan {left} puntos para <span className="font-semibold">{reward}</span>
          </>
        ) : (
          <>
            {proximo && proximo.faltan === 1
              ? `Te falta 1 ${unidad}`
              : `Te faltan ${proximo?.faltan ?? left} ${unidadPlural(unidad)}`}{" "}
            para <span className="font-semibold">{proximo?.que ?? reward}</span>
          </>
        )}
        {pieExtra ? (
          <span
            className={`block mt-0.5 text-[13px] ${left <= 0 ? "font-semibold" : ""}`}
            style={{ color: left <= 0 ? business.brand.accent : conAlfa(business.brand.onPrimary, 0.68) }}
          >
            {pieExtra}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function PackageCard({ pkg, accent }: { pkg: CustomerPackage; accent?: string }) {
  const [now] = useState(() => Date.now());
  const days = Math.ceil((new Date(pkg.expiresAt).getTime() - now) / 86_400_000);
  const expired = days < 0;
  const urgent = !expired && (days <= 7 || pkg.remaining <= 2);
  return (
    <div className="rounded-3xl border border-borde bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="font-semibold">{pkg.name}</div>
        <div className="text-sm font-semibold tabular">
          {pkg.remaining} de {pkg.total}
        </div>
      </div>
      <div className="flex gap-1.5 mt-3" aria-label={`Te quedan ${pkg.remaining} de ${pkg.total} sesiones`}>
        {Array.from({ length: pkg.total }, (_, i) => (
          <span
            key={i}
            className="h-2.5 flex-1 rounded-full"
            style={{ background: i < pkg.remaining ? (accent ?? "var(--noche)") : "var(--linea)" }}
          />
        ))}
      </div>
      <div className={`text-sm mt-2 ${expired ? "text-tinta-2" : urgent ? "text-alerta font-semibold" : "text-tinta-2"}`}>
        {expired
          ? "Vencido"
          : pkg.remaining === 0
            ? "Paquete terminado"
            : `${pkg.remaining === 1 ? "Te queda 1 sesión" : `Te quedan ${pkg.remaining} sesiones`} · vence ${
                days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`
              }`}
      </div>
    </div>
  );
}
