import { businessFromTemplate, GIROS, messagesFor } from "./giros";
import type {
  Business, ContactLog, Customer, CustomerPackage, FullDB, Redemption, Review, TapEvent, Visit,
} from "./types";

export const DB_VERSION = 8;
export const STAFF = ["Ana", "Beto", "Caro"];
const DAY = 86_400_000;

// Negocios de demostración (fijos para que el seed sea determinista).
export function demoBusinesses(): Business[] {
  const cafe = businessFromTemplate("cafeteria", {
    id: "biz_nogal",
    slug: "cafe-nogal",
    name: "Café Nogal",
    tagline: "Café de especialidad y pan recién horneado",
    address: "Blvd. Kino 315, Col. Pitic",
    city: "Hermosillo, Son.",
    hours: "Lun a sáb 7:00–21:00 · Dom 8:00–14:00",
    phoneWhatsApp: "6621234567",
    instagram: "cafenogal.hmo",
    mapsUrl: "https://maps.google.com/?q=Hermosillo+Sonora",
    googleReviewUrl: "https://search.google.com/local/writereview?placeid=DEMO",
    wifi: { ssid: "CafeNogal_Clientes", password: "cafecito2026" },
    menu: { kind: "link", url: "https://example.com/menu-cafe-nogal" },
    brand: { primary: "#3B2A20", onPrimary: "#FFF8EE", accent: "#C8873A", logoText: "CN" },
    createdAt: "2026-06-01T12:00:00.000Z",
  });
  cafe.loyalty.stampForPrivateReview = true;
  cafe.loyalty.vence = { activo: true, modo: "inactividad", dias: 45, avisoDias: 15 };
  cafe.staff = ["Ana", "Beto", "Caro"];

  const est = GIROS.estetica;
  const nacar = businessFromTemplate("estetica", {
    id: "biz_nacar",
    slug: "estudio-nacar",
    name: "Estudio Nácar",
    tagline: "Uñas, pestañas y cejas",
    address: "Calle Reforma 88, Col. Centenario",
    city: "Hermosillo, Son.",
    hours: "Mar a sáb 10:00–20:00",
    phoneWhatsApp: "6627654321",
    instagram: "estudionacar",
    mapsUrl: "https://maps.google.com/?q=Hermosillo+Sonora",
    googleReviewUrl: "https://search.google.com/local/writereview?placeid=DEMO2",
    services: [
      { id: "s_n1", name: "Gelish manos", price: 280, note: "60 min" },
      { id: "s_n2", name: "Acrílico", price: 450, note: "90 min" },
      { id: "s_n3", name: "Relleno de acrílico", price: 320, note: "75 min" },
      { id: "s_n4", name: "Lifting de pestañas", price: 550, note: "60 min" },
      { id: "s_n5", name: "Diseño de ceja", price: 200, note: "30 min" },
    ],
    packages: [
      { id: "pk_n1", name: "4 rellenos", sessions: 4, price: 1100, validDays: 120 },
      { id: "pk_n2", name: "3 lifting de pestañas", sessions: 3, price: 1400, validDays: 150 },
    ],
    brand: { primary: "#6B3A5B", onPrimary: "#FFFFFF", accent: "#E8A6C1", logoText: "EN" },
    messages: messagesFor(est, "cercano"),
    createdAt: "2026-07-15T12:00:00.000Z",
  });
  nacar.staff = ["Ana", "Caro"];
  return [cafe, nacar];
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  "Ana", "Luis", "Mariana", "Jorge", "Sofía", "Carlos", "Valeria", "Diego", "Fernanda", "Ricardo",
  "Paola", "Andrés", "Daniela", "Héctor", "Camila", "Rubén", "Lucía", "Óscar", "Regina", "Manuel",
  "Ximena", "Alejandro", "Renata", "Iván", "Gabriela", "Emilio", "Natalia", "Sergio", "Karla", "Pablo",
  "Itzel", "Arturo", "Brenda", "Tomás", "Alma", "Raúl", "Elena", "Mauricio", "Fátima", "Gerardo",
  "Rosa", "Julián", "Martha", "Rodrigo", "Andrea", "Ernesto", "Leticia", "Adrián", "Mónica", "Saúl",
];
const FIRST_F = [
  "Mariana", "Sofía", "Valeria", "Fernanda", "Paola", "Daniela", "Camila", "Lucía", "Regina", "Ximena",
  "Renata", "Gabriela", "Natalia", "Karla", "Itzel", "Brenda", "Alma", "Elena", "Fátima", "Rosa",
  "Martha", "Andrea", "Leticia", "Mónica", "Ivonne", "Perla",
];
const LAST = [
  "García", "Moreno", "Valenzuela", "Romero", "Durazo", "Ibarra", "Montaño", "López", "Castro", "Félix",
  "Encinas", "Molina", "Rivera", "Gámez", "Bojórquez", "Salazar", "Leyva", "Aguilar", "Coronado", "Ruiz",
];

