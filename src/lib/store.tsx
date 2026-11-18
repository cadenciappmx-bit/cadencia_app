"use client";

// Almacén local del prototipo. Guarda todo en localStorage del navegador
// para poder probar los flujos sin backend. Cuando conectemos Supabase,
// estas mismas acciones se vuelven llamadas a la base de datos.
//
// Es un "external store" con useSyncExternalStore: en el servidor y durante la
// hidratación todos ven el estado vacío; después React cambia al estado real.
//
// Varios negocios conviven en la base; las pantallas ven solo el negocio activo
// (`db`), como si cada uno tuviera su propia cuenta.

import { useSyncExternalStore } from "react";
import { createSeed, DB_VERSION, demoBusinesses } from "./seed";
import { newId } from "./giros";
import type {
  Business, ContactLog, Customer, CustomerPackage, DB, FullDB, LoyaltyConfig, Redemption, Review, TapEvent, Visit,
} from "./types";
import { amountText, canRedeem, checkVisit, convertBalance, expiryInfo, mxnC } from "./loyalty";

const KEY = "cadencia.db.v1";
const ME_KEY = "cadencia.me.v2"; // { [businessId]: customerId } — la tarjeta "en este teléfono"

interface State {
  full: FullDB;
  me: Record<string, string>;
  view: DB; // negocio activo, ya filtrado
}

function scope(full: FullDB, businessId = full.activeBusinessId): DB {
  const business = full.businesses.find((b) => b.id === businessId) ?? full.businesses[0];
  const customers = full.customers.filter((c) => c.businessId === business.id);
  const ids = new Set(customers.map((c) => c.id));
  return {
    business,
    customers,
    visits: full.visits.filter((v) => ids.has(v.customerId) && !v.undoneAt),
    allVisits: full.visits.filter((v) => ids.has(v.customerId)),
    redemptions: full.redemptions.filter((r) => ids.has(r.customerId)),
    packages: full.packages.filter((p) => ids.has(p.customerId)),
    contacts: full.contacts.filter((c) => ids.has(c.customerId)),
    reviews: full.reviews.filter((r) => r.businessId === business.id),
    taps: full.taps.filter((t) => t.businessId === business.id),
  };
}

const emptyFull: FullDB = {
  version: DB_VERSION,
  activeBusinessId: "biz_nogal",
  businesses: [demoBusinesses()[0]],
  customers: [],
  visits: [],
  redemptions: [],
  packages: [],
  reviews: [],
  contacts: [],
  taps: [],
};
const EMPTY: State = { full: emptyFull, me: {}, view: scope(emptyFull) };

let state: State | null = null;
const listeners = new Set<() => void>();

function loadFull(): FullDB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const db = JSON.parse(raw) as FullDB;
      if (db.version === DB_VERSION) return db;
    }
  } catch {}
  return createSeed();
}

function readMe(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(ME_KEY) ?? "{}");
  } catch {
    return {};
  }
}

const build = (full: FullDB, me: Record<string, string>): State => ({ full, me, view: scope(full) });

// Quita el saldo vencido según la configuración de cada negocio y lo deja
// registrado. Sin servidor todavía, se corre al abrir la app y al guardar ajustes.
function applyExpirations(full: FullDB): FullDB {
  const now = Date.now();
  const removed: Redemption[] = [];
  const customers = full.customers.map((c) => {
    const b = full.businesses.find((x) => x.id === c.businessId);
    if (!b?.loyalty.vence.activo) return c;
    const { expired } = expiryInfo(b, c, full.visits, now);
    if (expired <= 0) return c;
    const isCash = b.loyalty.mecanica === "cashback";
    removed.push({
      id: newId("r"),
      customerId: c.id,
      at: new Date(now).toISOString(),
      reward: `Vencieron ${amountText(b.loyalty, expired)}`,
      tipo: "vencimiento",
      ...(isCash ? { centavos: expired } : { puntos: expired }),
    });
    return isCash ? { ...c, saldoCentavos: c.saldoCentavos - expired } : { ...c, stamps: c.stamps - expired };
  });
  return removed.length ? { ...full, customers, redemptions: [...full.redemptions, ...removed] } : full;
}

