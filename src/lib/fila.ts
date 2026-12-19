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
  sucursalId?: string;
}

// Campos de Business que tienen columna propia; el resto va en "config".
const PROPIOS = ["id", "slug", "name", "giro", "loyalty", "rules", "packages", "staff", "staffMembers",
                 "createdAt", "zona", "sucursales", "rol", "miSucursal", "activo"] as const;

export function businessToRow(b: Business) {
  const config: Fila = { ...b };
  PROPIOS.forEach((k) => delete config[k]);
  // La zona solo viaja si el negocio ya la tiene: así nadie la pisa sin querer
  // al guardar desde una pantalla que no la cargó.
  return { nombre: b.name, giro: b.giro, config, lealtad: b.loyalty, reglas: b.rules, paquetes: b.packages,
           ...(b.zona ? { zona_horaria: b.zona } : {}) };
}

export function rowToBusiness(r: Fila, staff: StaffMember[] = [], extra: Partial<Business> = {}): Business {
  const config = (r.config ?? {}) as Partial<Business>;
  return {
    ...(config as Business),
    id: r.id,
    slug: r.slug,
    name: r.nombre,
    giro: r.giro,
    loyalty: r.lealtad,
    rules: { ...DEFAULT_RULES, ...(r.reglas ?? {}) },
    // La página pública no manda esta columna, y ahí no hace falta: un negocio
    // en pausa ni siquiera abre. Por eso ausente se lee como encendido.
    activo: r.activo !== false,
    packages: r.paquetes ?? [],
    staff: staff.map((s) => s.name),
    staffMembers: staff,
    zona: r.zona_horaria ?? undefined,
    // De `pagina_publica` vienen como filas sueltas; del panel, ya armadas.
    ...(Array.isArray(r.sucursales)
      ? {
          sucursales: (r.sucursales as Fila[]).map((s) => ({
            id: String(s.id),
            clave: s.clave ?? undefined,
            name: String(s.nombre ?? ""),
            coords: s.lat != null && s.lng != null ? { lat: Number(s.lat), lng: Number(s.lng) } : undefined,
            activa: true,
          })),
        }
      : {}),
    createdAt: r.creado_en ?? new Date().toISOString(),
    ...extra,
  };
}