const COMMENTS: Record<string, { good: string[]; bad: string[] }> = {
  biz_nogal: {
    good: ["El latte de nuez es el mejor de Hermosillo.", "Muy buena atención, siempre amables.", "El pan de elote recién salido, increíble.", "Lugar tranquilo para trabajar, buen Wi-Fi."],
    bad: ["Los sábados la espera fue de más de 20 minutos.", "El café llegó tibio y tardaron en atenderme.", "Mucha espera el sábado en la mañana, faltó personal.", "El Wi-Fi no funcionaba."],
  },
  biz_nacar: {
    good: ["Me encantó el diseño, súper detallista.", "Las uñas me duraron 3 semanas perfectas.", "Muy limpio y puntual."],
    bad: ["Me hicieron esperar 30 minutos aunque tenía cita.", "Se me levantó el gelish a los 5 días."],
  },
};

type Profile = { n: number; freq: [number, number]; since: [number, number]; age: [number, number] };

interface GenOpts {
  business: Business;
  seed: number;
  names: string[];
  profiles: Profile[];
  spent: [number, number];
  hours: number[];
  birthdaysToday: number[];
  birthdaysWeek: number[];
}

function generate(o: GenOpts, now: Date) {
  const rand = mulberry32(o.seed);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const nowMs = now.getTime();
  const b = o.business;
  const goal = b.loyalty.goal;

  const customers: Customer[] = [];
  const visits: Visit[] = [];
  const redemptions: Redemption[] = [];
  const reviews: Review[] = [];
  const contacts: ContactLog[] = [];
  const packages: CustomerPackage[] = [];
  const taps: TapEvent[] = [];
  const prefix = b.id.replace("biz_", "");

  let idx = 0;
  for (const p of o.profiles) {
    for (let i = 0; i < p.n; i++) {
      const name = `${o.names[idx % o.names.length]} ${pick(LAST)}`;
      const age = Math.round(p.age[0] + rand() * (p.age[1] - p.age[0]));
      const since = Math.round(p.since[0] + rand() * (p.since[1] - p.since[0]));
      const freq = p.freq[0] + rand() * (p.freq[1] - p.freq[0]);
      const joinedAt = nowMs - age * DAY - Math.round(rand() * 8) * 3600_000;

      let bday: Date;
      if (o.birthdaysToday.includes(idx)) bday = new Date(nowMs);
      else if (o.birthdaysWeek.includes(idx)) bday = new Date(nowMs + (2 + (idx % 4)) * DAY);
      else bday = new Date(nowMs + Math.round(rand() * 365) * DAY);

      const id = `c_${prefix}_${String(idx + 1).padStart(3, "0")}`;
      const customer: Customer = {
        id,
        businessId: b.id,
        code: String(1000 + Math.floor(rand() * 9000)) + String(idx).padStart(2, "0"),
        name,
        phone: `52662${String(Math.floor(1000000 + rand() * 8999999))}`,
        birthday: `${String(bday.getMonth() + 1).padStart(2, "0")}-${String(bday.getDate()).padStart(2, "0")}`,
        joinedAt: new Date(joinedAt).toISOString(),
        acceptedPrivacy: true,
        stamps: 0,
        saldoCentavos: 0,
      };

      const lastVisit = nowMs - since * DAY;
      const times: number[] = [];
      for (let t = joinedAt; t <= lastVisit; t += freq * (0.7 + rand() * 0.6) * DAY) times.push(t);
      if (times.length === 0 || times[times.length - 1] < lastVisit - DAY) times.push(lastVisit);

      let stamps = 0;
      for (const vt of times) {
        const d = new Date(vt);
        d.setHours(pick(o.hours), Math.floor(rand() * 60), 0, 0);
        if (d.getTime() > nowMs) d.setTime(nowMs - 3600_000);
        const spent = rand() < 0.8 ? Math.round(o.spent[0] + rand() * (o.spent[1] - o.spent[0])) : undefined;
        visits.push({ id: `v_${prefix}_${visits.length + 1}`, customerId: id, at: d.toISOString(), spent, stamps: 1, staff: pick(b.staff) });
        stamps += 1;
        if (stamps >= goal) {
          stamps -= goal;
          redemptions.push({ id: `r_${prefix}_${redemptions.length + 1}`, customerId: id, at: d.toISOString(), reward: b.loyalty.reward });
        }
      }
      if (idx % 6 === 1) stamps = goal - 1;
      customer.stamps = stamps;
      customers.push(customer);

      // Paquetes de sesiones (solo si el negocio los ofrece)
      if (b.packages.length && rand() < 0.4) {
        const def = pick(b.packages);
        const bought = lastVisit - Math.round(rand() * 60) * DAY;
        const used = Math.min(def.sessions, Math.floor(rand() * def.sessions));
        let remaining = def.sessions - used;
        let expires = bought + def.validDays * DAY;
        // Algunos casos para la vista Hoy: por terminarse y por vencer
        if (idx % 5 === 0) remaining = Math.min(2, def.sessions);
        if (idx % 7 === 3) expires = nowMs + 5 * DAY;
        packages.push({
          id: `cp_${prefix}_${packages.length + 1}`,
          customerId: id,
          packageId: def.id,
          name: def.name,
          total: def.sessions,
          remaining,
          purchasedAt: new Date(bought).toISOString(),
          expiresAt: new Date(expires).toISOString(),
        });
      }

      if (rand() < 0.45) {
        const bad = rand() < 0.28;
        const rating = bad ? 1 + Math.floor(rand() * 3) : 4 + Math.round(rand());
        const pool = COMMENTS[b.id] ?? COMMENTS.biz_nogal;
        reviews.push({
          id: `rv_${prefix}_${reviews.length + 1}`,
          businessId: b.id,
          customerId: id,
          at: new Date(lastVisit + 3600_000).toISOString(),
          rating,
          comment: bad ? pick(pool.bad) : rand() < 0.5 ? pick(pool.good) : undefined,
          sentToGoogle: rating >= b.reviews.threshold,
          resolvedAt: bad && since > 14 ? new Date(lastVisit + 2 * DAY).toISOString() : undefined,
        });
      }

      // Contactos: algunos recientes y algunos que regresaron después del mensaje
      if (idx === 20 || idx === 23) {
        contacts.push({ id: `ct_${prefix}_${contacts.length + 1}`, customerId: id, at: new Date(nowMs - 3 * DAY).toISOString(), channel: "whatsapp", reason: "te-extranamos", by: "Ana" });
      }
      if (idx === 3 || idx === 5 || idx === 11) {
        contacts.push({ id: `ct_${prefix}_${contacts.length + 1}`, customerId: id, at: new Date(lastVisit - 4 * DAY).toISOString(), channel: "whatsapp", reason: "te-extranamos", by: "Ana" });
      }
      idx++;
    }
  }

  const buttons: TapEvent["button"][] = b.blocks.menu
    ? ["menu", "menu", "menu", "wifi", "wifi", "unirme", "opinar", "ubicacion", "redes"]
    : ["servicios", "servicios", "agendar", "agendar", "unirme", "opinar", "ubicacion", "redes"];
  const nTaps = customers.length * 12;
  for (let i = 0; i < nTaps; i++) {
    taps.push({ businessId: b.id, at: new Date(nowMs - rand() * 30 * DAY).toISOString(), button: pick(buttons) });
  }
  // Aperturas de la página: siempre más que inscripciones.
  const nuevos30 = customers.filter((c) => nowMs - new Date(c.joinedAt).getTime() <= 30 * DAY).length;
  const aperturas = Math.round(nuevos30 * (3.5 + rand() * 2)) + 20;
  for (let i = 0; i < aperturas; i++) {
    taps.push({ businessId: b.id, at: new Date(nowMs - rand() * 30 * DAY).toISOString(), button: "abrir" });
  }

  return { customers, visits, redemptions, reviews, contacts, packages, taps };
}

