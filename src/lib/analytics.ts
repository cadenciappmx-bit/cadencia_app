import { telWhatsApp } from "./telefono";
import type { Business, ContactLog, ContactReason, Customer, CustomerPackage, DB, Review, Visit } from "./types";
import { saldoTexto, unidadPlural } from "./giros";
import { amountText, expiryInfo, goalFor, isNearReward, mxnC, type ExpiryInfo } from "./loyalty";

export const DAY = 86_400_000;

export type Segment = "frecuente" | "nuevo" | "en-riesgo" | "perdido" | "ocasional";

export const SEGMENT_LABEL: Record<Segment, string> = {
  frecuente: "Frecuente",
  nuevo: "Nuevo",
  "en-riesgo": "En riesgo",
  perdido: "Perdido",
  ocasional: "Ocasional",
};

export interface CustomerStats {
  customer: Customer;
  visits: Visit[];
  totalVisits: number;
  lastVisit?: Date;
  daysSince: number;
  avgFrequency?: number; // días entre visitas
  totalSpent: number;
  avgTicket?: number;
  segment: Segment;
  missAfter: number; // días tras los que se considera que "lo echamos de menos"
  lastContact?: ContactLog;
  returnedAfterContact?: number; // días entre contacto y regreso
  reviews: Review[];
  packages: CustomerPackage[]; // activos (con saldo y sin vencer)
  expiry?: ExpiryInfo["next"]; // lo próximo en vencer de su saldo
}

export function daysBetween(a: Date, b: Date) {
  return Math.floor((b.getTime() - a.getTime()) / DAY);
}

export function customerStats(db: DB, customer: Customer, now = new Date()): CustomerStats {
  const visits = db.visits.filter((v) => v.customerId === customer.id).sort((a, b) => a.at.localeCompare(b.at));
  const lastVisit = visits.length ? new Date(visits[visits.length - 1].at) : undefined;
  const ref = lastVisit ?? new Date(customer.joinedAt);
  const daysSince = Math.max(0, daysBetween(ref, now));

  let avgFrequency: number | undefined;
  if (visits.length >= 3) {
    const first = new Date(visits[0].at).getTime();
    const last = new Date(visits[visits.length - 1].at).getTime();
    avgFrequency = Math.max(1, Math.round((last - first) / DAY / (visits.length - 1)));
  }

  const spentVisits = visits.filter((v) => typeof v.spent === "number");
  const totalSpent = spentVisits.reduce((s, v) => s + (v.spent ?? 0), 0);
  const avgTicket = spentVisits.length ? Math.round(totalSpent / spentVisits.length) : undefined;

  // "Te echamos de menos" inteligente: el día de la plantilla es el arranque;
  // con frecuencia real, el aviso sale cuando lleva el doble sin venir.
  const missAfter = avgFrequency ? Math.max(avgFrequency * 2, 4) : db.business.missDays;
  const ageDays = daysBetween(new Date(customer.joinedAt), now);

  let segment: Segment;
  if (ageDays <= 14 && visits.length <= 3) segment = "nuevo";
  else if (daysSince > Math.max(missAfter * 2, 45)) segment = "perdido";
  else if (daysSince > missAfter) segment = "en-riesgo";
  else if (visits.length >= 4) segment = "frecuente";
  else segment = "ocasional";

  const contacts = db.contacts.filter((c) => c.customerId === customer.id).sort((a, b) => b.at.localeCompare(a.at));
  const lastContact = contacts[0];
  let returnedAfterContact: number | undefined;
  if (lastContact) {
    const back = visits.find((v) => v.at > lastContact.at);
    if (back) returnedAfterContact = daysBetween(new Date(lastContact.at), new Date(back.at));
  }

  return {
    customer,
    visits,
    totalVisits: visits.length,
    lastVisit,
    daysSince,
    avgFrequency,
    totalSpent,
    avgTicket,
    segment,
    missAfter,
    lastContact,
    returnedAfterContact,
    reviews: db.reviews.filter((r) => r.customerId === customer.id),
    expiry: expiryInfo(db.business, customer, db.visits, now.getTime()).next,
    packages: db.packages.filter(
      (p) => p.customerId === customer.id && p.remaining > 0 && new Date(p.expiresAt).getTime() >= now.getTime(),
    ),
  };
}

