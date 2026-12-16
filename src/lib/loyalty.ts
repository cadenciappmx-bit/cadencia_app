// Motor del programa de lealtad: toda la aritmética de sellos, puntos,
// cashback y canjes vive aquí, para que escáner, tarjeta, panel y ajustes
// den siempre el mismo resultado.

import type { AntiFraudRules, Business, Customer, LoyaltyConfig, Mecanica, Visit } from "./types";

export const mxnC = (centavos: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: centavos % 100 ? 2 : 0 }).format(centavos / 100);

export const MECANICA_LABEL: Record<Mecanica, string> = {
  sellos: "Sellos por visita",
  puntos: "Puntos por gasto",
  cashback: "Cashback en pesos",
  paquetes: "Paquetes de sesiones",
};

export const DEFAULT_RULES: AntiFraudRules = {
  maxVisitasDia: 1,
  montoMinimo: 0,
  montoMaximo: 0,
  topeGananciaVisita: 0,
  ticket: "no",
  ticketUnico: true,
  deshacerMinutos: 15,
  alertaFactor: 3,
  pinObligatorio: true,
};

export function unidadPlural(u: string) {
  if (u.endsWith("ón")) return u.replace(/ón$/, "ones");
  // Con acento también es vocal: "café" → "cafés", no "cafées".
  return /[aeiouáéíóú]$/i.test(u) ? `${u}s` : `${u}es`;
}

const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

// Lo que se ganaría con un gasto dado (sin aplicar reglas).
// sellos/paquetes → 1 · puntos → puntos · cashback → centavos
export function earnFor(L: LoyaltyConfig, spent?: number): number {
  switch (L.mecanica) {
    case "sellos":
    case "paquetes":
      return 1;
    case "puntos":
      if (!spent || L.pesosPorBloque <= 0) return 0;
      return Math.floor(spent / L.pesosPorBloque) * L.puntosPorBloque;
    case "cashback":
      if (!spent) return 0;
      return Math.round(spent * L.cashbackPct); // spent en pesos × % = centavos (×100/100)
  }
}

export function needsAmount(b: Business) {
  return b.loyalty.mecanica === "puntos" || b.loyalty.mecanica === "cashback" || b.rules.montoMinimo > 0;
}

export function earnLabel(L: LoyaltyConfig, n: number) {
  switch (L.mecanica) {
    case "puntos":
      return plural(n, "punto", "puntos");
    case "cashback":
      return mxnC(n);
    default:
      return plural(n, L.unidad, unidadPlural(L.unidad));
  }
}

// Texto corto de la regla para el cliente y el personal.
export function earnRuleText(L: LoyaltyConfig) {
  switch (L.mecanica) {
    case "puntos":
      return `${plural(L.puntosPorBloque, "punto", "puntos")} por cada $${L.pesosPorBloque}`;
    case "cashback":
      return `${L.cashbackPct}% de cada compra en saldo`;
    default:
      return `1 ${L.unidad} por visita`;
  }
}

// La promesa que ve el cliente antes de unirse.
// La promesa del programa. En inglés se traduce lo que escribimos nosotros;
// el premio y la unidad son palabras del dueño y se quedan como él las puso.
export function programPromise(L: LoyaltyConfig, idioma: "es" | "en" = "es") {
  if (idioma === "en") {
    switch (L.mecanica) {
      case "puntos":
        return L.canje === "descuento"
          ? `Earn ${earnRuleText(L)}; each point is worth ${mxnC(L.valorPuntoCentavos)} on your next purchase.`
          : `Earn ${earnRuleText(L)} and get ${L.reward} when you reach ${L.goal}.`;
      case "cashback":
        return `We give you back ${L.cashbackPct}% of every purchase, to use whenever you like.`;
      default:
        return `Collect ${L.goal} ${unidadPlural(L.unidad)} and get ${L.reward}.`;
    }
  }
  switch (L.mecanica) {
    case "puntos":
      return L.canje === "descuento"
        ? `Gana ${earnRuleText(L)}; cada punto vale ${mxnC(L.valorPuntoCentavos)} en tu siguiente compra.`
        : `Gana ${earnRuleText(L)} y llévate ${L.reward} al juntar ${L.goal}.`;
    case "cashback":
      return `Te regresamos el ${L.cashbackPct}% de cada compra para usarlo cuando quieras.`;
    default:
      return `Junta ${L.goal} ${unidadPlural(L.unidad)} y llévate ${L.reward}.`;
  }
}

