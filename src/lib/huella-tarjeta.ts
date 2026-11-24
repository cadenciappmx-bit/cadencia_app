// Lo que de un negocio se ve en la tarjeta guardada.
//
// Sirve para no molestar a las carteras de balde: si el dueño cambió el horario
// de su página, nadie necesita que su iPhone se despierte. Si cambió el color,
// el logo, el premio o un recado, sí.

import type { Business } from "./types";

export function huellaTarjeta(b: Business): string {
  return JSON.stringify([
    b.name,
    b.textoCerca ?? "",
    b.avisoFijo ?? "",
    b.coords?.lat,
    b.coords?.lng,
    // Las sucursales también: de ellas salen los puntos donde la tarjeta
    // aparece al pasar cerca.
    (b.sucursales ?? []).filter((s) => s.activa).map((s) => [s.name, s.coords?.lat, s.coords?.lng]),
    b.brand?.primary,
    b.brand?.onPrimary,
    b.brand?.accent,
    b.brand?.sello,
    b.brand?.logoDataUrl?.length ?? 0,
    b.loyalty?.mecanica,
    b.loyalty?.reward,
    b.loyalty?.goal,
    b.loyalty?.unidad,
    b.loyalty?.premios,
    b.address,
    b.phoneWhatsApp,
    b.hours,
  ]);
}
