"use client";

import { useState } from "react";
import type { Business, Customer, CustomerPackage } from "@/lib/types";
import { canRedeem, goalFor, mxnC, progressFor, unidadPlural } from "@/lib/loyalty";
import { BizLogo } from "@/components/local/LocalView";
import { IconGift } from "@/components/ui/icons";
import { SelloIcon } from "@/components/loyalty/SelloIcon";
import { selloDe } from "@/lib/sellos";

// Tarjeta con la marca del negocio. Los sellos repiten el motivo de puntos
// de cadencia; el premio es un aro ámbar. Con puntos, una barra que se llena.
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
  const cols = goal <= 8 ? (goal <= 5 ? goal : 4) : 5;
  const sello = selloDe(business);
  const selloImg = business.brand.selloDataUrl;

  return (
    <div
      className="rounded-[28px] p-5 shadow-[0_18px_40px_-18px_rgba(22,35,58,.45)] relative overflow-hidden"
      style={{ background: business.brand.primary, color: business.brand.onPrimary }}
    >
      <div className="absolute -right-16 -top-16 size-48 rounded-full opacity-15" style={{ background: business.brand.accent }} aria-hidden />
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
        <div className="mt-7 relative">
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
      ) : (
        <div className="grid gap-3 mt-6 relative" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {Array.from({ length: goal }, (_, i) => {
            const isFilled = i < filled;
            const isLast = i === goal - 1;
            const isNew = justStamped && i === filled - 1;
            return (
              <div key={i} className="aspect-square grid place-items-center max-h-16">
                {isLast ? (
                  <div
                    className={`size-full max-w-16 max-h-16 rounded-full grid place-items-center border-[3px] ${isFilled ? "anim-desbloquea" : ""}`}
                    style={{
                      borderColor: "var(--ambar)",
                      background: isFilled ? "var(--ambar)" : "transparent",
                      color: isFilled ? "var(--noche)" : "var(--ambar)",
                    }}
                    aria-label={isFilled ? "Premio desbloqueado" : "Premio"}
                  >
                    <IconGift size={22} />
                  </div>
                ) : selloImg ? (
                  <div
                    className={`rounded-full grid place-items-center overflow-hidden ${isNew ? "anim-estampa" : ""}`}
                    style={{
                      width: "78%",
                      height: "78%",
                      maxWidth: 52,
                      maxHeight: 52,
                      background: isFilled ? business.brand.onPrimary : "transparent",
                      border: isFilled ? "none" : `2px solid ${business.brand.onPrimary}`,
                      opacity: isFilled ? 1 : 0.35,
                      transition: "all .3s",
                    }}
                    aria-label={isFilled ? "Sello" : "Sello pendiente"}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={selloImg} alt="" className="size-[72%] object-contain" />
                  </div>
                ) : sello === "punto" ? (
                  <div
                    className={`rounded-full ${isNew ? "anim-estampa" : ""}`}
                    style={{
                      width: isFilled ? "78%" : "34%",
                      height: isFilled ? "78%" : "34%",
                      maxWidth: 52,
                      maxHeight: 52,
                      background: isFilled ? business.brand.onPrimary : "transparent",
                      border: isFilled ? "none" : `2px solid ${business.brand.onPrimary}`,
                      opacity: isFilled ? 1 : 0.4,
                      transition: "all .3s",
                    }}
                  />
                ) : (
                  // Sellado: el dibujo del negocio dentro del círculo.
                  // Vacío: el mismo dibujo tenue, para que se vea qué falta.
                  <div
                    className={`rounded-full grid place-items-center ${isNew ? "anim-estampa" : ""}`}
                    style={{
                      width: "78%",
                      height: "78%",
                      maxWidth: 52,
                      maxHeight: 52,
                      background: isFilled ? business.brand.onPrimary : "transparent",
                      border: isFilled ? "none" : `2px solid ${business.brand.onPrimary}`,
                      color: isFilled ? business.brand.primary : business.brand.onPrimary,
                      opacity: isFilled ? 1 : 0.4,
                      transition: "all .3s",
                    }}
                    aria-label={isFilled ? "Sello" : "Sello pendiente"}
                  >
                    <SelloIcon id={sello} size={22} />
                  </div>
                )}
              </div>
            );
          })}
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
        ) : left <= 0 ? (
          <span className="font-semibold">¡Tu premio está listo! Muéstralo al pagar: {reward}.</span>
        ) : isPoints ? (
          <>
            Te faltan {left} puntos para <span className="font-semibold">{reward}</span>
          </>
        ) : (
          <>
            {left === 1 ? `Te falta 1 ${unidad}` : `Te faltan ${left} ${unidadPlural(unidad)}`} para <span className="font-semibold">{reward}</span>
          </>
        )}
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
    <div className="rounded-3xl border border-linea bg-white p-4">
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
      <div className={`text-sm mt-2 ${expired ? "text-pizarra" : urgent ? "text-alerta font-semibold" : "text-pizarra"}`}>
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