function getState(): State {
  if (!state) {
    state = build(applyExpirations(loadFull()), readMe());
    persist(state);
    // Sincroniza entre pestañas (p. ej. cliente en una pestaña, panel en otra).
    window.addEventListener("storage", (e) => {
      if (!state) return;
      try {
        if (e.key === KEY && e.newValue) state = build(JSON.parse(e.newValue), state.me);
        else if (e.key === ME_KEY) state = build(state.full, JSON.parse(e.newValue ?? "{}"));
        else return;
      } catch {
        return;
      }
      listeners.forEach((l) => l());
    });
  }
  return state;
}

function persist(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s.full));
    localStorage.setItem(ME_KEY, JSON.stringify(s.me));
  } catch {
    // Sin espacio (p. ej. un PDF muy grande) o almacenamiento bloqueado: seguimos en memoria.
  }
}

function set(fn: (s: State) => { full?: FullDB; me?: Record<string, string> }) {
  const cur = getState();
  const next = fn(cur);
  state = build(next.full ?? cur.full, next.me ?? cur.me);
  persist(state);
  listeners.forEach((l) => l());
}

const setFull = (fn: (f: FullDB) => FullDB) => set((s) => ({ full: fn(s.full) }));
const active = () => getState().view;

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// ---------- Acciones ----------

const OTP_TTL_MS = 10 * 60_000; // el código dura 10 minutos
const OTP_RESEND_MS = 30_000; // reenviar después de 30 segundos
const OTP_MAX_ATTEMPTS = 5;
const OTP_LOCK_MS = 10 * 60_000;
const otps = new Map<string, { code: string; sentAt: number; expiresAt: number; attempts: number; customerId: string; lockedUntil?: number }>();

export type CodeRequest =
  | { ok: true; demoCode: string; firstName: string; masked: string }
  | { ok: false; reason: string };

export type VisitResult =
  | { ok: true; visit: Visit; earn: number; capped: boolean; balance: { stamps: number; saldoCentavos: number }; canRedeem: boolean }
  | { ok: false; reason: string };

export type RedeemResult = { ok: true; redemption: Redemption } | { ok: false; reason: string };

const DAY = 86_400_000;

