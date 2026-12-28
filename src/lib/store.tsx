/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

// Almacén de la app. La DEMO guarda todo en localStorage del navegador;
// el MODO REAL (más abajo) usa Supabase con las mismas acciones.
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
  Aviso, Business, CodigoDeAlta, ContactLog, Customer, CustomerPackage, DB, FechaEspecial, FechaProxima, FullDB,
  LoyaltyConfig, NegocioEnPlataforma,
  CobroEnPlataforma, PagoEnPlataforma, Redemption, Review, TapEvent, Visit,
} from "./types";
import { amountText, canRedeem, checkVisit, convertBalance, expiryInfo, mxnC, premiosDe, sellosDeBienvenida } from "./loyalty";
import { diasAFecha } from "./analytics";
import { enNativo } from "./nativo";
import { supabase, supabaseConfigured } from "./supabase/client";
import type { Renglon } from "./lotes";
import type { LoteFila, LoteRenglon, LoteRespuesta } from "./types";
import { businessToRow, loadOwnerData, loadPublicData } from "./remote";
import { huellaTarjeta } from "./huella-tarjeta";

// --- fechas especiales: lo que manda la base y lo que recibe la app ---------
interface FilaFecha {
  id: string;
  etiqueta: string;
  mes: number;
  dia: number;
  anio?: number | null;
  notas?: string | null;
  en_dias?: number;
}
interface FilaFechaProxima extends FilaFecha {
  cliente_id: string;
  cliente: string;
  codigo: string;
  telefono_final: string;
  cumple_anios?: number | null;
}

interface FilaResumen {
  nombre: string;
  telefono_final: string;
  saldo: number;
  saldo_centavos: number;
  visitas: number;
  canjes: number;
  fechas: number;
  paquetes: number;
  pases: number;
}

/** Lo que un cliente perdería al borrarlo. Lo cuenta el servidor. */
export interface ResumenCliente {
  nombre: string;
  telefonoFinal: string;
  saldo: number;
  saldoCentavos: number;
  visitas: number;
  canjes: number;
  fechas: number;
  paquetes: number;
  pases: number;
}

/** Lo que se manda a guardar. Sin `id` es una fecha nueva. */
export interface FechaNueva {
  id?: string;
  etiqueta: string;
  mes: number;
  dia: number;
  anio?: number | null;
  notas?: string | null;
}

/** La base ya manda `en_dias` calculado en la zona del negocio; cuando se lee
 *  la tabla directo no viene, y ahí se cuenta aquí con el mismo criterio. */
const aFecha = (f: FilaFecha, ahora?: Date): FechaEspecial => ({
  id: f.id,
  etiqueta: f.etiqueta,
  mes: f.mes,
  dia: f.dia,
  anio: f.anio ?? null,
  notas: f.notas ?? null,
  enDias: f.en_dias ?? diasAFecha(f.mes, f.dia, ahora ?? new Date()),
});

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

// El código de respaldo, el que el personal dicta de viva voz. Ya nadie lo
// puede pedir desde fuera: solo lo crea el mostrador.
const OTP_MAX_ATTEMPTS = 5;
const OTP_LOCK_MS = 10 * 60_000;
const otps = new Map<string, { code: string; sentAt: number; expiresAt: number; attempts: number; customerId: string; lockedUntil?: number }>();

// Las entregas del demo.
//
// En la app de verdad viven en la base: el mostrador crea una y el teléfono
// del cliente, que es otro aparato, la recoge. En el demo no hay servidor y
// los "tres iPhones" son tres pestañas del mismo navegador, así que se guardan
// donde las tres puedan verlas.
const LLAVE_ENTREGAS = "cadencia.entregas.v1";

function leerEntregas(): Record<string, { customerId: string; vence: number }> {
  try {
    return JSON.parse(localStorage.getItem(LLAVE_ENTREGAS) ?? "{}");
  } catch {
    return {};
  }
}
function guardarEntregas(e: Record<string, { customerId: string; vence: number }>) {
  try {
    localStorage.setItem(LLAVE_ENTREGAS, JSON.stringify(e));
  } catch {}
}

export type Entrega =
  | { ok: true; codigo: string; vence: string; por: string; nombre: string }
  | { ok: false; reason: string };

export type CodeRequest =
  | { ok: true; demoCode: string; firstName: string; masked: string }
  | { ok: false; reason: string };

export type VisitResult =
  | { ok: true; visit: Visit; earn: number; capped: boolean; balance: { stamps: number; saldoCentavos: number }; canRedeem: boolean }
  | { ok: false; reason: string };

export type RedeemResult = { ok: true; redemption: Redemption } | { ok: false; reason: string };

const DAY = 86_400_000;

// Mismo trato que en el servidor: con "+" el número ya trae su lada; sin él,
// se le pone la del negocio.
function telDe(raw: string, lada?: string): string {
  const d = (raw ?? "").replace(/\D/g, "");
  if (!d) return "";
  return ((raw ?? "").trim().startsWith("+") ? d : `${(lada || "52").replace(/\D/g, "")}${d}`).slice(0, 15);
}