export function allStats(db: DB, now = new Date()) {
  return db.customers.map((c) => customerStats(db, c, now));
}

/** Cuántos días faltan para la próxima vez que cae un día del año.
 *
 *  Lo usan el cumpleaños del cliente y sus fechas especiales: una sola forma
 *  de contar, para que el panel y la base no digan cosas distintas. */
export function diasAFecha(mes: number, dia: number, now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), mes - 1, dia);
  // El 29 de febrero en un año que no es bisiesto se desborda a marzo: se
  // recorre al 28, igual que hace `cadencia_dia_valido` en la base.
  if (next.getMonth() !== mes - 1) next = new Date(now.getFullYear(), mes - 1, dia - 1);
  if (next < today) {
    next = new Date(now.getFullYear() + 1, mes - 1, dia);
    if (next.getMonth() !== mes - 1) next = new Date(now.getFullYear() + 1, mes - 1, dia - 1);
  }
  return Math.round((next.getTime() - today.getTime()) / DAY);
}

function birthdayInDays(birthday: string, now: Date) {
  const [m, d] = birthday.split("-").map(Number);
  return diasAFecha(m, d, now);
}

export interface TodayView {
  birthdaysToday: CustomerStats[];
  birthdaysWeek: (CustomerStats & { inDays: number })[];
  nearReward: CustomerStats[];
  missing: CustomerStats[];
  newThisWeek: CustomerStats[];
  openComplaints: (Review & { stats?: CustomerStats })[];
  packageAlerts: { stats: CustomerStats; pkg: CustomerPackage; reason: "paquete-bajo" | "paquete-vence"; expiresIn: number }[];
  expiring: CustomerStats[]; // saldo por vencer dentro del aviso configurado
}

export function isExpiringSoon(b: Business, s: CustomerStats) {
  return !!s.expiry && b.loyalty.vence.activo && s.expiry.inDays <= b.loyalty.vence.avisoDias;
}

export { isNearReward };

export function todayView(db: DB, now = new Date()): TodayView {
  const stats = allStats(db, now);
  const byId = new Map(stats.map((s) => [s.customer.id, s]));
  const withB = stats.map((s) => ({ ...s, inDays: birthdayInDays(s.customer.birthday, now) }));
  return {
    birthdaysToday: withB.filter((s) => s.inDays === 0),
    birthdaysWeek: withB.filter((s) => s.inDays > 0 && s.inDays <= 7).sort((a, b) => a.inDays - b.inDays),
    nearReward: stats.filter((s) => isNearReward(db.business, s.customer) && s.segment !== "perdido"),
    missing: stats
      .filter((s) => s.segment === "en-riesgo" && s.totalVisits >= 3)
      .sort((a, b) => b.totalVisits - a.totalVisits),
    newThisWeek: stats.filter((s) => daysBetween(new Date(s.customer.joinedAt), now) <= 7),
    openComplaints: db.reviews
      .filter((r) => r.rating < db.business.reviews.threshold && !r.resolvedAt)
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((r) => ({ ...r, stats: r.customerId ? byId.get(r.customerId) : undefined })),
    expiring: stats
      .filter((s) => isExpiringSoon(db.business, s))
      .sort((a, b) => (a.expiry!.inDays - b.expiry!.inDays) || b.expiry!.amount - a.expiry!.amount),
    packageAlerts: stats
      .flatMap((s) =>
        s.packages.map((pkg) => {
          const expiresIn = Math.ceil((new Date(pkg.expiresAt).getTime() - now.getTime()) / DAY);
          const reason: "paquete-vence" | "paquete-bajo" = expiresIn <= 7 ? "paquete-vence" : "paquete-bajo";
          return { stats: s, pkg, reason, expiresIn };
        }),
      )
      .filter((a) => a.expiresIn <= 7 || a.pkg.remaining <= 2)
      .sort((a, b) => a.expiresIn - b.expiresIn),
  };
}