// Saldo del cliente en texto: "5 de 8 sellos", "120 puntos ($60)", "$34.50".
export function balanceText(b: Business, c: Pick<Customer, "stamps" | "saldoCentavos">) {
  const L = b.loyalty;
  switch (L.mecanica) {
    case "puntos":
      return L.canje === "descuento"
        ? `${plural(c.stamps, "punto", "puntos")} (${mxnC(c.stamps * L.valorPuntoCentavos)})`
        : `${plural(c.stamps, "punto", "puntos")}`;
    case "cashback":
      return `${mxnC(c.saldoCentavos ?? 0)} de saldo`;
    default:
      return `${c.stamps} de ${L.goal} ${unidadPlural(L.unidad)}`;
  }
}

// Meta para la barra de progreso.
export function goalFor(L: LoyaltyConfig) {
  if (L.mecanica === "puntos" && L.canje === "descuento") return L.minPuntosCanje;
  if (L.mecanica === "cashback") return L.minSaldoUsoCentavos;
  return L.goal;
}

/** Con cuántos sellos nace una tarjeta nueva.
 *
 *  Nunca llega a la meta: con el regalo igual a la meta, alguien se inscribiría
 *  con el premio ya ganado y el negocio estaría regalando, no fidelizando. El
 *  tope es un sello menos que la meta, y se aplica aquí y en la base, porque
 *  quien inscribe de verdad es el servidor.
 *
 *  Solo cuenta en las mecánicas que llevan sellos. En puntos y en cashback un
 *  "regalo de bienvenida" sería dinero, no un sello, y eso es otra cosa. */
export function sellosDeBienvenida(L: LoyaltyConfig): number {
  if (L.mecanica !== "sellos" && L.mecanica !== "paquetes") return 0;
  const pide = Math.floor(Number(L.sellosBienvenida) || 0);
  return Math.max(0, Math.min(pide, Math.max(0, goalFor(L) - 1)));
}

export function progressFor(b: Business, c: Pick<Customer, "stamps" | "saldoCentavos">) {
  const g = goalFor(b.loyalty);
  const v = b.loyalty.mecanica === "cashback" ? c.saldoCentavos ?? 0 : c.stamps;
  return g > 0 ? Math.min(1, v / g) : 1;
}

// ¿Puede canjear ahora?
export function canRedeem(b: Business, c: Pick<Customer, "stamps" | "saldoCentavos">) {
  const L = b.loyalty;
  if (L.mecanica === "cashback") return (c.saldoCentavos ?? 0) > 0 && (c.saldoCentavos ?? 0) >= L.minSaldoUsoCentavos;
  if (L.mecanica === "puntos" && L.canje === "descuento") return c.stamps > 0 && c.stamps >= L.minPuntosCanje;
  return c.stamps >= L.goal;
}

// --- Premios en el camino ---------------------------------------------------
// "A la tercera visita, un descuento; a la quinta, un pan". No gastan sellos:
// se entregan una vez por tarjeta y vuelven a empezar cuando la tarjeta cierra.

export interface PremioTramo {
  en: number;
  que: string;
}

/** Los premios del programa, ordenados y sin los que no tienen sentido. */
export function premiosDe(L: LoyaltyConfig): PremioTramo[] {
  if (L.mecanica !== "sellos" && L.mecanica !== "paquetes") return [];
  return (L.premios ?? [])
    .filter((p) => Number.isFinite(p.en) && p.en > 0 && p.en < L.goal && (p.que ?? "").trim())
    .map((p) => ({ en: Math.round(p.en), que: p.que.trim() }))
    .sort((a, b) => a.en - b.en)
    .filter((p, i, todos) => todos.findIndex((x) => x.en === p.en) === i);
}

/** El premio de tramo que ya se ganó y todavía no le dan. */
export function premioPendiente(
  b: Business,
  c: Pick<Customer, "stamps" | "premiosUsados">,
): PremioTramo | null {
  const dados = c.premiosUsados ?? [];
  return premiosDe(b.loyalty).find((p) => c.stamps >= p.en && !dados.includes(p.en)) ?? null;
}

/** Lo siguiente que va a ganar: el próximo premio del camino o el de la meta.
 *
 *  "Lo siguiente" es lo que todavía no alcanza, sin importar si le entregaron
 *  los de atrás. Antes también miraba los premios sin recoger, y por eso en
 *  una tarjeta con un premio pendiente se saltaba el que seguía y anunciaba
 *  el de la meta: con tres premios en el camino eso es perder dos de tres. */