const local = {
  setActiveBusiness(id: string) {
    if (getState().full.activeBusinessId === id) return;
    setFull((f) => ({ ...f, activeBusinessId: id }));
  },

  activateBySlug(slug: string): boolean {
    const b = getState().full.businesses.find((x) => x.slug === slug);
    if (!b) return false;
    local.setActiveBusiness(b.id);
    return true;
  },

  // En la demo no hay código que valga: el alta de mentiras no pide nada.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  createBusiness(b: Business, codigo?: string) {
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
    const phone = telDe(data.phone, active().business.lada);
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
      // La tarjeta puede nacer con sellos puestos, si el negocio lo prendió.
      // La misma regla que aplica el servidor en `unirse`; aquí vale para la
      // demo y para la vista previa.
      stamps: sellosDeBienvenida(business.loyalty),
      saldoCentavos: 0,
    };
    set((s) => ({ full: { ...s.full, customers: [...s.full.customers, c] }, me: { ...s.me, [business.id]: c.id } }));
    return { ok: true, customer: c };
  },

  // ---------- Devolverle la tarjeta a alguien (simulado en el prototipo) ----------
  // En la app de verdad esto lo hace el servidor: el personal pone su PIN y
  // sale una entrega de un solo uso que caduca a los diez minutos.
  entregarTarjeta(customerId: string): Entrega {
    const { customers } = active();
    const c = customers.find((x) => x.id === customerId);
    if (!c) return { ok: false, reason: "No encontramos a esa persona." };
    const codigo = Array.from({ length: 4 }, () => Math.random().toString(16).slice(2, 10)).join("").slice(0, 32);
    const todas = leerEntregas();
    todas[codigo] = { customerId: c.id, vence: Date.now() + 10 * 60_000 };
    guardarEntregas(todas);
    return {
      ok: true,
      codigo,
      vence: new Date(Date.now() + 10 * 60_000).toISOString(),
      por: "Personal",
      nombre: c.name.split(" ")[0],
    };
  },

  recogerTarjeta(codigo: string): { ok: true; nombre: string } | { ok: false; reason: string } {
    const todas = leerEntregas();
    const e = todas[codigo];
    if (!e) return { ok: false, reason: "Este código ya no sirve. Pídele al personal que te la vuelva a dar." };
    if (Date.now() > e.vence) return { ok: false, reason: "Este código se venció. Pídele al personal uno nuevo." };
    delete todas[codigo];
    guardarEntregas(todas);
    const c = active().customers.find((x) => x.id === e.customerId);
    if (!c) return { ok: false, reason: "No encontramos esa tarjeta." };
    api.setMe(c.id);
    return { ok: true, nombre: c.name.split(" ")[0] };
  },

  // El personal entrega un código de viva voz para que el cliente entre
  // desde otro teléfono, y puede corregirle el número.
  deliverCode(customerId: string): { ok: true; code: string; minutos: number } | { ok: false; reason: string } {
    const { customers, business } = active();
    const c = customers.find((x) => x.id === customerId);
    if (!c) return { ok: false, reason: "No encontramos a ese cliente." };
    const code = String(Math.floor(100000 + Math.random() * 900000));
    otps.set(`${business.id}:${c.phone}`, { code, sentAt: Date.now(), expiresAt: Date.now() + 15 * 60_000, attempts: 0, customerId: c.id });
    return { ok: true, code, minutos: 15 };
  },

  changePhone(customerId: string, raw: string): { ok: true } | { ok: false; reason: string } {
    const { customers, business } = active();
    const phone = telDe(raw, business.lada);
    const c = customers.find((x) => x.id === customerId);
    if (!c) return { ok: false, reason: "No encontramos a ese cliente." };
    if (phone.length < 8) return { ok: false, reason: "Ese número está incompleto." };
    if (phone === c.phone) return { ok: false, reason: "Ese ya es su número." };
    if (customers.some((x) => x.id !== c.id && x.phone === phone)) return { ok: false, reason: "Otro cliente ya tiene ese número." };
    setFull((f) => ({ ...f, customers: f.customers.map((x) => (x.id === c.id ? { ...x, phone } : x)) }));
    otps.delete(`${business.id}:${c.phone}`);
    return { ok: true };
  },

  verifyCode(rawPhone: string, code: string): { ok: true; customer: Customer } | { ok: false; reason: string } {
    const { customers, business } = active();
    const phone = telDe(rawPhone, business.lada);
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
    local.setMe(c.id);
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
  redeem(customerId: string, opts: { amount?: number; staff?: string; premio?: number } = {}): RedeemResult {
    const { customers, business } = active();
    const L = business.loyalty;
    const c = customers.find((x) => x.id === customerId);
    if (!c) return { ok: false, reason: "Cliente no encontrado." };

    // Un premio del camino no gasta sellos: solo se marca como entregado.
    if (opts.premio != null) {
      const p = premiosDe(L).find((x) => x.en === opts.premio);
      if (!p) return { ok: false, reason: "Ese premio no está en tu programa." };
      if (c.stamps < p.en) return { ok: false, reason: "Todavía no llega a esa visita." };
      if ((c.premiosUsados ?? []).includes(p.en)) return { ok: false, reason: "Ese premio ya se lo diste en esta tarjeta." };
      const rp: Redemption = { id: newId("r"), customerId, at: new Date().toISOString(), staff: opts.staff, reward: p.que, puntos: 0 };
      setFull((f) => ({
        ...f,
        customers: f.customers.map((x) => (x.id === customerId ? { ...x, premiosUsados: [...(x.premiosUsados ?? []), p.en] } : x)),
        redemptions: [...f.redemptions, rp],
      }));
      return { ok: true, redemption: rp };
    }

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
      // Al cerrar la tarjeta, los premios del camino empiezan de nuevo.
      patchC = { stamps: c.stamps - L.goal, premiosUsados: [] };
      r = { ...base, reward: L.reward, puntos: L.goal };
    }
    setFull((f) => ({
      ...f,
      customers: f.customers.map((x) => (x.id === customerId ? { ...x, ...patchC } : x)),
      redemptions: [...f.redemptions, r],
    }));
    return { ok: true, redemption: r };
  },

  undoRedeem(id: string, by = "Personal"): { ok: true } | { ok: false; reason: string } {
    const { business, redemptions } = active();
    const r = redemptions.find((x) => x.id === id);
    if (!r || r.undoneAt) return { ok: false, reason: "Ese movimiento ya no existe." };
    if (r.tipo === "vencimiento") return { ok: false, reason: "Los vencimientos no se deshacen desde aquí." };
    const mins = (Date.now() - new Date(r.at).getTime()) / 60000;
    if (mins > business.rules.deshacerMinutos)
      return { ok: false, reason: `Solo se puede deshacer en los primeros ${business.rules.deshacerMinutos} minutos.` };
    const esCash = business.loyalty.mecanica === "cashback";
    const devuelto = (esCash ? r.centavos : r.puntos) ?? 0;
    setFull((f) => ({
      ...f,
      redemptions: f.redemptions.map((x) => (x.id === id ? { ...x, undoneAt: new Date().toISOString(), undoneBy: by } : x)),
      customers: f.customers.map((x) =>
        x.id === r.customerId
          ? esCash
            ? { ...x, saldoCentavos: (x.saldoCentavos ?? 0) + devuelto }
            : { ...x, stamps: x.stamps + devuelto }
          : x,
      ),
    }));
    return { ok: true };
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

  async enviarAviso(texto: string, dias = 7): Promise<{ ok: true; google: string; apple: number } | { ok: false; reason: string }> {
    const t = texto.trim();
    if (t.length < 3) return { ok: false, reason: "Escribe el aviso." };
    const hasta = new Date(Date.now() + Math.max(1, dias) * 86_400_000).toISOString();
    local.updateBusiness({ aviso: { texto: t, hasta, enviado: new Date().toISOString() } });
    return { ok: true, google: "demo", apple: 0 };
  },

  avisos(): Aviso[] {
    const b = active().business;
    return b.aviso ? [{ id: "demo", texto: b.aviso.texto, hasta: b.aviso.hasta, enviadoEn: b.aviso.enviado }] : [];
  },

  // En la demo solo hay un aviso a la vez, así que no hace falta el id.
  // En la demo las sucursales viven en el negocio, como todo lo demás.
  async guardarSucursal(x: { id?: string; name: string; address?: string; coords?: { lat: number; lng: number } }) {
    const lista = active().business.sucursales ?? [];
    // La clave la hace la base en el modo real; aquí se imita para que la
    // demo enseñe lo mismo, incluido el stand de cada sucursal.
    const vieja = lista.find((s) => s.id === x.id);
    const delNombre =
      x.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "local";
    const clave = vieja?.clave ?? delNombre;
    const una = { id: x.id ?? newId("suc"), clave, name: x.name, address: x.address, coords: x.coords, activa: true };
    local.updateBusiness({ sucursales: x.id ? lista.map((s) => (s.id === x.id ? { ...s, ...una } : s)) : [...lista, una] });
    return { ok: true as const };
  },
  async cerrarSucursal(id: string) {
    local.updateBusiness({
      sucursales: (active().business.sucursales ?? []).map((s) => (s.id === id ? { ...s, activa: false } : s)),
    });
    return { ok: true as const };
  },
  async asignarPersonal(personalId: string, sucursalId: string | null) {
    local.updateBusiness({
      staffMembers: (active().business.staffMembers ?? []).map((m) =>
        m.id === personalId ? { ...m, sucursalId: sucursalId ?? undefined } : m,
      ),
    });
    return { ok: true as const };
  },
  async accesos(): Promise<Acceso[]> {
    return [{ userId: "demo", email: "tú", name: "Dueño", rol: "dueno", desde: new Date().toISOString() }];
  },
  // En la demo no hay cuentas de verdad: el código es de adorno y no hay a
  // quién quitarle nada.
  async invitar() {
    return { ok: true as const, codigo: "DEMO12" };
  },
  async quitarAcceso() {
    return { ok: false as const, reason: "En la demo no hay cuentas que quitar." };
  },

  async avisarPersonal(ids: string[], texto: string, dias = 7): Promise<{ ok: true; avisados: number; esperando: number } | { ok: false; reason: string }> {
    const t = texto.trim();
    if (t.length < 3) return { ok: false, reason: "Escribe el aviso." };
    const hasta = new Date(Date.now() + Math.max(1, dias) * 86_400_000).toISOString();
    setFull((f) => ({
      ...f,
      customers: f.customers.map((c) =>
        ids.includes(c.id) ? { ...c, aviso: { texto: t, hasta, enviado: new Date().toISOString() } } : c,
      ),
    }));
    return { ok: true, avisados: ids.length, esperando: 0 };
  },

  async borrarAviso(): Promise<{ ok: true; quitado: boolean }> {
    const a = active().business.aviso;
    const vivo = !!a && new Date(a.hasta).getTime() > Date.now();
    local.updateBusiness({ aviso: undefined });
    return { ok: true, quitado: vivo };
  },

  tap(button: TapEvent["button"]) {
    const businessId = active().business.id;
    setFull((f) => ({ ...f, taps: [...f.taps, { businessId, at: new Date().toISOString(), button }] }));
  },

  reset() {
    set(() => ({ full: createSeed(), me: {} }));
  },
};

/** Quién tiene acceso al panel de un negocio. */
export interface Acceso {
  userId: string;
  email: string;
  name: string;
  rol: "dueno" | "gerente";
  sucursalId?: string;
  desde: string;
}

// =====================================================================
// Modo real (Supabase). Las pantallas usan las mismas acciones; aquí se
// decide si van a la demo (navegador) o al servidor.
//   demo     → datos de prueba en este navegador
//   dueno    → el dueño inició sesión: sus negocios desde Supabase
//   publico  → página del local / tarjeta de un cliente de un negocio real
// =====================================================================

export type Mode = "demo" | "dueno" | "publico";

interface RemoteState {
  mode: Mode;
  full: FullDB | null;
  view: DB | null;
  meId: string | null;
  slug: string | null;
  vence?: { monto: number; en: string };
  session: { email: string; userId: string } | null;
  authChecked: boolean;
  loading: boolean;
  error: string | null;
  pin: { personalId: string; nombre: string; pin: string | null } | null; // turno del personal (solo en memoria)
}

let remote: RemoteState = {
  mode: "demo",
  full: null,
  view: null,
  meId: null,
  slug: null,
  session: null,
  authChecked: !supabaseConfigured,
  loading: false,
  error: null,
  pin: null,
};

function setRemote(patch: Partial<RemoteState>) {
  const full = patch.full !== undefined ? patch.full : remote.full;
  remote = { ...remote, ...patch, view: full && full.businesses.length ? scope(full) : null };
  listeners.forEach((l) => l());
}

// Los teléfonos de la demo (y cualquier pestaña abierta con ?demo=1) usan datos
// de prueba. La marca va en window.name, que es propio de cada marco y sobrevive
// a la navegación: con sessionStorage se contagiaba a toda la pestaña y el panel
// del dueño se quedaba en la demo.
const FORCE_DEMO_KEY = "cadencia-demo";
export function inIframe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}
function forceDemo(): boolean {
  if (typeof window === "undefined" || !supabaseConfigured) return true;
  if (inIframe()) return true; // los teléfonos de la demo cargan la app aquí
  return window.name === FORCE_DEMO_KEY;
}