export function contactedRecently(s: CustomerStats, now = new Date(), days = 7) {
  return s.lastContact && daysBetween(new Date(s.lastContact.at), now) <= days;
}

export interface PanelMetrics {
  members: number;
  newMembers30: number;
  visits30: number;
  returning30: number; // clientes que volvieron (2+ visitas en 30 días)
  redeemed30: number;
  avgTicket?: number;
  peakHour?: number;
  peakDay?: number;
  segments: Record<Segment, number>;
  taps30: Record<string, number>;
  opens30: number; // veces que se abrió la página del local
  conversion30: number | null; // % de esas aperturas que terminaron en inscripción
  byHour: number[];
  byWeekday: number[];
  returnedThanksToContact: number;
  avgRating?: number;
}

/** La misma vista, pero de un solo local.
 *
 *  Las visitas y los canjes se filtran sin discusión: cada uno ocurrió en un
 *  lugar. Los clientes no tienen lugar propio —su tarjeta es del negocio— así
 *  que se usa la regla que eligió el dueño: los que pasaron por ahí alguna
 *  vez, o solo los que atendieron ahí la primera vez.
 *
 *  Ojo al sumar: con la primera regla, quien va a las dos cuenta en las dos.
 */
export function porSucursal(db: DB, sucursalId: string | null): DB {
  if (!sucursalId) return db;
  const visitasAqui = db.allVisits.filter((v) => v.sucursalId === sucursalId);
  const pasaronPorAqui = new Set(visitasAqui.map((v) => v.customerId));
  const regla = db.business.sucursal?.cliente ?? "ambas";
  const customers = db.customers.filter(
    (c) => c.sucursalId === sucursalId || (regla === "ambas" && pasaronPorAqui.has(c.id)),
  );
  const ids = new Set(customers.map((c) => c.id));
  return {
    ...db,
    customers,
    visits: db.visits.filter((v) => v.sucursalId === sucursalId),
    allVisits: visitasAqui,
    redemptions: db.redemptions.filter((r) => ids.has(r.customerId)),
    packages: db.packages.filter((p) => ids.has(p.customerId)),
    contacts: db.contacts.filter((c) => ids.has(c.customerId)),
    reviews: db.reviews.filter((r) => !r.customerId || ids.has(r.customerId)),
  };
}

/** Los números de un periodo. Sin periodo, los últimos 30 días, que es como
 *  nació y es lo que el tablero de Hoy sigue queriendo. */
export function panelMetrics(db: DB, now = new Date(), rango?: { desde: Date; hasta: Date }): PanelMetrics {
  const from = rango ? rango.desde.getTime() : now.getTime() - 30 * DAY;
  const to = rango ? rango.hasta.getTime() : now.getTime();
  const dentro = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= from && t <= to;
  };
  const v30 = db.visits.filter((v) => dentro(v.at));
  const perCustomer = new Map<string, number>();
  v30.forEach((v) => perCustomer.set(v.customerId, (perCustomer.get(v.customerId) ?? 0) + 1));
  const spent = v30.filter((v) => v.spent != null);
  const byHour = Array(24).fill(0);
  const byWeekday = Array(7).fill(0);
  v30.forEach((v) => {
    const d = new Date(v.at);
    byHour[d.getHours()]++;
    byWeekday[d.getDay()]++;
  });
  const stats = allStats(db, now);
  const segments: Record<Segment, number> = { frecuente: 0, nuevo: 0, "en-riesgo": 0, perdido: 0, ocasional: 0 };
  stats.forEach((s) => segments[s.segment]++);
  const taps30: Record<string, number> = {};
  db.taps.filter((t) => dentro(t.at)).forEach((t) => (taps30[t.button] = (taps30[t.button] ?? 0) + 1));
  const ratings = db.reviews.filter((r) => dentro(r.at));
  const nuevos = db.customers.filter((c) => dentro(c.joinedAt)).length;

  return {
    members: db.customers.length,
    newMembers30: nuevos,
    visits30: v30.length,
    returning30: [...perCustomer.values()].filter((n) => n >= 2).length,
    redeemed30: db.redemptions.filter((r) => r.tipo !== "vencimiento" && dentro(r.at)).length,
    avgTicket: spent.length ? Math.round(spent.reduce((s, v) => s + (v.spent ?? 0), 0) / spent.length) : undefined,
    peakHour: v30.length ? byHour.indexOf(Math.max(...byHour)) : undefined,
    peakDay: v30.length ? byWeekday.indexOf(Math.max(...byWeekday)) : undefined,
    segments,
    taps30,
    opens30: taps30.abrir ?? 0,
    conversion30: taps30.abrir ? Math.round((nuevos / taps30.abrir) * 1000) / 10 : null,
    byHour,
    byWeekday,
    returnedThanksToContact: stats.filter(
      (s) => s.returnedAfterContact != null && s.lastContact && dentro(s.lastContact.at),
    ).length,
    avgRating: ratings.length ? Math.round((ratings.reduce((s, r) => s + r.rating, 0) / ratings.length) * 10) / 10 : undefined,
  };
}

