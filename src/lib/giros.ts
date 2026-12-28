// Plantillas por giro (tabla "Giros y plantillas" del documento maestro).
// Cada giro arranca con su página, mecánica, premio y mensajes; el dueño
// puede cambiar todo después.

import type { Business, Giro, Mecanica, MessageTemplates, PackageDef, ServiceItem, Tono } from "./types";
import { DEFAULT_RULES, balanceText, unidadPlural } from "./loyalty";
import { SELLO_POR_GIRO } from "./sellos";

export { unidadPlural };

export interface GiroTemplate {
  giro: Giro;
  label: string;
  ejemplos: string; // para la tarjeta del asistente
  standLabel: string; // botón principal de la página
  usaMenu: boolean; // muestra "Ver el menú" (link o archivo)
  mecanica: Mecanica;
  goal: number;
  reward: string;
  unidad: string; // "sello", "corte", "lavado"...
  pesosPorPunto: number;
  missDays: number;
  missLabel: string; // cómo se describe en la tabla
  blocks: Business["blocks"];
  services: Omit<ServiceItem, "id">[];
  packages: Omit<PackageDef, "id">[];
  recordatorio: string; // texto del "te echamos de menos" del giro
  colors: { primary: string; accent: string };
  tagline: string;
}

const blocks = (p: Partial<Business["blocks"]>): Business["blocks"] => ({
  menu: false,
  servicios: false,
  agendar: false,
  wifi: false,
  ubicacion: true,
  redes: true,
  fechas: false,
  ...p,
});

