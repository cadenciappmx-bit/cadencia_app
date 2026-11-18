"use client";

// Traducción entre las tablas de Supabase y la forma de datos que usan las
// pantallas (types.ts), más la carga de datos del dueño y del cliente.

import { supabase } from "./supabase/client";
import { DEFAULT_RULES } from "./loyalty";
import { DB_VERSION } from "./seed";
import type {
  Business, ContactLog, Customer, CustomerPackage, FullDB, Redemption, Review, TapEvent, Visit,
} from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export interface StaffMember {
  id: string;
  name: string;
}

// Campos de Business que tienen columna propia; el resto va en "config".
const OWN = ["id", "slug", "name", "giro", "loyalty", "rules", "packages", "staff", "staffMembers", "createdAt"] as const;

export function businessToRow(b: Business) {
  const config: Row = { ...b };
  OWN.forEach((k) => delete config[k]);
  return { nombre: b.name, giro: b.giro, config, lealtad: b.loyalty, reglas: b.rules, paquetes: b.packages };
}

export function rowToBusiness(r: Row, staff: StaffMember[] = []): Business {
  const config = (r.config ?? {}) as Partial<Business>;
  return {
    ...(config as Business),
    id: r.id,
    slug: r.slug,
    name: r.nombre,
    giro: r.giro,
    loyalty: r.lealtad,
    rules: { ...DEFAULT_RULES, ...(r.reglas ?? {}) },
    packages: r.paquetes ?? [],
    staff: staff.map((s) => s.name),
    staffMembers: staff,
    createdAt: r.creado_en ?? new Date().toISOString(),
  };
}

const toCustomer = (r: Row): Customer => ({
  id: r.id,
  businessId: r.negocio_id,
  code: r.codigo,
  name: r.nombre,
  phone: r.telefono ?? "",
  birthday: r.cumple ?? "01-01",
  joinedAt: r.inscrito_en ?? new Date().toISOString(),
  acceptedPrivacy: r.acepta_privacidad ?? true,
  stamps: r.saldo ?? 0,
  saldoCentavos: r.saldo_centavos ?? 0,
});

const toVisit = (r: Row): Visit => ({
  id: r.id,
  customerId: r.cliente_id,
  at: r.en,
  spent: r.gasto == null ? undefined : Number(r.gasto),
  stamps: r.ganado,
  staff: r.personal_nombre,
  packageId: r.paquete_cliente_id ?? undefined,
  ticket: r.ticket ?? undefined,
  undoneAt: r.deshecha_en ?? undefined,
  undoneBy: r.deshecha_por ?? undefined,
});

const toRedemption = (r: Row): Redemption => ({
  id: r.id,
  customerId: r.cliente_id,
  at: r.en,
  reward: r.descripcion,
  puntos: r.puntos ?? undefined,
  centavos: r.centavos ?? undefined,
  staff: r.personal_nombre ?? undefined,
  tipo: r.tipo,
});

const toPackage = (r: Row): CustomerPackage => ({
  id: r.id,
  customerId: r.cliente_id,
  packageId: r.paquete_id,
  name: r.nombre,
  total: r.total,
  remaining: r.restantes,
  purchasedAt: r.comprado_en,
  expiresAt: r.vence_en,
});

const toReview = (r: Row): Review => ({
  id: r.id,
  businessId: r.negocio_id,
  customerId: r.cliente_id ?? undefined,
  at: r.en,
  rating: r.calificacion,
  comment: r.comentario ?? undefined,
  sentToGoogle: r.enviada_google,
  resolvedAt: r.atendida_en ?? undefined,
});

const toContact = (r: Row): ContactLog => ({
  id: r.id,
  customerId: r.cliente_id,
  at: r.en,
  channel: r.canal,
  reason: r.motivo,
  by: r.por,
});

const toTap = (r: Row): TapEvent => ({ businessId: r.negocio_id, at: r.en, button: r.boton });

async function all<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

// Todo lo de los negocios del dueño que inició sesión (RLS filtra lo demás).
export async function loadOwnerData(activeId?: string): Promise<FullDB> {
  const sb = supabase();
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const [negocios, personal, clientes, visitas, canjes, paquetes, opiniones, contactos, toques] = await Promise.all([
    all<Row>(sb.from("negocios").select("*").order("creado_en")),
    all<Row>(sb.from("personal").select("id, negocio_id, nombre, activo").eq("activo", true).order("creado_en")),
    all<Row>(sb.from("clientes").select("*")),
    all<Row>(sb.from("visitas").select("*").gte("en", since).order("en")),
    all<Row>(sb.from("canjes").select("*").gte("en", since)),
    all<Row>(sb.from("paquetes_cliente").select("*")),
    all<Row>(sb.from("opiniones").select("*").gte("en", since)),
    all<Row>(sb.from("contactos").select("*").gte("en", since)),
    all<Row>(sb.from("toques").select("*").gte("en", new Date(Date.now() - 31 * 86_400_000).toISOString())),
  ]);
  const businesses = negocios.map((n) =>
    rowToBusiness(n, personal.filter((p) => p.negocio_id === n.id).map((p) => ({ id: p.id, name: p.nombre }))),
  );
  return {
    version: DB_VERSION,
    activeBusinessId: businesses.find((b) => b.id === activeId)?.id ?? businesses[0]?.id ?? "",
    businesses,
    customers: clientes.map(toCustomer),
    visits: visitas.map(toVisit),
    redemptions: canjes.map(toRedemption),
    packages: paquetes.map(toPackage),
    reviews: opiniones.map(toReview),
    contacts: contactos.map(toContact),
    taps: toques.map(toTap),
  };
}

// Vista del cliente: la página del local y, si tiene sesión, su tarjeta.
export interface PublicData {
  full: FullDB;
  meId: string | null;
  vence?: { monto: number; en: string };
}

export async function loadPublicData(slug: string, token: string | null): Promise<PublicData | null> {
  const sb = supabase();
  const { data: page, error } = await sb.rpc("pagina_publica", { p_slug: slug });
  if (error) throw new Error(error.message);
  if (!page) return null;
  const business = rowToBusiness(page as Row);
  let card: Row | null = null;
  if (token) {
    const r = await sb.rpc("mi_tarjeta", { p_token: token });
    card = (r.data as Row) ?? null;
  }
  const me: Customer | null = card
    ? {
        ...toCustomer({ ...card.cliente, telefono: `······${card.cliente.telefono_final}` }),
        businessId: business.id,
      }
    : null;
  return {
    full: {
      version: DB_VERSION,
      activeBusinessId: business.id,
      businesses: [business],
      customers: me ? [me] : [],
      visits: me
        ? (card!.visitas as Row[]).map((v, i) => ({
            id: `pv_${i}`,
            customerId: me.id,
            at: v.en,
            stamps: v.ganado,
            staff: "",
            packageId: v.paquete ? "paquete" : undefined,
          }))
        : [],
      redemptions: [],
      packages: me
        ? (card!.paquetes as Row[]).map((p) => ({
            id: p.id,
            customerId: me.id,
            packageId: "",
            name: p.nombre,
            total: p.total,
            remaining: p.restantes,
            purchasedAt: "",
            expiresAt: p.vence_en,
          }))
        : [],
      reviews: [],
      contacts: [],
      taps: [],
    },
    meId: me?.id ?? null,
    vence: card?.vence ?? undefined,
  };
}