// Abrir cualquier página con ?demo=1 deja esa pestaña en modo demo.
function markDemoFromUrl() {
  if (typeof window === "undefined" || inIframe() || window.name === FORCE_DEMO_KEY) return;
  try {
    sessionStorage.removeItem("cadencia.forzar-demo"); // marca vieja que se contagiaba
  } catch {}
  if (new URLSearchParams(location.search).get("demo") === "1") window.name = FORCE_DEMO_KEY;
}

// Sesión del cliente ({ [slug]: token }). Vive en una cookie que pone el
// servidor, porque Safari del iPhone borra localStorage tras unos días sin
// visitar el sitio y el cliente perdía su tarjeta. localStorage queda como
// respaldo inmediato por si falla la red.
// Pase de turno, por negocio. Guarda el PASE que emite el servidor, nunca el
// PIN: el pase caduca a las 14 horas sin usarse y se puede cerrar desde la
// base, un PIN en el teléfono no. Es lo que hace que elegir operador aguante
// una recarga, una pestaña nueva o que Safari tire la pestaña.
const TURNO_KEY = "cadencia.turno";
interface TurnoGuardado {
  personalId: string;
  nombre: string;
  pin: string;
}
const ES_PASE = /^[0-9a-f]{64}$/;

function leerTurnos(): Record<string, TurnoGuardado> {
  try {
    return JSON.parse(localStorage.getItem(TURNO_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function guardarTurno(negocioId: string, t: TurnoGuardado | null) {
  try {
    const todos = leerTurnos();
    if (t) todos[negocioId] = t;
    else delete todos[negocioId];
    localStorage.setItem(TURNO_KEY, JSON.stringify(todos));
  } catch {}
}

function olvidarTurnos() {
  try {
    localStorage.removeItem(TURNO_KEY);
  } catch {}
}

// Negocios a los que ya se les intentó restaurar el pase en esta carga, para
// no preguntar en cada recarga de datos.
const turnoProbado = new Set<string>();

const TOKENS_KEY = "cadencia.tokens";
const TOKENS_COOKIE = "cadencia_tarjetas";
let tokens: Record<string, string> | null = null;

function tokensDeCookie(): Record<string, string> {
  if (typeof document === "undefined") return {};
  const par = document.cookie.split("; ").find((c) => c.startsWith(`${TOKENS_COOKIE}=`));
  if (!par) return {};
  try {
    const obj: unknown = JSON.parse(decodeURIComponent(par.slice(TOKENS_COOKIE.length + 1)));
    return obj && typeof obj === "object" ? (obj as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function tokensDeNavegador(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function guardarTokenEnServidor(slug: string, token: string | null) {
  fetch("/api/tarjeta", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slug, token }),
    keepalive: true,
  }).catch(() => {});
}

function readTokens(): Record<string, string> {
  if (tokens) return tokens;
  const cookie = tokensDeCookie();
  const navegador = tokensDeNavegador();
  tokens = { ...navegador, ...cookie }; // manda la cookie
  // Lo que solo estaba en el navegador se sube para que ya no se pierda.
  for (const [slug, token] of Object.entries(navegador)) if (!cookie[slug]) guardarTokenEnServidor(slug, token);
  return tokens;
}

function writeToken(slug: string, token: string | null) {
  const t = readTokens();
  if (token) t[slug] = token;
  else delete t[slug];
  try {
    localStorage.setItem(TOKENS_KEY, JSON.stringify(t));
  } catch {}
  guardarTokenEnServidor(slug, token);
}

/** La pantalla de entrar, sabiendo a dónde regresar y por qué se pide. */
export const entrarYVolver = (ruta: string) => `/cuenta?sesion=cerrada&siguiente=${encodeURIComponent(ruta)}`;

// Salir a propósito no es que la sesión se caiga. La librería avisa igual en
// los dos casos, y avisa ANTES de decirle al servidor que la cierre: si ese
// aviso navegara, cancelaría la petición a medio camino.
let saliendo = false;

let authStarted = false;
function startAuth() {
  if (authStarted || !supabaseConfigured || typeof window === "undefined") return;
  authStarted = true;
  const sb = supabase();
  sb.auth.getSession().then(({ data }) => {
    const s = data.session;
    setRemote({ session: s ? { email: s.user.email ?? "", userId: s.user.id } : null, authChecked: true });
  });
  sb.auth.onAuthStateChange((_e, s) => {
    const session = s ? { email: s.user.email ?? "", userId: s.user.id } : null;
    if (saliendo || session?.userId === remote.session?.userId) return;
    // Se cerró la sesión en otra pestaña, o se venció: sacar del panel.
    if (!session && remote.mode === "dueno") {
      olvidarTurnos();
      setRemote({ session: null, pin: null, mode: "demo", full: null });
      // Recarga completa a propósito: así no queda nada de la sesión anterior
      // en memoria. Esto vive fuera de React, no hay router aquí.
      //
      // A la pantalla de entrar y no a la portada: quien estaba en el panel
      // estaba atendiendo, y lo que necesita es volver a donde iba.
      if (typeof window !== "undefined" && location.pathname.startsWith("/panel")) window.location.href = entrarYVolver(location.pathname);
      return;
    }
    setRemote(session ? { session } : { session: null, pin: null });
  });
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const rpc = async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
};

async function reloadOwner(activeId?: string) {
  const full = await loadOwnerData(activeId ?? remote.full?.activeBusinessId);
  setRemote({ full, mode: "dueno", loading: false, error: null });
  await restaurarTurno(full?.activeBusinessId);
}

/** Si este aparato traía un pase guardado y sigue vivo, se vuelve a entrar al
 *  turno sin preguntar nada. Se intenta una vez por negocio y por carga. */
async function restaurarTurno(negocioId?: string | null) {
  if (!negocioId || remote.pin || turnoProbado.has(negocioId)) return;
  turnoProbado.add(negocioId);
  const g = leerTurnos()[negocioId];
  if (!g?.pin) return;
  try {
    const v = await rpc<{ ok: boolean; nombre?: string; personal_id?: string } | null>("turno_vigente", { p_turno: g.pin });
    if (v?.ok && v.personal_id) {
      setRemote({ pin: { personalId: v.personal_id, nombre: v.nombre ?? g.nombre, pin: g.pin } });
    } else {
      guardarTurno(negocioId, null);
    }
  } catch {
    // Sin red no se borra nada: el pase puede seguir bueno.
  }
}

async function reloadPublic(slug: string) {
  const data = await loadPublicData(slug, readTokens()[slug] ?? null);
  if (!data) {
    setRemote({ mode: "publico", full: null, meId: null, slug, loading: false, error: "notfound" });
    return;
  }
  setRemote({ mode: "publico", full: data.full, meId: data.meId, slug, vence: data.vence, loading: false, error: null });
}

// Mandarles a las carteras lo que el dueño acaba de cambiar en Ajustes. Es
// "si se puede": si falla, la tarjeta se pone al día en la visita siguiente.
function refrescarCarteras(slug: string) {
  supabase()
    .auth.getSession()
    .then(({ data }) => {
      const t = data.session?.access_token;
      if (!t) return;
      fetch("/api/wallet/refrescar", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
        body: JSON.stringify({ slug }),
        keepalive: true,
      }).catch(() => {});
    })
    .catch(() => {});
}

// Si el cliente guardó su tarjeta en Google Wallet, ponle el saldo al día.
// Es "si se puede": nunca detiene ni afecta lo que hizo el personal.
function avisarWallet(customerId: string) {
  if (remote.mode !== "dueno" || !remote.view) return;
  const slug = remote.view.business.slug;
  supabase()
    .auth.getSession()
    .then(({ data }) => {
      const t = data.session?.access_token;
      if (!t) return;
      fetch("/api/wallet/sync", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
        body: JSON.stringify({ slug, clienteId: customerId }),
        keepalive: true,
      }).catch(() => {});
    })
    .catch(() => {});
}

const isRemote = () => remote.mode !== "demo";
const R = () => remote.view!; // negocio activo en modo real

type Result<T = object> = ({ ok: true } & T) | { ok: false; reason: string };

const api = {
  // ----- modo -----
  enterDemo() {
    if (remote.mode !== "demo") setRemote({ mode: "demo" });
  },
  // Salir de una pestaña marcada con ?demo=1 y volver a los datos reales.
  exitDemo() {
    if (typeof window === "undefined") return;
    if (window.name === FORCE_DEMO_KEY) window.name = "";
    location.href = location.pathname;
  },
  async ensureOwner() {
    if (forceDemo() || !remote.session) return api.enterDemo();
    if (remote.mode === "dueno" && remote.full) return;
    setRemote({ mode: "dueno", loading: true, full: null });
    try {
      await reloadOwner();
    } catch (e) {
      setRemote({ loading: false, error: msg(e) });
    }
  },
  /** Los clientes, recién traídos de la base. El escáner lo usa antes de
   *  decir que un código no existe: la lista del panel es la del momento en
   *  que se abrió, y quien se inscribió después no está en ella. */
  async clientesAlDia(): Promise<Customer[]> {
    if (remote.mode === "dueno") {
      await reloadOwner();
      return R().customers;
    }
    return active().customers;
  },
  async ensurePublic(slug: string) {
    const demoHas = getState().full.businesses.some((b) => b.slug === slug);
    if (forceDemo() || demoHas) {
      api.enterDemo();
      local.activateBySlug(slug);
      return;
    }
    if (remote.mode === "publico" && remote.slug === slug && (remote.full || remote.error)) return;
    setRemote({ mode: "publico", loading: true, full: null, slug, error: null });
    try {
      await reloadPublic(slug);
    } catch (e) {
      setRemote({ loading: false, error: msg(e) });
    }
  },

  // ----- cuenta del dueño -----
  async signIn(email: string, password: string): Promise<Result> {
    const { data, error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) return { ok: false, reason: authError(error.message) };
    setRemote({ session: { email: data.user.email ?? email, userId: data.user.id } });
    return { ok: true };
  },
  async signUp(email: string, password: string, next = "/panel"): Promise<Result<{ needsConfirm: boolean }>> {
    const { data, error } = await supabase().auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${location.origin}/cuenta?confirmado=1&siguiente=${encodeURIComponent(next)}` },
    });
    if (error) return { ok: false, reason: authError(error.message) };
    // Si el correo ya tiene cuenta, Supabase contesta 200 con un usuario
    // inventado y no manda nada: así no le dice a un extraño quién está
    // registrado. Para el dueño eso se veía como "te enviamos un correo" y
    // luego nada en su bandeja. La seña es que el usuario viene sin
    // identidades; aquí sí podemos decirlo, porque para llegar a esta
    // pantalla hizo falta un código de alta que damos nosotros.
    // La lista tiene que venir y venir vacía: si algún día Supabase deja de
    // mandar el campo, esto no debe tragarse los registros buenos.
    if (Array.isArray(data.user?.identities) && data.user.identities.length === 0 && !data.session) {
      return { ok: false, reason: "Ese correo ya tiene cuenta. Entra con tu contraseña, o toca «Olvidé mi contraseña» si no la recuerdas." };
    }
    if (data.session) setRemote({ session: { email, userId: data.session.user.id } });
    return { ok: true, needsConfirm: !data.session };
  },
  async resetPassword(email: string): Promise<Result> {
    const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/cuenta?nueva=1` });
    return error ? { ok: false, reason: authError(error.message) } : { ok: true };
  },
  async updatePassword(password: string): Promise<Result> {
    const { error } = await supabase().auth.updateUser({ password });
    return error ? { ok: false, reason: authError(error.message) } : { ok: true };
  },
  async signOut() {
    // El pase del turno se va con la sesión: quien entre después empieza de
    // cero, no hereda el turno del anterior.
    const pase = remote.pin?.pin;
    if (pase && ES_PASE.test(pase)) await rpc("cerrar_turno", { p_turno: pase }).catch(() => {});
    olvidarTurnos();
    // Solo este aparato. Por omisión la librería cierra TODOS: salir de la
    // cuenta en una computadora dejaba sin sesión al teléfono del mostrador.
    saliendo = true;
    await supabase().auth.signOut({ scope: "local" });
    // Sin sesión, el panel mostraría el negocio de la demo como si fuera suyo.
    // Recarga completa a propósito: deja el navegador limpio de la sesión anterior.
    //
    // A dónde se sale depende de dónde se esté. En la web, a la portada, que
    // es donde está el botón de entrar. Dentro de la app del dueño no existe
    // "la portada": abrió la app de su negocio, no un sitio, y mandarlo a la
    // página de ventas lo sacaba al navegador. Ahí va a la pantalla de entrar.
    if (typeof window !== "undefined") window.location.href = enNativo() ? "/cuenta" : "/";
  },

  // ----- turno del personal (PIN) -----
  // `pin` viene nulo cuando el negocio apagó `pinObligatorio`. Aun así se
  // pregunta a la base: ella tiene la última palabra sobre si se vale, por si
  // la regla cambió desde otro aparato y este todavía no se entera.
  async startShift(personalId: string, pin: string | null): Promise<Result> {
    try {
      const r = await rpc<{ ok: boolean; nombre?: string; motivo?: string; turno?: string }>("verificar_pin", {
        p_negocio: R().business.id, p_personal: personalId, p_pin: pin,
      });
      if (!r.ok) return { ok: false, reason: r.motivo ?? "PIN incorrecto." };
      // De aquí en adelante viaja el pase en lugar del PIN, en el mismo campo:
      // por eso ninguna de las llamadas de abajo cambia.
      const credencial = r.turno ?? pin;
      const nombre = r.nombre ?? "";
      setRemote({ pin: { personalId, nombre, pin: credencial } });
      if (r.turno) {
        turnoProbado.add(R().business.id);
        guardarTurno(R().business.id, { personalId, nombre, pin: r.turno });
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },
  endShift() {
    const pase = remote.pin?.pin;
    const id = remote.view?.business.id;
    if (id) {
      guardarTurno(id, null);
      turnoProbado.add(id); // ya se cerró a propósito: no restaurarlo solo
    }
    // Que deje de servir en la base, no solo de estar guardado aquí.
    if (pase && ES_PASE.test(pase)) rpc("cerrar_turno", { p_turno: pase }).catch(() => {});
    setRemote({ pin: null });
  },
  async addStaff(nombre: string, pin: string): Promise<Result> {
    try {
      await rpc("guardar_personal", { p_negocio: R().business.id, p_nombre: nombre, p_pin: pin, p_id: null });
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },
  async changeStaffPin(id: string, nombre: string, pin: string): Promise<Result> {
    try {
      await rpc("guardar_personal", { p_negocio: R().business.id, p_nombre: nombre, p_pin: pin, p_id: id });
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },
  async removeStaff(id: string): Promise<Result> {
    try {
      await rpc("desactivar_personal", { p_negocio: R().business.id, p_id: id });
      if (remote.pin?.personalId === id) setRemote({ pin: null });
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  // ----- acciones compartidas (demo o real) -----
  setActiveBusiness(id: string) {
    if (remote.mode === "dueno" && remote.full) {
      setRemote({ full: { ...remote.full, activeBusinessId: id }, pin: null });
    } else local.setActiveBusiness(id);
  },
  activateBySlug: (slug: string) => local.activateBySlug(slug),

  async createBusiness(b: Business, codigo?: string): Promise<Business> {
    if (!remote.session || forceDemo()) return local.createBusiness(b);
    const row = await rpc<{ id: string }>("crear_negocio", {
      p_datos: { slug: b.slug, ...businessToRow(b) },
      p_nombre_dueno: "Dueño",
      p_codigo: (codigo ?? "").trim() || null,
    });
    await reloadOwner(row.id);
    return R().business;
  },

  async updateBusiness(patch: Partial<Business>) {
    if (remote.mode !== "dueno") return local.updateBusiness(patch);
    const antes = R().business;
    const merged = { ...antes, ...patch };
    const row = businessToRow(merged);
    const { error } = await supabase()
      .from("negocios")
      .update({ nombre: row.nombre, giro: row.giro, config: row.config, reglas: row.reglas,
                paquetes: row.paquetes, zona_horaria: row.zona_horaria })
      .eq("id", merged.id);
    if (error) throw new Error(error.message);
    await reloadOwner();
    // Si cambió algo que se ve en la tarjeta guardada, hay que ir a decírselo
    // a las carteras: ellas no se enteran solas. Va suelto porque guardar los
    // ajustes no puede quedarse esperando a Apple ni a Google.
    if (huellaTarjeta(antes) !== huellaTarjeta(merged)) refrescarCarteras(merged.slug);
  },

  async changeLoyalty(loyalty: LoyaltyConfig, conversion: { mode: "convertir"; ticketRef: number } | { mode: "reiniciar" } | { mode: "mantener" }) {
    if (remote.mode !== "dueno") return local.changeLoyalty(loyalty, conversion);
    await rpc("cambiar_programa", {
      p_negocio: R().business.id,
      p_lealtad: loyalty,
      p_modo: conversion.mode,
      p_ticket_ref: conversion.mode === "convertir" ? conversion.ticketRef : 150,
    });
    const slug = R().business.slug;
    await reloadOwner();
    // Cambiar de sellos a puntos le cambia la cara a la tarjeta guardada: el
    // contador, la tira y la recompensa. Hay que ir a decírselo a las carteras.
    refrescarCarteras(slug);
  },

  async runExpirations() {
    if (remote.mode !== "dueno") return local.runExpirations();
    try {
      const n = await rpc<number>("aplicar_vencimientos", { p_negocio: R().business.id });
      if (n > 0) await reloadOwner();
    } catch {}
  },

  setMe(id: string | null) {
    if (remote.mode === "publico" && remote.slug && !id) {
      const slug = remote.slug;
      const token = readTokens()[slug];
      writeToken(slug, null);
      if (token) rpc("salir", { p_token: token }).catch(() => {});
      setRemote({ meId: null, full: remote.full ? { ...remote.full, customers: [], visits: [], packages: [] } : null });
      return;
    }
    local.setMe(id);
  },

  async join(data: { name: string; phone: string; birthday: string; sucursal?: string }): Promise<{ ok: true; customer: Customer } | { ok: false; exists: true } | { ok: false; reason: string }> {
    if (remote.mode !== "publico") return local.join(data);
    const slug = remote.slug!;
    const r = await rpc<{ ok: boolean; token?: string; existe?: boolean; motivo?: string }>("unirse", {
      p_slug: slug, p_nombre: data.name, p_telefono: data.phone, p_cumple: data.birthday, p_acepta: true,
      // De qué stand vino, si el enlace lo traía.
      p_sucursal: data.sucursal ?? null,
    });
    if (r.existe) return { ok: false, exists: true };
    if (!r.ok || !r.token) return { ok: false, reason: r.motivo ?? "No pudimos crear tu tarjeta." };
    writeToken(slug, r.token);
    await reloadPublic(slug);
    return { ok: true, customer: remote.full!.customers[0] };
  },

  /** El cliente recupera su tarjeta con la entrega que le dio el personal:
   *  escanea el QR del mostrador y aquí se cambia por su sesión. */
  async recogerTarjeta(slug: string, codigo: string): Promise<{ ok: true; nombre: string } | { ok: false; reason: string }> {
    if (remote.mode !== "publico") return local.recogerTarjeta(codigo);
    try {
      const r = await rpc<{ ok: boolean; token?: string; nombre?: string; motivo?: string }>("recoger_tarjeta", {
        p_slug: slug, p_codigo: codigo,
      });
      if (!r.ok || !r.token) return { ok: false, reason: r.motivo ?? "Este código ya no sirve." };
      writeToken(slug, r.token);
      await reloadPublic(slug);
      return { ok: true, nombre: r.nombre ?? "" };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async verifyCode(phone: string, code: string): Promise<{ ok: true; customer: Customer } | { ok: false; reason: string }> {
    if (remote.mode !== "publico") return local.verifyCode(phone, code);
    const slug = remote.slug!;
    const r = await rpc<{ ok: boolean; token?: string; motivo?: string }>("verificar_codigo", {
      p_slug: slug, p_telefono: phone, p_codigo: code,
    });
    if (!r.ok || !r.token) return { ok: false, reason: r.motivo ?? "Código incorrecto." };
    writeToken(slug, r.token);
    await reloadPublic(slug);
    return { ok: true, customer: remote.full!.customers[0] };
  },

  async addReview(rv: Omit<Review, "id" | "at" | "businessId">): Promise<void> {
    if (remote.mode !== "publico") {
      local.addReview(rv);
      return;
    }
    await rpc("opinar", {
      p_slug: remote.slug, p_calificacion: rv.rating, p_comentario: rv.comment ?? null,
      p_token: readTokens()[remote.slug!] ?? null,
    });
  },

  // ----- fechas especiales -----
  //
  // Del lado del cliente todo pasa por su token, como `opinar`. Del lado del
  // negocio va directo a la tabla: RLS ya la acota a sus propios clientes, así
  // que no hace falta una función de servidor para cada movimiento.

  /** Las fechas que guardó quien está viendo su tarjeta. */
  async misFechas(): Promise<FechaEspecial[]> {
    if (remote.mode !== "publico" || !remote.slug) return [];
    const token = readTokens()[remote.slug];
    if (!token) return [];
    try {
      const r = await rpc<FilaFecha[] | null>("mis_fechas", { p_token: token });
      return (r ?? []).map((f) => aFecha(f));
    } catch {
      return [];
    }
  },

  /** Guardar una fecha suya. Sin `id` es nueva; con `id` se corrige. */
  async guardarMiFecha(f: FechaNueva): Promise<Result> {
    if (remote.mode !== "publico" || !remote.slug) return { ok: false, reason: "Abre tu tarjeta primero." };
    const token = readTokens()[remote.slug];
    if (!token) return { ok: false, reason: "Abre tu tarjeta primero." };
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("guardar_mi_fecha", {
        p_token: token, p_etiqueta: f.etiqueta, p_mes: f.mes, p_dia: f.dia,
        p_anio: f.anio ?? null, p_notas: f.notas ?? null, p_id: f.id ?? null,
      });
      return r?.ok ? { ok: true } : { ok: false, reason: r?.motivo ?? "No pudimos guardar la fecha." };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async borrarMiFecha(id: string): Promise<Result> {
    if (remote.mode !== "publico" || !remote.slug) return { ok: false, reason: "Abre tu tarjeta primero." };
    const token = readTokens()[remote.slug];
    if (!token) return { ok: false, reason: "Abre tu tarjeta primero." };
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("borrar_mi_fecha", { p_token: token, p_id: id });
      return r?.ok ? { ok: true } : { ok: false, reason: r?.motivo ?? "No pudimos borrar la fecha." };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  /** Las fechas que vienen en camino, para el mostrador. El filtro lo hace la
   *  base: aquí no se trae la lista entera para ordenarla. */
  async fechasProximas(dias = 15): Promise<FechaProxima[]> {
    if (remote.mode !== "dueno") return [];
    try {
      const r = await rpc<FilaFechaProxima[] | null>("fechas_proximas", { p_negocio: R().business.id, p_dias: dias });
      return (r ?? []).map((f) => ({
        ...aFecha(f),
        clienteId: f.cliente_id,
        cliente: f.cliente,
        codigo: f.codigo,
        telefonoFinal: f.telefono_final,
        cumpleAnios: f.cumple_anios ?? null,
      }));
    } catch {
      return [];
    }
  },

  /** Las fechas de un cliente, para la ficha del mostrador. */
  async fechasDeCliente(clienteId: string): Promise<FechaEspecial[]> {
    if (remote.mode !== "dueno") return [];
    try {
      const { data } = await supabase()
        .from("fechas_cliente")
        .select("id, etiqueta, mes, dia, anio, notas")
        .eq("cliente_id", clienteId);
      const ahora = new Date();
      return (data ?? [])
        .map((f) => aFecha(f as FilaFecha, ahora))
        .sort((a, b) => a.enDias - b.enDias);
    } catch {
      return [];
    }
  },

  /** El mostrador también captura fechas: muchas se preguntan mientras se
   *  envuelve el ramo, no al registrarse. */
  async guardarFechaCliente(clienteId: string, f: FechaNueva): Promise<Result> {
    if (remote.mode !== "dueno") return { ok: false, reason: "Esta versión es de demostración." };
    const etiqueta = f.etiqueta.trim();
    if (etiqueta.length < 2) return { ok: false, reason: 'Escribe de quién es la fecha, por ejemplo "Mamá".' };
    const fila = {
      etiqueta, mes: f.mes, dia: f.dia,
      anio: f.anio ?? null, notas: f.notas?.trim() || null,
    };
    try {
      const { error } = f.id
        ? await supabase().from("fechas_cliente").update(fila).eq("id", f.id)
        : await supabase().from("fechas_cliente").insert({ ...fila, cliente_id: clienteId, negocio_id: R().business.id });
      if (error) {
        return { ok: false, reason: error.code === "23505" ? "Ya tiene esa misma fecha guardada." : error.message };
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async borrarFechaCliente(id: string): Promise<Result> {
    if (remote.mode !== "dueno") return { ok: false, reason: "Esta versión es de demostración." };
    try {
      const { error } = await supabase().from("fechas_cliente").delete().eq("id", id);
      return error ? { ok: false, reason: error.message } : { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  /** Enlace para guardar la tarjeta en Google Wallet. null si no está
   *  configurado o si quien pregunta no tiene tarjeta aquí. */
  async googleWalletUrl(): Promise<string | null> {
    if (remote.mode !== "publico" || !remote.slug) return null;
    const token = readTokens()[remote.slug];
    if (!token) return null;
    try {
      const r = await fetch("/api/wallet/google", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: remote.slug, token }),
      });
      if (!r.ok) return null;
      const d = (await r.json()) as { url?: string };
      return d.url ?? null;
    } catch {
      return null;
    }
  },

  /** Apartar un código de alta al empezar. Devuelve por qué no, si no se pudo. */
  async reclamarCodigo(codigo: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (!supabaseConfigured) return { ok: true }; // sin base, la demo no pide nada
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("reclamar_codigo", { p_codigo: codigo });
      return r?.ok ? { ok: true } : { ok: false, reason: r?.motivo ?? "Ese código no sirve." };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  // ----- la plataforma (el dueño de cadencia) -----

  /** ¿Quien entró es de la plataforma? Decide si se ve el tablero. */
  async esAdmin(): Promise<boolean> {
    if (remote.mode !== "dueno") return false;
    try {
      return (await rpc<boolean>("cadencia_es_admin", {})) === true;
    } catch {
      return false;
    }
  },

  /** Todos los negocios con su cobro y su uso. */
  async adminNegocios(): Promise<NegocioEnPlataforma[]> {
    return (await rpc<NegocioEnPlataforma[]>("admin_negocios", {})) ?? [];
  },

  async adminGuardarNegocio(id: string, cambios: Record<string, unknown>): Promise<{ ok: boolean; motivo?: string }> {
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("admin_guardar_negocio", { p_negocio: id, p_cambios: cambios });
      return r ?? { ok: false };
    } catch (e) {
      return { ok: false, motivo: msg(e) };
    }
  },

  async adminPago(id: string, periodo: string, montoCentavos: number, metodo?: string, nota?: string) {
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("admin_pago", {
        p_negocio: id, p_periodo: periodo, p_monto: montoCentavos, p_metodo: metodo ?? null, p_nota: nota ?? null,
      });
      return r ?? { ok: false };
    } catch (e) {
      return { ok: false, motivo: msg(e) };
    }
  },

  async adminBorrarPago(id: string, periodo: string) {
    try {
      await rpc("admin_borrar_pago", { p_negocio: id, p_periodo: periodo });
      return { ok: true };
    } catch (e) {
      return { ok: false, motivo: msg(e) };
    }
  },

  async adminPagos(id: string): Promise<PagoEnPlataforma[]> {
    return (await rpc<PagoEnPlataforma[]>("admin_pagos", { p_negocio: id })) ?? [];
  },

  /** El estado de cuenta de un negocio: todos sus meses, saldados o no. */
  async adminCobros(id: string): Promise<CobroEnPlataforma[]> {
    return (await rpc<CobroEnPlataforma[]>("admin_cobros", { p_negocio: id })) ?? [];
  },

  /** Perdonar un mes: deja de deberse y queda escrito por qué. */
  async adminPerdonar(id: string, periodo: string, nota: string): Promise<Result> {
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("admin_perdonar", {
        p_negocio: id,
        p_periodo: periodo,
        p_nota: nota || null,
      });
      if (!r?.ok) return { ok: false, reason: r?.motivo ?? "No se pudo." };
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  /** Dejar que un negocio mande un aviso extra, saltándose el freno una vez. */
  async adminAvisoExtra(id: string): Promise<{ ok: boolean; motivo?: string }> {
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("admin_aviso_extra", { p_negocio: id });
      return r ?? { ok: false };
    } catch (e) {
      return { ok: false, motivo: msg(e) };
    }
  },

  /** Un código de alta, con 15 minutos de vida. */
  async adminNuevoCodigo(nota?: string): Promise<{ ok: true; codigo: string; venceEn: string } | { ok: false; reason: string }> {
    try {
      const r = await rpc<{ ok: boolean; codigo?: string; vence_en?: string }>("admin_nuevo_codigo", { p_nota: nota ?? null });
      if (!r?.ok || !r.codigo) return { ok: false, reason: "No pudimos generar el código." };
      return { ok: true, codigo: r.codigo, venceEn: r.vence_en ?? "" };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async adminCodigos(): Promise<CodigoDeAlta[]> {
    return (await rpc<CodigoDeAlta[]>("admin_codigos", {})) ?? [];
  },

  /** Avisar por la tarjeta: una promo a quien ya la guardó. El freno (uno al
   *  día, seis al mes) lo aplica el servidor, no esta pantalla. */
  async enviarAviso(texto: string, dias = 7): Promise<{ ok: true; google: string; apple: number } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.enviarAviso(texto, dias);
    const slug = R().business.slug;
    try {
      const { data } = await supabase().auth.getSession();
      const t = data.session?.access_token;
      if (!t) return { ok: false, reason: "Vuelve a entrar a tu cuenta." };
      const r = await fetch("/api/wallet/aviso", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
        body: JSON.stringify({ slug, texto, dias }),
      });
      const d = (await r.json()) as { ok?: boolean; motivo?: string; google?: string; apple?: number };
      if (!d.ok) return { ok: false, reason: d.motivo ?? "No pudimos mandar el aviso." };
      await reloadOwner();
      return { ok: true, google: d.google ?? "", apple: d.apple ?? 0 };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  /** Quitar la promo de las tarjetas antes de que se venza sola. */
  async quitarAviso(): Promise<{ ok: true; google: string; apple: number } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") {
      local.updateBusiness({ aviso: undefined });
      return { ok: true, google: "demo", apple: 0 };
    }
    const slug = R().business.slug;
    try {
      const { data } = await supabase().auth.getSession();
      const t = data.session?.access_token;
      if (!t) return { ok: false, reason: "Vuelve a entrar a tu cuenta." };
      const r = await fetch(`/api/wallet/aviso?slug=${slug}`, { method: "DELETE", headers: { authorization: `Bearer ${t}` } });
      const d = (await r.json()) as { ok?: boolean; motivo?: string; google?: string; apple?: number };
      if (!d.ok) return { ok: false, reason: d.motivo ?? "No pudimos quitarlo." };
      await reloadOwner();
      return { ok: true, google: d.google ?? "", apple: d.apple ?? 0 };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  /** Borrar un aviso de la lista; si todavía estaba puesto, sale de las tarjetas. */
  async borrarAviso(id: string): Promise<{ ok: true; quitado: boolean } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.borrarAviso();
    const slug = R().business.slug;
    try {
      const { data } = await supabase().auth.getSession();
      const t = data.session?.access_token;
      if (!t) return { ok: false, reason: "Vuelve a entrar a tu cuenta." };
      const r = await fetch(`/api/wallet/aviso?slug=${slug}&aviso=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${t}` },
      });
      const d = (await r.json()) as { ok?: boolean; motivo?: string; google?: string };
      if (!d.ok) return { ok: false, reason: d.motivo ?? "No pudimos borrarlo." };
      await reloadOwner();
      return { ok: true, quitado: d.google === "limpio" };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  // ----- sucursales y accesos -----
  async guardarSucursal(
    s: { id?: string; name: string; address?: string; coords?: { lat: number; lng: number } },
  ): Promise<Result> {
    if (remote.mode !== "dueno") return local.guardarSucursal(s);
    try {
      await rpc("guardar_sucursal", {
        p_negocio: R().business.id,
        p_id: s.id ?? null,
        p_nombre: s.name,
        p_direccion: s.address ?? null,
        p_lat: s.coords?.lat ?? null,
        p_lng: s.coords?.lng ?? null,
      });
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async cerrarSucursal(id: string): Promise<Result> {
    if (remote.mode !== "dueno") return local.cerrarSucursal(id);
    try {
      await rpc("cerrar_sucursal", { p_negocio: R().business.id, p_id: id });
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async asignarPersonal(personalId: string, sucursalId: string | null): Promise<Result> {
    if (remote.mode !== "dueno") return local.asignarPersonal(personalId, sucursalId);
    try {
      await rpc("asignar_personal", { p_negocio: R().business.id, p_personal: personalId, p_sucursal: sucursalId });
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async accesos(): Promise<Acceso[]> {
    if (remote.mode !== "dueno") return local.accesos();
    const r = await rpc<Record<string, unknown>[]>("accesos_del_negocio", { p_negocio: R().business.id });
    return (r ?? []).map((a) => ({
      userId: String(a.user_id),
      email: String(a.correo ?? ""),
      name: String(a.nombre ?? ""),
      rol: (a.rol as "dueno" | "gerente") ?? "gerente",
      sucursalId: (a.sucursal_id as string) ?? undefined,
      desde: String(a.desde ?? ""),
    }));
  },

  async invitar(correo: string, sucursalId: string | null): Promise<{ ok: true; codigo: string } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.invitar();
    try {
      const r = await rpc<Record<string, unknown>>("crear_invitacion", {
        p_negocio: R().business.id,
        p_correo: correo || null,
        p_sucursal: sucursalId,
      });
      return { ok: true, codigo: String(r?.codigo ?? "") };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async quitarAcceso(userId: string): Promise<Result> {
    if (remote.mode !== "dueno") return local.quitarAcceso();
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("quitar_acceso", {
        p_negocio: R().business.id,
        p_user: userId,
      });
      if (!r?.ok) return { ok: false, reason: r?.motivo ?? "No se pudo." };
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async aceptarInvitacion(codigo: string): Promise<{ ok: true; negocio: string } | { ok: false; reason: string }> {
    try {
      const r = await rpc<{ ok: boolean; motivo?: string; negocio?: string }>("aceptar_invitacion", {
        p_codigo: codigo.trim().toUpperCase(),
      });
      if (!r?.ok) return { ok: false, reason: r?.motivo ?? "No se pudo." };
      await reloadOwner();
      return { ok: true, negocio: r.negocio ?? "" };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  /** Avisar a una persona (o a un grupo) por su tarjeta. El freno —una vez
   *  por semana y por persona— lo aplica el servidor, no esta pantalla. */
  async avisarPersonal(
    ids: string[],
    texto: string,
    dias = 7,
    motivo?: string,
  ): Promise<{ ok: true; avisados: number; esperando: number } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.avisarPersonal(ids, texto, dias);
    const slug = R().business.slug;
    try {
      const { data } = await supabase().auth.getSession();
      const t = data.session?.access_token;
      if (!t) return { ok: false, reason: "Vuelve a entrar a tu cuenta." };
      const r = await fetch("/api/wallet/aviso-personal", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
        body: JSON.stringify({ slug, clientes: ids, texto, dias, motivo }),
      });
      const d = (await r.json()) as { ok?: boolean; motivo?: string; avisados?: number; esperando?: number };
      if (!d.ok) return { ok: false, reason: d.motivo ?? "No pudimos mandar el aviso." };
      await reloadOwner();
      return { ok: true, avisados: d.avisados ?? 0, esperando: d.esperando ?? 0 };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  /** Los avisos que ya se mandaron, para no repetirse. */
  async listarAvisos(): Promise<Aviso[]> {
    if (remote.mode !== "dueno") return local.avisos();
    const { data } = await supabase()
      .from("avisos")
      .select("id, texto, hasta, enviado_en, enviado_por, google, apple")
      .eq("negocio_id", R().business.id)
      .is("oculto", null)
      .order("enviado_en", { ascending: false })
      .limit(12);
    return (data ?? []).map((a: Record<string, unknown>) => ({
      id: String(a.id),
      texto: String(a.texto),
      hasta: String(a.hasta),
      enviadoEn: String(a.enviado_en),
      enviadoPor: (a.enviado_por as string) ?? "",
      google: (a.google as string) ?? "",
      apple: Number(a.apple ?? 0),
    }));
  },

  // ----- sellar en grupo -----
  //
  // La pantalla de lotes. Todo pasa por la base: aquí no se decide a quién se
  // le sella, solo se acarrea la lista y se enseña lo que contestó.

  /** ¿Este negocio puede sellar en grupo? Apagado por omisión. */
  async lotesDisponible(): Promise<{ ok: boolean; motivo?: string }> {
    if (remote.mode !== "dueno") return { ok: false, motivo: "apagado" };
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("lotes_disponible", { p_negocio: R().business.id });
      return r ?? { ok: false, motivo: "apagado" };
    } catch {
      return { ok: false, motivo: "apagado" };
    }
  },

  /** La vista previa: cuenta sin sellar y sin dejar rastro. */
  async loteRevisar(nombre: string, lista: Renglon[]): Promise<LoteRespuesta> {
    if (remote.mode !== "dueno") return { ok: false, motivo: "Esta versión es de demostración." };
    try {
      return (await rpc<LoteRespuesta>("lote_revisar", {
        p_negocio: R().business.id, p_nombre: nombre, p_lista: lista,
      })) ?? { ok: false, motivo: "No contestó la base." };
    } catch (e) {
      return { ok: false, motivo: msg(e) };
    }
  },

  /** Sellar una tanda. El PIN del turno va en cada llamada, como en el escáner. */
  async loteSellar(nombre: string, lada: string, lista: Renglon[]): Promise<LoteRespuesta> {
    if (remote.mode !== "dueno") return { ok: false, motivo: "Esta versión es de demostración." };
    if (!remote.pin) return { ok: false, motivo: "Elige quién sella y escribe su PIN." };
    try {
      const r = await rpc<LoteRespuesta>("lote_sellar", {
        p_negocio: R().business.id, p_nombre: nombre, p_lada: lada, p_lista: lista,
        p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
      });
      return r ?? { ok: false, motivo: "No contestó la base." };
    } catch (e) {
      return { ok: false, motivo: msg(e) };
    }
  },

  async loteDeshacer(lote: string): Promise<LoteRespuesta> {
    if (remote.mode !== "dueno") return { ok: false, motivo: "Esta versión es de demostración." };
    if (!remote.pin) return { ok: false, motivo: "Elige quién deshace y escribe su PIN." };
    try {
      const r = await rpc<LoteRespuesta>("lote_deshacer", {
        p_lote: lote, p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
      });
      if (r?.ok) await reloadOwner();
      return r ?? { ok: false, motivo: "No contestó la base." };
    } catch (e) {
      return { ok: false, motivo: msg(e) };
    }
  },

  /** Empujar las carteras del lote, sin esperarlas: si falla, la repasada de
   *  cada hora las recoge igual. */
  avisarCarterasLote(lote: string) {
    if (remote.mode !== "dueno" || !remote.view || !lote) return;
    const slug = remote.view.business.slug;
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        const t = data.session?.access_token;
        if (!t) return;
        fetch("/api/wallet/lote", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
          body: JSON.stringify({ slug, lote }),
          keepalive: true,
        }).catch(() => {});
      })
      .catch(() => {});
  },

  async lotesHistorial(): Promise<LoteFila[]> {
    if (remote.mode !== "dueno") return [];
    try {
      return (await rpc<LoteFila[]>("lotes_del_negocio", { p_negocio: R().business.id, p_cuantos: 20 })) ?? [];
    } catch {
      return [];
    }
  },

  async loteDetalle(lote: string): Promise<LoteRenglon[]> {
    if (remote.mode !== "dueno") return [];
    try {
      return (await rpc<LoteRenglon[]>("lote_detalle", { p_lote: lote })) ?? [];
    } catch {
      return [];
    }
  },

  /** Dirección del archivo .pkpass de quien pide su tarjeta, ya revisada.
   *  null si todavía no está configurado o si no tiene tarjeta aquí. */
  async appleWalletUrl(): Promise<string | null> {
    if (remote.mode !== "publico" || !remote.slug) return null;
    const slug = remote.slug;
    const token = readTokens()[slug];
    if (!token) return null;
    // El token va en la cookie; solo se pone en la dirección si ahí no está.
    const enCookie = tokensDeCookie()[slug] === token;
    const cola = enCookie ? "" : `&token=${token}`;
    try {
      const r = await fetch(`/api/wallet/apple?slug=${slug}&prueba=1${cola}`);
      if (!r.ok) return null;
      const d = (await r.json()) as { ok?: boolean };
      if (!d.ok) return null;
    } catch {
      return null;
    }
    return `${window.location.origin}/api/wallet/apple?slug=${slug}${cola}`;
  },

  /** Entrar a su tarjeta con el token que trae el pase de la cartera, sin
   *  pedirle su celular ni un código. Si el token ya no sirve, no toca nada. */
  async usarToken(token: string): Promise<boolean> {
    if (remote.mode !== "publico" || !remote.slug) return false;
    if (!/^[0-9a-f]{64}$/.test(token)) return false;
    const slug = remote.slug;
    if (readTokens()[slug] === token) return true;
    try {
      const data = await loadPublicData(slug, token);
      if (!data?.meId) return false;
      writeToken(slug, token);
      setRemote({ mode: "publico", full: data.full, meId: data.meId, slug, vence: data.vence, loading: false, error: null });
      return true;
    } catch {
      return false;
    }
  },

  tap(button: TapEvent["button"]) {
    if (remote.mode === "publico") {
      rpc("registrar_toque", { p_slug: remote.slug, p_boton: button }).catch(() => {});
      return;
    }
    if (remote.mode === "demo") local.tap(button);
  },

  // ----- escáner: en modo real todo pasa por el servidor con el PIN del turno -----
  async addVisit(customerId: string, opts: { spent?: number; ticket?: string; staff?: string } = {}): Promise<VisitResult> {
    if (remote.mode !== "dueno") return local.addVisit(customerId, opts);
    if (!remote.pin) return { ok: false, reason: "Elige quién atiende y escribe su PIN." };
    try {
      const r = await rpc<Record<string, any>>("registrar_visita", {
        p_cliente: customerId, p_gasto: opts.spent ?? null, p_ticket: opts.ticket ?? null,
        p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
      });
      if (!r.ok) return { ok: false, reason: r.motivo };
      const balance = { stamps: r.saldo, saldoCentavos: r.saldo_centavos };
      await reloadOwner();
      avisarWallet(customerId);
      return {
        ok: true,
        visit: { id: r.visita_id, customerId, at: new Date().toISOString(), spent: opts.spent, stamps: r.ganado, staff: r.atendio },
        earn: r.ganado,
        capped: r.tope,
        balance,
        canRedeem: canRedeem(R().business, balance),
      };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async undoVisit(visitId: string, by = "Personal"): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.undoVisit(visitId, by);
    if (!remote.pin) return { ok: false, reason: "Elige quién atiende y escribe su PIN." };
    try {
      const cliente = R().visits.find((v) => v.id === visitId)?.customerId;
      const r = await rpc<Record<string, any>>("deshacer_visita", { p_visita: visitId, p_personal: remote.pin.personalId, p_pin: remote.pin.pin });
      if (!r.ok) return { ok: false, reason: r.motivo };
      await reloadOwner();
      if (cliente) avisarWallet(cliente);
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async undoRedeem(id: string, by = "Personal"): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.undoRedeem(id, by);
    if (!remote.pin) return { ok: false, reason: "Elige quién atiende y escribe su PIN." };
    try {
      const canje = R().redemptions.find((x) => x.id === id);
      const r = await rpc<Record<string, any>>("deshacer_canje", {
        p_canje: id, p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
      });
      if (!r.ok) return { ok: false, reason: r.motivo };
      await reloadOwner();
      if (canje) avisarWallet(canje.customerId);
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async redeem(customerId: string, opts: { amount?: number; staff?: string; premio?: number } = {}): Promise<RedeemResult> {
    if (remote.mode !== "dueno") return local.redeem(customerId, opts);
    if (!remote.pin) return { ok: false, reason: "Elige quién atiende y escribe su PIN." };
    try {
      const r = await rpc<Record<string, any>>("canjear", {
        p_cliente: customerId, p_cantidad: opts.amount ?? null, p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
        p_premio: opts.premio ?? null,
      });
      if (!r.ok) return { ok: false, reason: r.motivo };
      await reloadOwner();
      avisarWallet(customerId);
      return { ok: true, redemption: { id: "", customerId, at: new Date().toISOString(), reward: r.descripcion } };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  /** Devolverle la tarjeta a alguien desde el mostrador.
   *
   *  Sale un código de un solo uso que caduca en diez minutos y que se enseña
   *  como QR. El cliente lo escanea con su teléfono y ahí recupera su tarjeta.
   *  Nadie que no esté frente al mostrador puede pedirlo: por eso se quitó el
   *  camino en el que el cliente se mandaba el código a sí mismo. */
  async entregarTarjeta(customerId: string): Promise<Entrega> {
    if (remote.mode !== "dueno") return local.entregarTarjeta(customerId);
    try {
      const r = await rpc<{ ok: boolean; motivo?: string; codigo?: string; vence?: string; por?: string; nombre?: string }>(
        "entregar_tarjeta",
        { p_cliente: customerId, p_personal: remote.pin?.personalId ?? null, p_pin: remote.pin?.pin ?? null },
      );
      if (!r.ok || !r.codigo) return { ok: false, reason: r.motivo ?? "No pudimos preparar la entrega." };
      return { ok: true, codigo: r.codigo, vence: r.vence ?? "", por: r.por ?? "", nombre: r.nombre ?? "" };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async deliverCode(customerId: string): Promise<{ ok: true; code: string; minutos: number } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.deliverCode(customerId);
    if (!remote.pin) return { ok: false, reason: "Elige quién atiende y escribe su PIN." };
    try {
      const r = await rpc<Record<string, any>>("entregar_codigo", {
        p_cliente: customerId, p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
      });
      if (!r.ok) return { ok: false, reason: r.motivo };
      return { ok: true, code: r.codigo, minutos: r.minutos };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  // ----- borrar a un cliente -----
  //
  // No se deshace, así que es del dueño y no del encargado, y la pantalla
  // enseña los números de verdad antes de preguntar. Esas cuentas las da el
  // servidor: el panel solo carga 400 días de visitas y se quedaría corto.

  /** Lo que se va a perder. `null` si el cliente ya no está. */
  async resumenCliente(customerId: string): Promise<ResumenCliente | null> {
    if (remote.mode !== "dueno") return null;
    try {
      const r = await rpc<FilaResumen | null>("resumen_cliente", { p_cliente: customerId });
      if (!r) return null;
      return {
        nombre: r.nombre,
        telefonoFinal: r.telefono_final,
        saldo: r.saldo,
        saldoCentavos: r.saldo_centavos,
        visitas: r.visitas,
        canjes: r.canjes,
        fechas: r.fechas,
        paquetes: r.paquetes,
        pases: r.pases,
      };
    } catch {
      return null;
    }
  },

  async borrarCliente(customerId: string): Promise<Result> {
    if (remote.mode !== "dueno") return { ok: false, reason: "Esta versión es de demostración." };
    try {
      const r = await rpc<{ ok: boolean; motivo?: string }>("borrar_cliente", { p_cliente: customerId });
      if (!r?.ok) return { ok: false, reason: r?.motivo ?? "No pudimos borrar al cliente." };
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async changePhone(customerId: string, phone: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.changePhone(customerId, phone);
    if (!remote.pin) return { ok: false, reason: "Elige quién atiende y escribe su PIN." };
    try {
      const r = await rpc<Record<string, any>>("cambiar_telefono", {
        p_cliente: customerId, p_telefono: phone, p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
      });
      if (!r.ok) return { ok: false, reason: r.motivo };
      await reloadOwner();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  async sellPackage(customerId: string, packageId: string): Promise<CustomerPackage | null> {
    if (remote.mode !== "dueno") return local.sellPackage(customerId, packageId);
    if (!remote.pin) return null;
    const r = await rpc<Record<string, any>>("vender_paquete", {
      p_cliente: customerId, p_paquete_id: packageId, p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
    });
    if (!r.ok) return null;
    await reloadOwner();
    return R().packages.find((p) => p.id === r.paquete_cliente_id) ?? null;
  },

  async consumeSession(customerPackageId: string, staff = "Ana"): Promise<{ ok: true; remaining: number } | { ok: false; reason: string }> {
    if (remote.mode !== "dueno") return local.consumeSession(customerPackageId, staff);
    if (!remote.pin) return { ok: false, reason: "Elige quién atiende y escribe su PIN." };
    try {
      const r = await rpc<Record<string, any>>("descontar_sesion", {
        p_paquete_cliente: customerPackageId, p_personal: remote.pin.personalId, p_pin: remote.pin.pin,
      });
      if (!r.ok) return { ok: false, reason: r.motivo };
      await reloadOwner();
      return { ok: true, remaining: r.restantes };
    } catch (e) {
      return { ok: false, reason: msg(e) };
    }
  },

  // ----- panel -----
  async resolveReview(id: string) {
    if (remote.mode !== "dueno") return local.resolveReview(id);
    await supabase().from("opiniones").update({ atendida_en: new Date().toISOString() }).eq("id", id);
    await reloadOwner();
  },
  async logContact(c: Omit<ContactLog, "id" | "at">) {
    if (remote.mode !== "dueno") return local.logContact(c);
    await supabase().from("contactos").insert({
      negocio_id: R().business.id, cliente_id: c.customerId, canal: c.channel, motivo: c.reason, por: c.by,
    });
    await reloadOwner();
  },
  async undoContact(customerId: string) {
    if (remote.mode !== "dueno") return local.undoContact(customerId);
    const last = R().contacts.filter((x) => x.customerId === customerId).sort((a, b) => b.at.localeCompare(a.at))[0];
    if (last) await supabase().from("contactos").delete().eq("id", last.id);
    await reloadOwner();
  },
  reset: () => local.reset(),
};

function authError(m: string) {
  if (/invalid login/i.test(m)) return "Correo o contraseña incorrectos.";
  if (/email not confirmed/i.test(m)) return "Confirma tu correo: te enviamos un enlace.";
  if (/already registered/i.test(m)) return "Ese correo ya tiene cuenta. Inicia sesión.";
  if (/password should be at least|at least \d+ characters/i.test(m)) return "La contraseña debe tener al menos 8 caracteres.";
  // El tope de correos es del proyecto entero, no de quien está escribiendo:
  // si otros se dieron de alta en la última hora, a este le toca el "no" sin
  // haber hecho nada. Decirle "demasiados intentos" es echarle la culpa.
  if (/email rate limit|email send rate|over_email_send/i.test(m))
    return "No pudimos enviarte el correo en este momento. Inténtalo en unos minutos.";
  if (/rate limit|too many/i.test(m)) return "Demasiados intentos. Espera unos minutos.";
  return m;
}

// ---------- Suscripción para React ----------

let snapCache: { demo: State; remote: RemoteState } | null = null;
function snapshot() {
  const demo = getState();
  if (!snapCache || snapCache.demo !== demo || snapCache.remote !== remote) snapCache = { demo, remote };
  return snapCache;
}
const SERVER_SNAP = { demo: EMPTY, remote };
const getServerSnap = () => SERVER_SNAP;
const getReady = () => true;
const getServerReady = () => false;

export function useStore() {
  const s = useSyncExternalStore(subscribe, snapshot, getServerSnap);
  const hydrated = useSyncExternalStore(subscribe, getReady, getServerReady);
  if (hydrated) {
    markDemoFromUrl();
    startAuth();
  }
  const r = s.remote;
  const real = r.mode !== "demo";
  const view = real ? r.view : s.demo.view;
  return {
    // Listo para pintar: en modo real, cuando ya cargaron los datos.
    //
    // Ojo con la diferencia entre esto y `hydrated`: `ready` exige que haya
    // un negocio cargado, así que es falso para quien acaba de crear su
    // cuenta y todavía no tiene ninguno. Una pantalla que no pinta datos de
    // un negocio —el alta, sin ir más lejos— no debe esperar a esto o se
    // queda en blanco para siempre.
    ready: hydrated && (!real || (!!view && !r.loading)),
    /** El navegador ya tomó el control. No dice nada de los datos. */
    hydrated,
    mode: r.mode,
    loading: real && r.loading,
    loadError: real ? r.error : null,
    session: r.session,
    authChecked: r.authChecked,
    /** ¿Esta pestaña PIDIÓ la demo (con ?demo=1 o dentro de sus teléfonos)?
     *  No tener sesión no es pedir la demo. */
    demoPedida: !hydrated || forceDemo(),
    pin: r.pin,
    serverVence: r.mode === "publico" ? r.vence : undefined,
    db: (view ?? s.demo.view) as DB,
    businesses: real ? r.full?.businesses ?? [] : s.demo.full.businesses,
    meId: real ? r.meId : s.demo.me[s.demo.view.business.id] ?? null,
    ...api,
  };
}

export const isRealMode = () => isRemote();

// Se mantiene por compatibilidad con el layout raíz.
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