export const GIROS: Record<Giro, GiroTemplate> = {
  cafeteria: {
    giro: "cafeteria",
    label: "Cafetería",
    ejemplos: "Café, té, postres",
    standLabel: "Ver el menú",
    usaMenu: true,
    mecanica: "sellos",
    goal: 8,
    reward: "1 café gratis",
    unidad: "sello",
    pesosPorPunto: 10,
    missDays: 10,
    missLabel: "10 días",
    blocks: blocks({ menu: true, wifi: true }),
    services: [],
    packages: [],
    recordatorio: "¡Hola {nombre}! Te echamos de menos en {negocio}. Tu café te espera; llevas {saldo}. ☕",
    colors: { primary: "#3B2A20", accent: "#C8873A" },
    tagline: "Café de especialidad",
  },
  restaurante: {
    giro: "restaurante",
    label: "Restaurante o bar",
    ejemplos: "Comida, bares, cantinas",
    standLabel: "Ver el menú",
    usaMenu: true,
    mecanica: "puntos",
    goal: 300,
    reward: "Postre o 2x1",
    unidad: "punto",
    pesosPorPunto: 10,
    missDays: 21,
    missLabel: "21 días",
    blocks: blocks({ menu: true, wifi: true, agendar: true }),
    services: [],
    packages: [],
    recordatorio: "¡Hola {nombre}! Hace rato no te vemos en {negocio}. Tienes {saldo}; ven y sigue sumando.",
    colors: { primary: "#7A1F1F", accent: "#E3B04B" },
    tagline: "Cocina de la casa",
  },
  panaderia: {
    giro: "panaderia",
    label: "Panadería o nevería",
    ejemplos: "Pan, helados, paletas",
    standLabel: "Ver productos",
    usaMenu: true,
    mecanica: "sellos",
    goal: 8,
    reward: "1 pieza o helado gratis",
    unidad: "sello",
    pesosPorPunto: 10,
    missDays: 7,
    missLabel: "7 días",
    blocks: blocks({ menu: true, servicios: true }),
    services: [
      { name: "Pan recién salido", note: "7:00 y 17:00" },
      { name: "Concha", price: 14 },
      { name: "Coyota", price: 18 },
    ],
    packages: [],
    recordatorio: "¡Hola {nombre}! El pan de hoy ya salió en {negocio}. Llevas {saldo}. 🥐",
    colors: { primary: "#8A4B2A", accent: "#F2C36B" },
    tagline: "Pan del día",
  },
  barberia: {
    giro: "barberia",
    label: "Barbería",
    ejemplos: "Cortes, barba",
    standLabel: "Servicios y precios",
    usaMenu: false,
    mecanica: "sellos",
    goal: 5,
    reward: "1 corte gratis",
    unidad: "corte",
    pesosPorPunto: 10,
    missDays: 28,
    missLabel: "4 semanas",
    blocks: blocks({ servicios: true, agendar: true, wifi: true }),
    services: [
      { name: "Corte clásico", price: 180, note: "40 min" },
      { name: "Corte + barba", price: 260, note: "60 min" },
      { name: "Arreglo de barba", price: 120, note: "25 min" },
    ],
    packages: [],
    recordatorio: "¡Qué onda {nombre}! Ya te toca corte en {negocio}. Llevas {saldo}. ¿Te apartamos lugar? 💈",
    colors: { primary: "#1C1C1C", accent: "#C9A227" },
    tagline: "Cortes y barba",
  },
  estetica: {
    giro: "estetica",
    label: "Uñas, estética o salón",
    ejemplos: "Uñas, pestañas, cabello",
    standLabel: "Servicios y precios",
    usaMenu: false,
    mecanica: "sellos",
    goal: 6,
    reward: "1 retoque gratis",
    unidad: "visita",
    pesosPorPunto: 10,
    missDays: 21,
    missLabel: "3 semanas",
    blocks: blocks({ servicios: true, agendar: true }),
    services: [
      { name: "Gelish manos", price: 280, note: "60 min" },
      { name: "Acrílico", price: 450, note: "90 min" },
      { name: "Retoque", price: 250, note: "60 min" },
    ],
    packages: [{ name: "4 retoques", sessions: 4, price: 900, validDays: 120 }],
    recordatorio: "¡Hola {nombre}! Ya toca tu relleno de uñas en {negocio}. ¿Te agendamos? 💅",
    colors: { primary: "#6B3A5B", accent: "#E8A6C1" },
    tagline: "Uñas y belleza",
  },
  spa: {
    giro: "spa",
    label: "Spa o masajes",
    ejemplos: "Masajes, faciales",
    standLabel: "Servicios",
    usaMenu: false,
    mecanica: "paquetes",
    goal: 6,
    reward: "1 sesión gratis",
    unidad: "sesión",
    pesosPorPunto: 10,
    missDays: 42,
    missLabel: "6 semanas",
    blocks: blocks({ servicios: true, agendar: true }),
    services: [
      { name: "Masaje relajante", price: 650, note: "60 min" },
      { name: "Masaje descontracturante", price: 750, note: "60 min" },
      { name: "Facial hidratante", price: 600, note: "50 min" },
    ],
    packages: [{ name: "5 masajes", sessions: 5, price: 2900, validDays: 180 }],
    recordatorio: "Hola {nombre}, en {negocio} te tenemos lista tu próxima sesión. Mereces un respiro. 🌿",
    colors: { primary: "#2F4A43", accent: "#C8B48A" },
    tagline: "Masajes y bienestar",
  },
  clinica: {
    giro: "clinica",
    label: "Clínica o consultorio",
    ejemplos: "Podología, dental, fisio, nutrición",
    standLabel: "Servicios",
    usaMenu: false,
    mecanica: "paquetes",
    goal: 6,
    reward: "Sesión gratis o descuento",
    unidad: "sesión",
    pesosPorPunto: 10,
    missDays: 30,
    missLabel: "Según el control del profesional",
    blocks: blocks({ servicios: true, agendar: true, wifi: true }),
    services: [
      { name: "Consulta", price: 500 },
      { name: "Sesión de seguimiento", price: 400 },
    ],
    packages: [{ name: "6 sesiones", sessions: 6, price: 2100, validDays: 120 }],
    recordatorio: "Hola {nombre}, le recordamos su revisión de control en {negocio}. ¿Le agendamos?",
    colors: { primary: "#1F4E79", accent: "#7CC6C1" },
    tagline: "Atención profesional",
  },
  gimnasio: {
    giro: "gimnasio",
    label: "Gimnasio o estudio",
    ejemplos: "Yoga, spinning, box",
    standLabel: "Horario de clases",
    usaMenu: false,
    mecanica: "paquetes",
    goal: 10,
    reward: "Clase gratis o pase para un amigo",
    unidad: "clase",
    pesosPorPunto: 10,
    missDays: 7,
    missLabel: "7 días",
    blocks: blocks({ servicios: true, agendar: true }),
    services: [
      { name: "Spinning", note: "Lun, mié y vie · 7:00 y 19:00" },
      { name: "Yoga", note: "Mar y jue · 8:00" },
      { name: "Box", note: "Sáb · 9:00" },
    ],
    packages: [
      { name: "10 clases", sessions: 10, price: 1200, validDays: 45 },
      { name: "20 clases", sessions: 20, price: 2100, validDays: 60 },
    ],
    recordatorio: "¡{nombre}! Te extrañamos en clase. Tienes {saldo}. ¡Te esperamos en {negocio}! 💪",
    colors: { primary: "#111827", accent: "#F97316" },
    tagline: "Clases por hora",
  },
  floreria: {
    giro: "floreria",
    label: "Florería",
    ejemplos: "Ramos, arreglos, regalos",
    standLabel: "Ver arreglos",
    usaMenu: true,
    mecanica: "sellos",
    goal: 6,
    reward: "Un ramo de temporada",
    unidad: "compra",
    pesosPorPunto: 10,
    missDays: 30,
    missLabel: "30 días",
    blocks: blocks({ menu: true, servicios: true, agendar: true }),
    services: [{ name: "Ramo de temporada" }, { name: "Arreglo personalizado" }],
    packages: [],
    recordatorio: "¡Hola {nombre}! Ya llegaron las flores de temporada a {negocio}. Llevas {saldo}. ¿Te mostramos los nuevos ramos?",
    colors: { primary: "#552035", accent: "#FFCBD0" },
    tagline: "Flores y arreglos de temporada",
  },
  detailing: {
    giro: "detailing",
    label: "Detailer · Detallado automotriz",
    ejemplos: "Pulido, interiores, protección",
    standLabel: "Ver servicios",
    usaMenu: false,
    mecanica: "sellos",
    goal: 4,
    reward: "Sellado de cristales",
    unidad: "servicio",
    pesosPorPunto: 10,
    missDays: 90,
    missLabel: "90 días",
    blocks: blocks({ servicios: true, agendar: true }),
    services: [{ name: "Pulido" }, { name: "Detallado interior" }, { name: "Protección de pintura" }],
    packages: [],
    recordatorio: "¡Hola {nombre}! ¿Agendamos el próximo servicio de tu auto en {negocio}? Llevas {saldo}.",
    colors: { primary: "#34204B", accent: "#D1C3F3" },
    tagline: "Detallado y protección automotriz",
  },
  autolavado: {
    giro: "autolavado",
    label: "Autolavado",
    ejemplos: "Lavado, encerado",
    standLabel: "Servicios y precios",
    usaMenu: false,
    mecanica: "sellos",
    goal: 5,
    reward: "1 lavado gratis",
    unidad: "lavado",
    pesosPorPunto: 10,
    missDays: 21,
    missLabel: "3 semanas",
    blocks: blocks({ servicios: true, wifi: true }),
    services: [
      { name: "Lavado exterior", price: 120 },
      { name: "Lavado completo", price: 200 },
      { name: "Encerado", price: 350 },
    ],
    packages: [],
    recordatorio: "¡Hola {nombre}! Tu carro ya pide su lavada en {negocio}. Llevas {saldo}. 🚗",
    colors: { primary: "#0E4C92", accent: "#38BDF8" },
    tagline: "Tu carro como nuevo",
  },
  veterinaria: {
    giro: "veterinaria",
    label: "Veterinaria o estética canina",
    ejemplos: "Baño, consulta",
    standLabel: "Servicios",
    usaMenu: false,
    mecanica: "sellos",
    goal: 6,
    reward: "1 baño gratis",
    unidad: "visita",
    pesosPorPunto: 10,
    missDays: 42,
    missLabel: "6 semanas",
    blocks: blocks({ servicios: true, agendar: true }),
    services: [
      { name: "Baño perro chico", price: 220 },
      { name: "Baño perro grande", price: 350 },
      { name: "Consulta", price: 400 },
    ],
    packages: [],
    recordatorio: "¡Hola {nombre}! Ya le toca baño a tu peludito en {negocio}. 🐶",
    colors: { primary: "#2E5E4E", accent: "#F4B942" },
    tagline: "Cuidamos a tu mascota",
  },
  tienda: {
    giro: "tienda",
    label: "Tienda o boutique",
    ejemplos: "Ropa, accesorios",
    standLabel: "Ver catálogo",
    usaMenu: true,
    mecanica: "cashback",
    goal: 500,
    reward: "Cupón de descuento",
    unidad: "punto",
    pesosPorPunto: 10,
    missDays: 45,
    missLabel: "45 días",
    blocks: blocks({ menu: true }),
    services: [],
    packages: [],
    recordatorio: "¡Hola {nombre}! Llegaron cosas nuevas a {negocio}. Tienes {saldo} para tu próxima compra.",
    colors: { primary: "#262626", accent: "#D4A373" },
    tagline: "Moda y accesorios",
  },
};

