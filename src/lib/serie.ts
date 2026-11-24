// La curvita que va debajo de una cifra del tablero.
//
// Son los mismos números de arriba, repartidos por día. No se inventa nada
// ni se suaviza nada: si un día no hubo visitas, ese día vale cero. Y si en
// todo el periodo no hubo ninguna, la curva no se dibuja, porque una línea
// plana puesta de adorno se lee como un dato y no lo es.

import type { DB } from "@/lib/types";
import { DAY } from "@/lib/analytics";

/** Reparte en cubetas de un día los eventos que caen en el periodo. */
function porDia(fechas: string[], desde: number, dias: number): number[] {
  const cubetas = Array(dias).fill(0) as number[];
  for (const iso of fechas) {
    const i = Math.floor((new Date(iso).getTime() - desde) / DAY);
    if (i >= 0 && i < dias) cubetas[i]++;
  }
  return cubetas;
}

export interface SeriesDelPulso {
  visitas: number[];
  regresos: number[];
  porAviso: number[];
}

/** Las tres curvas del pulso, sobre la misma ventana de días que las cifras. */
export function seriesDelPulso(db: DB, now = new Date(), dias = 30): SeriesDelPulso {
  // Se arranca al principio del día más viejo, para que la última cubeta sea
  // "hoy" completo y no medio día suelto.
  const hoy = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const desde = hoy.getTime() - (dias - 1) * DAY;

  const dentro = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= desde && t <= now.getTime();
  };

  const visitas = db.visits.filter((v) => dentro(v.at)).sort((a, b) => a.at.localeCompare(b.at));

  // Un regreso es la segunda visita de alguien dentro del periodo, y las que
  // siguen: la misma definición que usa la cifra "Regresaron".
  const vistos = new Set<string>();
  const regresos: string[] = [];
  for (const v of visitas) {
    if (vistos.has(v.customerId)) regresos.push(v.at);
    else vistos.add(v.customerId);
  }

  // Y "por tu mensaje" es la primera visita de alguien después de que le
  // escribimos, con el aviso también dentro del periodo.
  const ultimoAviso = new Map<string, string>();
  db.contacts
    .filter((c) => dentro(c.at))
    .forEach((c) => {
      const previo = ultimoAviso.get(c.customerId);
      if (!previo || c.at > previo) ultimoAviso.set(c.customerId, c.at);
    });
  const yaContado = new Set<string>();
  const porAviso: string[] = [];
  for (const v of visitas) {
    const aviso = ultimoAviso.get(v.customerId);
    if (aviso && v.at > aviso && !yaContado.has(v.customerId)) {
      yaContado.add(v.customerId);
      porAviso.push(v.at);
    }
  }

  return {
    visitas: porDia(visitas.map((v) => v.at), desde, dias),
    regresos: porDia(regresos, desde, dias),
    porAviso: porDia(porAviso, desde, dias),
  };
}