export function createSeed(now = new Date()): FullDB {
  const [cafe, nacar] = demoBusinesses();
  const a = generate(
    {
      business: cafe,
      seed: 20261117,
      names: FIRST,
      profiles: [
        { n: 18, freq: [3, 9], since: [0, 6], age: [40, 150] },
        { n: 9, freq: [5, 10], since: [20, 35], age: [60, 150] },
        { n: 7, freq: [10, 20], since: [70, 110], age: [120, 180] },
        { n: 10, freq: [4, 8], since: [0, 6], age: [1, 7] },
        { n: 6, freq: [12, 20], since: [5, 18], age: [30, 90] },
      ],
      spent: [55, 195],
      hours: [8, 8, 9, 9, 10, 16, 17, 18, 19],
      birthdaysToday: [2, 21],
      birthdaysWeek: [7, 30, 40],
    },
    now,
  );
  const b = generate(
    {
      business: nacar,
      seed: 777,
      names: FIRST_F,
      profiles: [
        { n: 12, freq: [14, 22], since: [0, 14], age: [60, 120] },
        { n: 6, freq: [14, 21], since: [45, 70], age: [80, 120] },
        { n: 3, freq: [20, 30], since: [100, 120], age: [110, 125] },
        { n: 5, freq: [14, 21], since: [0, 5], age: [1, 7] },
      ],
      spent: [200, 600],
      hours: [11, 12, 13, 16, 17, 18, 19],
      birthdaysToday: [4],
      birthdaysWeek: [9, 17],
    },
    now,
  );

  // Demo de alerta: Caro registra hoy mucho más que su promedio en el café.
  const nowMs = now.getTime();
  a.customers.slice(0, 9).forEach((c, i) => {
    const at = new Date(nowMs - (i + 1) * 20 * 60000);
    if (at.toDateString() !== now.toDateString()) return;
    a.visits.push({ id: `v_alerta_${i}`, customerId: c.id, at: at.toISOString(), stamps: 1, staff: "Caro" });
    c.stamps = Math.min(c.stamps + 1, cafe.loyalty.goal);
  });

  const merge = <K extends keyof typeof a>(k: K) => [...a[k], ...b[k]] as (typeof a)[K];
  const visits = merge("visits").sort((x, y) => x.at.localeCompare(y.at));
  return {
    version: DB_VERSION,
    activeBusinessId: cafe.id,
    businesses: [cafe, nacar],
    customers: merge("customers"),
    visits,
    redemptions: merge("redemptions"),
    packages: merge("packages"),
    reviews: merge("reviews"),
    contacts: merge("contacts"),
    taps: merge("taps"),
  };
}