export function siguientePremio(
  b: Business,
  c: Pick<Customer, "stamps" | "premiosUsados">,
): { en: number; que: string; faltan: number } | null {
  const L = b.loyalty;
  if (L.mecanica !== "sellos" && L.mecanica !== "paquetes") return null;
  const tramo = premiosDe(L).find((p) => p.en > c.stamps);
  if (tramo) return { ...tramo, faltan: tramo.en - c.stamps };
  if (c.stamps < L.goal) return { en: L.goal, que: L.reward, faltan: L.goal - c.stamps };
  return null;
}

// "A una visita del premio": un sello, el 80% de la meta, o casi listo para canjear.
export function isNearReward(b: Business, c: Pick<Customer, "stamps" | "saldoCentavos">) {
  const L = b.loyalty;
  if (L.mecanica === "sellos" || L.mecanica === "paquetes") return c.stamps === L.goal - 1;
  const p = progressFor(b, c);
  return p >= 0.8 && p < 1;
}

export interface VisitInput {
  spent?: number;
  ticket?: string;
}

// Aplica las reglas contra trampas. Devuelve el error o lo que se ganará.
export function checkVisit(
  b: Business,
  input: VisitInput,
  ctx: { todayVisits: number; visits: Visit[] },
): { ok: true; earn: number; capped: boolean } | { ok: false; reason: string } {
  const R = b.rules;
  const L = b.loyalty;
  const spent = input.spent;
  const ticket = input.ticket?.trim();

  if (ctx.todayVisits >= R.maxVisitasDia)
    return { ok: false, reason: R.maxVisitasDia === 1 ? "Ya sumó su visita de hoy." : `Ya sumó sus ${R.maxVisitasDia} visitas de hoy.` };
  if (R.ticket === "obligatorio" && !ticket) return { ok: false, reason: "Escribe el número de ticket." };
  if (ticket && R.ticketUnico && ctx.visits.some((v) => v.ticket?.trim().toLowerCase() === ticket.toLowerCase()))
    return { ok: false, reason: `El ticket ${ticket} ya se usó.` };
  if (needsAmount(b) && !spent) return { ok: false, reason: "Escribe cuánto gastó." };
  if (spent && R.montoMinimo > 0 && spent < R.montoMinimo)
    return { ok: false, reason: `La compra mínima para sumar es de $${R.montoMinimo}.` };
  if (spent && R.montoMaximo > 0 && spent > R.montoMaximo)
    return { ok: false, reason: `El monto pasa del tope de $${R.montoMaximo}. Revísalo con el encargado.` };

  let earn = earnFor(L, spent);
  let capped = false;
  if ((L.mecanica === "puntos" || L.mecanica === "cashback") && R.topeGananciaVisita > 0 && earn > R.topeGananciaVisita) {
    earn = R.topeGananciaVisita;
    capped = true;
  }
  if (earn <= 0)
    return {
      ok: false,
      reason: L.mecanica === "puntos" ? `Se da ${earnRuleText(L)}; este monto no alcanza.` : "Este monto no genera saldo.",
    };
  return { ok: true, earn, capped };
}

// ---------- Cambio de mecánica ----------
// Para no perder lo que llevan los clientes, se convierte el saldo usando
// "visitas equivalentes" con un ticket de referencia (por defecto, el promedio).

export function visitValue(L: LoyaltyConfig, ticketRef: number) {
  return earnFor(L, ticketRef); // lo que gana una visita típica en esa mecánica
}

export function convertBalance(
  from: LoyaltyConfig,
  to: LoyaltyConfig,
  c: Pick<Customer, "stamps" | "saldoCentavos">,
  ticketRef: number,
): { stamps: number; saldoCentavos: number } {
  const fromVal = from.mecanica === "cashback" ? c.saldoCentavos ?? 0 : c.stamps;
  const perVisitFrom = Math.max(1, visitValue(from, ticketRef));
  const visits = fromVal / perVisitFrom;
  const perVisitTo = Math.max(1, visitValue(to, ticketRef));
  const target = to.mecanica === "sellos" || to.mecanica === "paquetes" ? Math.floor(visits) : Math.round(visits * perVisitTo);
  return to.mecanica === "cashback" ? { stamps: 0, saldoCentavos: target } : { stamps: target, saldoCentavos: 0 };
}