export const GIRO_ORDER: Giro[] = [
  "cafeteria",
  "panaderia",
  "barberia",
  "restaurante",
  "estetica",
  "spa",
  "clinica",
  "gimnasio",
  "floreria",
  "autolavado",
  "detailing",
  "veterinaria",
  "tienda",
];

// Mensajes base por tono; el del giro sustituye el "te echamos de menos".
const TONOS: Record<Tono, Omit<MessageTemplates, "teExtranamos">> = {
  cercano: {
    cercaPremio: "¡Hola {nombre}! Te {faltan} para {premio} en {negocio}. ¡Te esperamos!",
    cumpleanos: "¡Feliz cumpleaños, {nombre}! 🎉 En {negocio} te tenemos un regalo: {premio}. Pasa esta semana.",
    bienvenida: "¡Hola {nombre}! Gracias por unirte a la tarjeta de {negocio}. 🙌",
    paqueteBajo: "¡Hola {nombre}! Te quedan {saldo} de tu paquete en {negocio}. ¿Lo renovamos?",
    paqueteVence: "¡Hola {nombre}! Tu paquete en {negocio} vence en {dias} días y aún tienes {saldo}. ¡Aprovéchalas!",
    saldoVence: "¡Hola {nombre}! Tus {saldo} en {negocio} vencen en {dias} días. ¡Ven a usarlos antes de que se pierdan!",
  },
  formal: {
    cercaPremio: "Estimado(a) {nombre}: le {faltan} para obtener {premio} en {negocio}.",
    cumpleanos: "{nombre}, en {negocio} le deseamos un feliz cumpleaños. Le esperamos con un obsequio: {premio}.",
    bienvenida: "{nombre}, gracias por registrarse en el programa de {negocio}.",
    paqueteBajo: "{nombre}, le informamos que le quedan {saldo} de su paquete en {negocio}.",
    paqueteVence: "{nombre}, su paquete en {negocio} vence en {dias} días; aún tiene {saldo}.",
    saldoVence: "{nombre}, le recordamos que sus {saldo} en {negocio} vencen en {dias} días.",
  },
  divertido: {
    cercaPremio: "¡{nombre}! Estás a nada: te {faltan} para {premio} en {negocio}. 🔥",
    cumpleanos: "¡Feliz cumple, {nombre}! 🥳 En {negocio} te toca regalo: {premio}.",
    bienvenida: "¡Bienvenid@ a la banda de {negocio}, {nombre}! 🎉",
    paqueteBajo: "¡{nombre}! Solo te quedan {saldo}. ¿Recargamos? 😎",
    paqueteVence: "¡Ojo {nombre}! Tu paquete vence en {dias} días y tienes {saldo}. ¡No las pierdas!",
    saldoVence: "¡{nombre}, alerta! 🚨 Tus {saldo} en {negocio} se van en {dias} días. ¡Úsalos!",
  },
};