export const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export function fillTemplate(tpl: string, vars: Record<string, string | number>) {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

export function whatsappMessage(business: Business, s: CustomerStats, reason: string, pkg?: CustomerPackage) {
  const L = business.loyalty;
  const { mecanica, unidad } = L;
  const reward =
    mecanica === "cashback"
      ? "usar tu saldo"
      : mecanica === "puntos" && L.canje === "descuento"
        ? "tu descuento"
        : L.reward;
  const g = goalFor(L);
  const have = mecanica === "cashback" ? s.customer.saldoCentavos ?? 0 : s.customer.stamps;
  const left = Math.max(0, g - have);
  const faltan =
    mecanica === "cashback"
      ? `faltan ${mxnC(left)}`
      : mecanica === "puntos"
        ? `faltan ${left} puntos`
        : left === 1
          ? `falta 1 ${unidad}`
          : `faltan ${left} ${unidadPlural(unidad)}`;
  const p = pkg ?? s.packages[0];
  const vars = {
    nombre: s.customer.name.split(" ")[0],
    negocio: business.name,
    premio: reward,
    faltan,
    saldo:
      reason === "saldo-vence" && s.expiry
        ? amountText(L, s.expiry.amount)
        : p && (reason === "paquete-bajo" || reason === "paquete-vence")
          ? `${p.remaining} ${p.remaining === 1 ? "sesión" : "sesiones"}`
          : saldoTexto(business, s.customer.stamps, s.customer.saldoCentavos),
    dias:
      reason === "saldo-vence" && s.expiry
        ? s.expiry.inDays
        : p
          ? Math.max(0, Math.ceil((new Date(p.expiresAt).getTime() - Date.now()) / DAY))
          : 0,
  };
  const m = business.messages;
  const tpl =
    reason === "cumpleanos" ? m.cumpleanos
    : reason === "te-extranamos" ? m.teExtranamos
    : reason === "cerca-premio" ? m.cercaPremio
    : reason === "bienvenida" ? m.bienvenida
    : reason === "paquete-bajo" ? m.paqueteBajo
    : reason === "paquete-vence" ? m.paqueteVence
    : reason === "saldo-vence" ? m.saldoVence ?? "¡Hola {nombre}! Tus {saldo} en {negocio} vencen en {dias} días."
    : reason === "queja" ? "Hola {nombre}, soy de {negocio}. Leímos tu comentario y queremos compensarte. ¿Nos das otra oportunidad?"
    : "¡Hola {nombre}! Te saludamos de {negocio}.";
  return fillTemplate(tpl, vars);
}

/** El texto sugerido para un aviso por la cartera.
 *
 *  No es el de WhatsApp. Ahí cabe un saludo con nombre; aquí es una línea que
 *  aparece en la pantalla de bloqueo, debajo del nombre del negocio, que la
 *  cartera ya pone. Saludar otra vez y repetir el local es gastar las dos
 *  únicas líneas que se leen.
 *
 *  Con una sola persona se puede ser exacto ("te falta 1 sello"); con una
 *  lista, el texto tiene que valerle a todos. */
export function avisoCartera(business: Business, reason: ContactReason, s?: CustomerStats): string {
  const L = business.loyalty;
  const uno = (x: string, varios: string) => (s ? x : varios);
  if (s) {
    const g = goalFor(L);
    const have = L.mecanica === "cashback" ? s.customer.saldoCentavos ?? 0 : s.customer.stamps;
    const left = Math.max(0, g - have);
    const falta =
      L.mecanica === "cashback"
        ? `te faltan ${mxnC(left)}`
        : L.mecanica === "puntos"
          ? `te faltan ${left} puntos`
          : left === 1
            ? `te falta 1 ${L.unidad}`
            : `te faltan ${left} ${unidadPlural(L.unidad)}`;
    if (reason === "cerca-premio") return `Ya casi: ${falta} para ${L.reward || "tu recompensa"}.`;
    if (reason === "saldo-vence" && s.expiry) {
      const d = s.expiry.inDays;
      return `${amountText(L, s.expiry.amount)} ${d === 0 ? "vencen hoy" : d === 1 ? "vencen mañana" : `vencen en ${d} días`}. Ven a usarlos.`;
    }
  }
  switch (reason) {
    case "cumpleanos":
      return uno("¡Feliz cumpleaños! Pasa por tu regalo.", "¡Feliz cumpleaños! Pasa por tu regalo.");
    case "cerca-premio":
      return `Ya casi llegas a ${L.reward || "tu recompensa"}. Te esperamos.`;
    case "saldo-vence":
      return uno("Tu saldo está por vencer. Ven a usarlo.", "Su saldo está por vencer. Los esperamos.");
    case "te-extranamos":
      return "Te echamos de menos. Tu tarjeta te espera.";
    case "bienvenida":
      return "Gracias por tu primera visita. Tu tarjeta ya está lista.";
    case "paquete-bajo":
      return "Te quedan pocas sesiones de tu paquete.";
    case "paquete-vence":
      return "Tu paquete está por vencer. Agenda tus sesiones.";
    default:
      return "";
  }
}

export function waLink(phone: string, text: string) {
  return telWhatsApp(phone, text);
}

export function relDays(d?: Date, now = new Date()) {
  if (!d) return "sin visitas";
  const n = daysBetween(d, now);
  if (n <= 0) return "hoy";
  if (n === 1) return "ayer";
  return `hace ${n} días`;
}

export const mxn = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n);