export function sameEarning(a: LoyaltyConfig, b: LoyaltyConfig) {
  const kind = (m: Mecanica) => (m === "paquetes" ? "sellos" : m);
  return kind(a.mecanica) === kind(b.mecanica);
}

// ---------- Vencimiento del saldo ----------

const DAY_MS = 86_400_000;

export function balanceOf(L: LoyaltyConfig, c: Pick<Customer, "stamps" | "saldoCentavos">) {
  return L.mecanica === "cashback" ? c.saldoCentavos ?? 0 : c.stamps;
}

// Texto de la regla para el cliente: "Tus puntos vencen si no vienes en 90 días."
export function expiryRuleText(L: LoyaltyConfig, idioma: "es" | "en" = "es") {
  if (!L.vence.activo) return "";
  if (idioma === "en") {
    const what = L.mecanica === "cashback" ? "Your balance expires" : L.mecanica === "puntos" ? "Your points expire" : `Your ${unidadPlural(L.unidad)} expire`;
    return L.vence.modo === "inactividad"
      ? `${what} if you don't come back within ${L.vence.dias} days.`
      : `${what} ${L.vence.dias} days after you earn them.`;
  }
  const que = L.mecanica === "cashback" ? "Tu saldo vence" : L.mecanica === "puntos" ? "Tus puntos vencen" : `Tus ${unidadPlural(L.unidad)} vencen`;
  return L.vence.modo === "inactividad"
    ? `${que} si no vienes en ${L.vence.dias} días.`
    : `${que} ${L.vence.dias} días después de ganarlos.`;
}

// Cada parte del saldo con la fecha en que se ganó. Se asume que los canjes
// usan primero lo más viejo, así que el saldo actual son las ganancias más recientes.
function lotsFor(L: LoyaltyConfig, c: Customer, visits: Visit[]) {
  let left = balanceOf(L, c);
  const earned = visits
    .filter((v) => v.customerId === c.id && !v.packageId && !v.undoneAt && v.stamps > 0)
    .sort((a, b) => b.at.localeCompare(a.at));
  const lots: { amount: number; at: number }[] = [];
  for (const v of earned) {
    if (left <= 0) break;
    const a = Math.min(left, v.stamps);
    lots.push({ amount: a, at: new Date(v.at).getTime() });
    left -= a;
  }
  // Saldo sin visita que lo explique (p. ej. una conversión): se fecha con la ganancia más reciente.
  if (left > 0) lots.push({ amount: left, at: earned[0] ? new Date(earned[0].at).getTime() : new Date(c.joinedAt).getTime() });
  return lots;
}

export interface ExpiryInfo {
  expired: number; // lo que ya venció y hay que quitar
  next?: { amount: number; at: number; inDays: number }; // lo próximo en vencer
}

export function expiryInfo(b: Business, c: Customer, visits: Visit[], now = Date.now()): ExpiryInfo {
  const L = b.loyalty;
  const V = L.vence;
  const bal = balanceOf(L, c);
  if (!V.activo || bal <= 0) return { expired: 0 };
  const inDays = (t: number) => Math.max(0, Math.ceil((t - now) / DAY_MS));

  if (V.modo === "inactividad") {
    const mine = visits.filter((v) => v.customerId === c.id && !v.undoneAt);
    const last = mine.reduce((m, v) => Math.max(m, new Date(v.at).getTime()), new Date(c.joinedAt).getTime());
    const at = last + V.dias * DAY_MS;
    return at <= now ? { expired: bal } : { expired: 0, next: { amount: bal, at, inDays: inDays(at) } };
  }

  const lots = lotsFor(L, c, visits).map((l) => ({ ...l, exp: l.at + V.dias * DAY_MS }));
  const expired = lots.filter((l) => l.exp <= now).reduce((s, l) => s + l.amount, 0);
  const alive = lots.filter((l) => l.exp > now).sort((a, z) => a.exp - z.exp);
  if (!alive.length) return { expired };
  const first = alive[0].exp;
  const windowEnd = Math.max(first, now + V.avisoDias * DAY_MS);
  const amount = alive.filter((l) => l.exp <= windowEnd).reduce((s, l) => s + l.amount, 0);
  return { expired, next: { amount, at: first, inDays: inDays(first) } };
}

// Monto en texto: "40 puntos", "$12.50", "3 sellos".
export function amountText(L: LoyaltyConfig, n: number) {
  return L.mecanica === "cashback" ? mxnC(n) : earnLabel(L, n);
}
