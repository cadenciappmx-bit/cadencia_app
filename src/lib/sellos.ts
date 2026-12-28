// Qué dibujo lleva cada sello de la tarjeta. El negocio lo elige en Ajustes →
// Marca; si no elige, se usa el de su giro.

import type { Giro } from "./types";

export const SELLOS = [
  { id: "punto", label: "Punto" },
  { id: "taza", label: "Taza" },
  { id: "pan", label: "Pan" },
  { id: "cubiertos", label: "Cubiertos" },
  { id: "tijeras", label: "Tijeras" },
  { id: "flor", label: "Flor" },
  { id: "corazon", label: "Corazón" },
  { id: "estrella", label: "Estrella" },
  { id: "huella", label: "Huella" },
  { id: "pesa", label: "Pesa" },
  { id: "auto", label: "Auto" },
  { id: "bolsa", label: "Bolsa" },
  { id: "cruz", label: "Cruz" },
  { id: "pie", label: "Pie" },
] as const;

export type SelloId = (typeof SELLOS)[number]["id"];

export const SELLO_POR_GIRO: Record<Giro, SelloId> = {
  cafeteria: "taza",
  restaurante: "cubiertos",
  panaderia: "pan",
  barberia: "tijeras",
  estetica: "tijeras",
  spa: "flor",
  clinica: "cruz",
  gimnasio: "pesa",
  floreria: "flor",
  autolavado: "auto",
  detailing: "auto",
  veterinaria: "huella",
  tienda: "bolsa",
};

const IDS = new Set<string>(SELLOS.map((s) => s.id));

/** El sello del negocio: el que eligió, o el de su giro. */
export function selloDe(b: { giro: Giro; brand?: { sello?: string } }): SelloId {
  const elegido = b.brand?.sello;
  return elegido && IDS.has(elegido) ? (elegido as SelloId) : SELLO_POR_GIRO[b.giro];
}