// ---------- Auditoría por empleado ----------

export interface StaffRow {
  name: string;
  today: number;
  avgDaily: number; // promedio de días con actividad, últimos 30 días sin contar hoy
  last30: number;
  earned30: number; // sellos/puntos/centavos dados
  undone30: number;
  redemptions30: number;
  flagged: boolean;
}

export function staffReport(db: DB, now = new Date()): StaffRow[] {
  const from = now.getTime() - 30 * DAY;
  const today = now.toDateString();
  const names = new Set<string>(db.business.staff);
  db.allVisits.forEach((v) => names.add(v.staff));
  const factor = db.business.rules.alertaFactor;
  return [...names]
    .map((name) => {
      const mine = db.allVisits.filter((v) => v.staff === name && new Date(v.at).getTime() >= from);
      const valid = mine.filter((v) => !v.undoneAt);
      const todayN = valid.filter((v) => new Date(v.at).toDateString() === today).length;
      const past = valid.filter((v) => new Date(v.at).toDateString() !== today);
      const days = new Set(past.map((v) => new Date(v.at).toDateString())).size;
      const avgDaily = days ? past.length / days : 0;
      return {
        name,
        today: todayN,
        avgDaily: Math.round(avgDaily * 10) / 10,
        last30: valid.length,
        earned30: valid.filter((v) => !v.packageId).reduce((s, v) => s + v.stamps, 0),
        undone30: mine.length - valid.length,
        redemptions30: db.redemptions.filter((r) => r.staff === name && new Date(r.at).getTime() >= from).length,
        flagged: todayN >= 5 && (avgDaily === 0 || todayN > avgDaily * factor),
      };
    })
    .sort((a, b) => b.last30 - a.last30);
}
