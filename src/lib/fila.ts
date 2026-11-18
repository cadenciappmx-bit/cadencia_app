// Traducción entre una fila de "negocios" y el Business que usan las pantallas.
// Vive aparte de remote.ts para que también lo pueda usar el servidor
// (las rutas de /api), que no puede importar módulos de navegador.

import { DEFAULT_RULES } from "./loyalty";
import type { Business } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Fila = Record<string, any>;

export interface StaffMember {
  id: string;
  name: string;
}

// Campos de Business que tienen columna propia; el resto va en "config".
const PROPIOS = ["id", "slug", "name", "giro", "loyalty", "rules", "packages", "staff", "staffMembers", "createdAt"] as const;

export function businessToRow(b: Business) {
  const config: Fila = { ...b };
  PROPIOS.forEach((k) => delete config[k]);
  return { nombre: b.name, giro: b.giro, config, lealtad: b.loyalty, reglas: b.rules, paquetes: b.packages };
}

export function rowToBusiness(r: Fila, staff: StaffMember[] = []): Business {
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