export function messagesFor(t: GiroTemplate, tono: Tono): MessageTemplates {
  return { teExtranamos: t.recordatorio, ...TONOS[tono] };
}

// Color de texto legible sobre un color de marca.
export function onColor(hex: string) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.4 ? "#16233A" : "#FFFFFF";
}

export function slugify(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "mi-negocio"
  );
}

export function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean);
  const skip = new Set(["de", "del", "la", "el", "los", "las", "y"]);
  const sig = words.filter((w) => !skip.has(w.toLowerCase()));
  return ((sig[0]?.[0] ?? "") + (sig[1]?.[0] ?? "")).toUpperCase() || "MN";
}

let n = 0;
export const newId = (p: string) => `${p}_${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function businessFromTemplate(giro: Giro, overrides: Partial<Business> = {}): Business {
  const t = GIROS[giro];
  const name = overrides.name ?? "Mi negocio";
  return {
    id: newId("biz"),
    slug: slugify(name),
    name,
    giro,
    tagline: t.tagline,
    city: "",
    address: "",
    hours: "",
    phoneWhatsApp: "",
    googleReviewUrl: "",
    menu: { kind: "ninguno" },
    services: t.services.map((s) => ({ ...s, id: newId("s") })),
    brand: {
      primary: t.colors.primary,
      onPrimary: onColor(t.colors.primary),
      accent: t.colors.accent,
      logoText: initials(name),
      sello: SELLO_POR_GIRO[giro],
    },
    loyalty: {
      mecanica: t.mecanica,
      goal: t.goal,
      reward: t.reward,
      unidad: t.unidad,
      puntosPorBloque: 1,
      pesosPorBloque: t.pesosPorPunto,
      canje: "premio",
      valorPuntoCentavos: 50,
      minPuntosCanje: 100,
      cashbackPct: 5,
      minSaldoUsoCentavos: 5000,
      stampForPrivateReview: false,
      vence: { activo: false, modo: "inactividad", dias: 90, avisoDias: 14 },
    },
    rules: { ...DEFAULT_RULES, ...(t.mecanica === "puntos" || t.mecanica === "cashback" ? { ticket: "opcional" as const } : {}) },
    staff: ["Ana", "Beto"],
    packages: t.packages.map((p) => ({ ...p, id: newId("pk") })),
    reviews: { threshold: 4, askEveryoneForGoogle: false },
    missDays: t.missDays,
    tono: "cercano",
    messages: messagesFor(t, "cercano"),
    blocks: { ...t.blocks },
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

// Texto del saldo según la mecánica: "5 de 8 sellos", "120 puntos", "$34.50 de saldo".
export function saldoTexto(b: Business, stamps: number, saldoCentavos = 0) {
  return balanceText(b, { stamps, saldoCentavos });
}