const actions = {
  setActiveBusiness(id: string) {
    if (getState().full.activeBusinessId === id) return;
    setFull((f) => ({ ...f, activeBusinessId: id }));
  },

  activateBySlug(slug: string): boolean {
    const b = getState().full.businesses.find((x) => x.slug === slug);
    if (!b) return false;
    actions.setActiveBusiness(b.id);
    return true;
  },

  createBusiness(b: Business) {
    setFull((f) => {
      // Asegura un slug único
      let slug = b.slug;
      let i = 2;
      while (f.businesses.some((x) => x.slug === slug)) slug = `${b.slug}-${i++}`;
      return { ...f, businesses: [...f.businesses, { ...b, slug }], activeBusinessId: b.id };
    });
    return getState().view.business;
  },

  updateBusiness(patch: Partial<Business>) {
    const id = active().business.id;
    setFull((f) => ({ ...f, businesses: f.businesses.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  },

  setMe(id: string | null) {
    const bid = active().business.id;
    set((s) => {
      const me = { ...s.me };
      if (id) me[bid] = id;
      else delete me[bid];
      return { me };
    });
  },

  // Inscripción. Si el número ya tiene tarjeta, NO entra directo: debe verificar con código.
  join(data: { name: string; phone: string; birthday: string }): { ok: true; customer: Customer } | { ok: false; exists: true } {
    const { customers, business } = active();
    const phone = data.phone.replace(/\D/g, "").slice(-10);
    if (customers.some((c) => c.phone === phone)) return { ok: false, exists: true };
    const c: Customer = {
      id: newId("c"),
      businessId: business.id,
      code: String(Math.floor(100000 + Math.random() * 900000)),
      name: data.name.trim(),
      phone,
      birthday: data.birthday,
      joinedAt: new Date().toISOString(),
      acceptedPrivacy: true,
      stamps: 0,
      saldoCentavos: 0,
    };
    set((s) => ({ full: { ...s.full, customers: [...s.full.customers, c] }, me: { ...s.me, [business.id]: c.id } }));
    return { ok: true, customer: c };
  },

  // ---------- Verificación por código (simulada en el prototipo) ----------
  // En producción el código se genera y valida en el servidor y llega por SMS o WhatsApp.
  // Aquí se devuelve para mostrarlo en pantalla como "código de prueba".
  requestCode(rawPhone: string): CodeRequest {
    const { customers, business } = active();
    const phone = rawPhone.replace(/\D/g, "").slice(-10);
    if (phone.length !== 10) return { ok: false, reason: "Escribe tu celular de 10 dígitos." };
    const c = customers.find((x) => x.phone === phone);
    if (!c) return { ok: false, reason: "notfound" };
    const key = `${business.id}:${phone}`;
    const prev = otps.get(key);
    const now = Date.now();
    if (prev?.lockedUntil && prev.lockedUntil > now)
      return { ok: false, reason: `Demasiados intentos. Prueba de nuevo en ${Math.ceil((prev.lockedUntil - now) / 60000)} min.` };
    if (prev && now - prev.sentAt < OTP_RESEND_MS)
      return { ok: false, reason: `Espera ${Math.ceil((OTP_RESEND_MS - (now - prev.sentAt)) / 1000)} segundos para pedir otro código.` };
    const code = String(Math.floor(100000 + Math.random() * 900000));
    otps.set(key, { code, sentAt: now, expiresAt: now + OTP_TTL_MS, attempts: 0, customerId: c.id });
    return { ok: true, demoCode: code, firstName: c.name.split(" ")[0], masked: `${phone.slice(0, 3)} ••• ${phone.slice(-4)}` };
  },

  verifyCode(rawPhone: string, code: string): { ok: true; customer: Customer } | { ok: false; reason: string } {
    const { customers, business } = active();
    const phone = rawPhone.replace(/\D/g, "").slice(-10);
    const key = `${business.id}:${phone}`;
    const o = otps.get(key);
    const now = Date.now();
    if (!o) return { ok: false, reason: "Pide un código primero." };
    if (o.lockedUntil && o.lockedUntil > now) return { ok: false, reason: "Demasiados intentos. Espera unos minutos." };
    if (now > o.expiresAt) return { ok: false, reason: "El código venció. Pide uno nuevo." };
    if (code.replace(/\D/g, "") !== o.code) {
      o.attempts += 1;
      if (o.attempts >= OTP_MAX_ATTEMPTS) {
        o.lockedUntil = now + OTP_LOCK_MS;
        return { ok: false, reason: "Demasiados intentos. Espera 10 minutos y pide otro código." };
      }
      return { ok: false, reason: `Código incorrecto. Te quedan ${OTP_MAX_ATTEMPTS - o.attempts} intentos.` };
    }
    otps.delete(key);
    const c = customers.find((x) => x.id === o.customerId);
    if (!c) return { ok: false, reason: "No encontramos la tarjeta." };
    actions.setMe(c.id);
    return { ok: true, customer: c };
  },

  // Registra una visita aplicando las reglas del negocio (antitrampas incluidas).
  addVisit(customerId: string, opts: { spent?: number; ticket?: string; staff?: string } = {}): VisitResult {
    const { customers, visits, business } = active();
    const c = customers.find((x) => x.id === customerId);
    if (!c) return { ok: false, reason: "Cliente no encontrado." };
    const today = new Date().toDateString();
    const todayVisits = visits.filter(
      (v) => v.customerId === customerId && !v.packageId && new Date(v.at).toDateString() === today,
    ).length;
    const check = checkVisit(business, { spent: opts.spent, ticket: opts.ticket }, { todayVisits, visits });
    if (!check.ok) return check;
    const isCash = business.loyalty.mecanica === "cashback";
    const next = {
      stamps: isCash ? c.stamps : c.stamps + check.earn,
      saldoCentavos: isCash ? (c.saldoCentavos ?? 0) + check.earn : c.saldoCentavos ?? 0,
    };
    const visit: Visit = {
      id: newId("v"),
      customerId,
      at: new Date().toISOString(),
      spent: opts.spent,
      stamps: check.earn,
      staff: opts.staff ?? business.staff[0] ?? "Personal",
      ticket: opts.ticket?.trim() || undefined,
    };
    setFull((f) => ({
      ...f,
      customers: f.customers.map((x) => (x.id === customerId ? { ...x, ...next } : x)),
      visits: [...f.visits, visit],
    }));
    return { ok: true, visit, earn: check.earn, capped: check.capped, balance: next, canRedeem: canRedeem(business, next) };
  },

  // Deshacer un movimiento dentro de la ventana permitida. Queda en el historial.
  undoVisit(visitId: string, by = "Personal"): { ok: true } | { ok: false; reason: string } {
    const { allVisits, customers, business, packages } = active();
    const v = allVisits.find((x) => x.id === visitId);
    if (!v || v.undoneAt) return { ok: false, reason: "Ese movimiento ya no existe." };
    const mins = (Date.now() - new Date(v.at).getTime()) / 60000;
    if (mins > business.rules.deshacerMinutos)
      return { ok: false, reason: `Solo se puede deshacer en los primeros ${business.rules.deshacerMinutos} minutos.` };
    const c = customers.find((x) => x.id === v.customerId);
    if (!c) return { ok: false, reason: "Cliente no encontrado." };
    const isCash = business.loyalty.mecanica === "cashback";
    const patchC = v.packageId
      ? {}
      : isCash
        ? { saldoCentavos: Math.max(0, (c.saldoCentavos ?? 0) - v.stamps) }
        : { stamps: Math.max(0, c.stamps - v.stamps) };
    const pkg = v.packageId ? packages.find((p) => p.id === v.packageId) : undefined;
    setFull((f) => ({
      ...f,
      customers: f.customers.map((x) => (x.id === c.id ? { ...x, ...patchC } : x)),
      packages: pkg ? f.packages.map((p) => (p.id === pkg.id ? { ...p, remaining: Math.min(p.total, p.remaining + 1) } : p)) : f.packages,
      visits: f.visits.map((x) => (x.id === v.id ? { ...x, undoneAt: new Date().toISOString(), undoneBy: by } : x)),
    }));
    return { ok: true };
  },

  // Canje: premio fijo, descuento con puntos o uso de saldo de cashback.
  // `amount` = puntos a usar (descuento) o centavos a usar (cashback); sin él usa todo lo disponible.
  redeem(customerId: string, opts: { amount?: number; staff?: string } = {}): RedeemResult {
    const { customers, business } = active();
    const L = business.loyalty;
    const c = customers.find((x) => x.id === customerId);
    if (!c) return { ok: false, reason: "Cliente no encontrado." };
    if (!canRedeem(business, c)) return { ok: false, reason: "Todavía no le alcanza para canjear." };
    let patchC: Partial<Customer>;
    let r: Redemption;
    const base = { id: newId("r"), customerId, at: new Date().toISOString(), staff: opts.staff };
    if (L.mecanica === "cashback") {
      const use = Math.min(c.saldoCentavos, Math.max(L.minSaldoUsoCentavos, opts.amount ?? c.saldoCentavos));
      patchC = { saldoCentavos: c.saldoCentavos - use };
      r = { ...base, reward: `Saldo usado: ${mxnC(use)}`, centavos: use };
    } else if (L.mecanica === "puntos" && L.canje === "descuento") {
      const use = Math.min(c.stamps, Math.max(L.minPuntosCanje, opts.amount ?? c.stamps));
      patchC = { stamps: c.stamps - use };
      r = { ...base, reward: `Descuento de ${mxnC(use * L.valorPuntoCentavos)}`, puntos: use, centavos: use * L.valorPuntoCentavos };
    } else {
      patchC = { stamps: c.stamps - L.goal };
      r = { ...base, reward: L.reward, puntos: L.mecanica === "puntos" ? L.goal : undefined };
    }
    setFull((f) => ({
      ...f,
      customers: f.customers.map((x) => (x.id === customerId ? { ...x, ...patchC } : x)),
      redemptions: [...f.redemptions, r],
    }));
    return { ok: true, redemption: r };
  },

  // Cambia la configuración del programa. Si cambia la forma de ganar,
  // convierte (o reinicia) el saldo de cada cliente para no perderlo.
  changeLoyalty(loyalty: LoyaltyConfig, conversion: { mode: "convertir"; ticketRef: number } | { mode: "reiniciar" } | { mode: "mantener" }) {
    const { business, customers } = active();
    const from = business.loyalty;
    const ids = new Set(customers.map((c) => c.id));
    setFull((f) => ({
      ...f,
      businesses: f.businesses.map((b) => (b.id === business.id ? { ...b, loyalty } : b)),
      customers:
        conversion.mode === "mantener"
          ? f.customers
          : f.customers.map((c) => {
              if (!ids.has(c.id)) return c;
              if (conversion.mode === "reiniciar") return { ...c, stamps: 0, saldoCentavos: 0 };
              return { ...c, ...convertBalance(from, loyalty, c, conversion.ticketRef) };
            }),
    }));
    setFull(applyExpirations);
  },

  runExpirations() {
    const before = getState().full;
    const after = applyExpirations(before);
    if (after !== before) setFull(() => after);
  },

  // Paquetes de sesiones con saldo y vencimiento
  sellPackage(customerId: string, packageId: string): CustomerPackage | null {
    const def = active().business.packages.find((p) => p.id === packageId);
    if (!def) return null;
    const now = Date.now();
    const cp: CustomerPackage = {
      id: newId("cp"),
      customerId,
      packageId,
      name: def.name,
      total: def.sessions,
      remaining: def.sessions,
      purchasedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + def.validDays * DAY).toISOString(),
    };
    setFull((f) => ({ ...f, packages: [...f.packages, cp] }));
    return cp;
  },

  consumeSession(customerPackageId: string, staff = "Ana"): { ok: true; remaining: number } | { ok: false; reason: string } {
    const cp = active().packages.find((p) => p.id === customerPackageId);
    if (!cp) return { ok: false, reason: "Paquete no encontrado" };
    if (cp.remaining <= 0) return { ok: false, reason: "El paquete ya no tiene sesiones" };
    if (new Date(cp.expiresAt).getTime() < Date.now()) return { ok: false, reason: "El paquete ya venció" };
    const remaining = cp.remaining - 1;
    setFull((f) => ({
      ...f,
      packages: f.packages.map((p) => (p.id === cp.id ? { ...p, remaining } : p)),
      visits: [
        ...f.visits,
        { id: newId("v"), customerId: cp.customerId, at: new Date().toISOString(), stamps: 0, staff, packageId: cp.id },
      ],
    }));
    return { ok: true, remaining };
  },

  addReview(r: Omit<Review, "id" | "at" | "businessId">): Review {
    const review: Review = { ...r, businessId: active().business.id, id: newId("rv"), at: new Date().toISOString() };
    setFull((f) => ({ ...f, reviews: [...f.reviews, review] }));
    return review;
  },

  resolveReview(id: string) {
    setFull((f) => ({ ...f, reviews: f.reviews.map((r) => (r.id === id ? { ...r, resolvedAt: new Date().toISOString() } : r)) }));
  },

  logContact(c: Omit<ContactLog, "id" | "at">) {
    setFull((f) => ({ ...f, contacts: [...f.contacts, { ...c, id: newId("ct"), at: new Date().toISOString() }] }));
  },

  // "El dueño puede corregirlo con un toque" si en realidad no envió el mensaje.
  undoContact(customerId: string) {
    setFull((f) => {
      const mine = f.contacts.filter((c) => c.customerId === customerId).sort((a, b) => b.at.localeCompare(a.at));
      if (!mine[0]) return f;
      return { ...f, contacts: f.contacts.filter((c) => c.id !== mine[0].id) };
    });
  },

  tap(button: TapEvent["button"]) {
    const businessId = active().business.id;
    setFull((f) => ({ ...f, taps: [...f.taps, { businessId, at: new Date().toISOString(), button }] }));
  },

  reset() {
    set(() => ({ full: createSeed(), me: {} }));
  },
};

const getServerState = () => EMPTY;
const getReady = () => true;
const getServerReady = () => false;

export function useStore() {
  const s = useSyncExternalStore(subscribe, getState, getServerState);
  const ready = useSyncExternalStore(subscribe, getReady, getServerReady);
  return {
    ready,
    db: s.view,
    businesses: s.full.businesses,
    meId: s.me[s.view.business.id] ?? null,
    ...actions,
  };
}

// Se mantiene por compatibilidad con el layout raíz.
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
