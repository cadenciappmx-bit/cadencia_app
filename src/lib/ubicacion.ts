// El punto exacto del local, para que la cartera avise cuando el cliente pasa
// cerca. Las dos carteras piden latitud y longitud; nadie las sabe de memoria,
// así que se aceptan pegadas de Google Maps en cualquiera de sus formas.

export interface Punto {
  lat: number;
  lng: number;
}

const enRango = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

const punto = (lat: number, lng: number): Punto | null =>
  enRango(lat, lng) ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } : null;

/**
 * Saca el punto de lo que sea que hayan pegado: las coordenadas solas, el
 * enlace largo de Google Maps, el de "compartir" o el de la app.
 */
export function leerPunto(texto: string): Punto | null {
  const t = (texto ?? "").trim();
  if (!t) return null;

  // "19.4326, -99.1332" o "19.4326 -99.1332"
  const sueltas = /^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(t);
  if (sueltas) return punto(Number(sueltas[1]), Number(sueltas[2]));

  // El punto exacto que Maps pone al final del enlace: !3d19.43!4d-99.13.
  // Va antes que el "@", que es el centro del mapa y no siempre es el local.
  const bang = /!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/.exec(t);
  if (bang) return punto(Number(bang[1]), Number(bang[2]));

  // El enlace largo de Google Maps: .../@19.4326,-99.1332,17z
  const arroba = /@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/.exec(t);
  if (arroba) return punto(Number(arroba[1]), Number(arroba[2]));

  // ?q=19.43,-99.13 · ?query=... · ?ll=... · ?daddr=...
  // Las largas van primero: si no, "query" se confunde con "q".
  const consulta = /[?&](?:query|destination|daddr|center|q|ll)=(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/.exec(t);
  if (consulta) return punto(Number(consulta[1]), Number(consulta[2]));

  return null;
}

/** Los enlaces cortos no traen el punto adentro: hay que abrirlos primero. */
export const esEnlaceCorto = (texto: string) =>
  /maps\.app\.goo\.gl|goo\.gl\/maps/i.test(texto ?? "");

export const puntoComoTexto = (p: Punto) => `${p.lat}, ${p.lng}`;

export const enlaceDeMapa = (p: Punto) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;

/** Todos los puntos de un negocio: el del local y los de sus sucursales.
 *
 *  Apple admite hasta diez y Google varios; con uno solo, un negocio con
 *  sucursales dejaba fuera a todas menos una. Se quitan los repetidos a ojo
 *  de cuatro decimales, que son unos diez metros: dos sucursales no están a
 *  diez metros, pero el punto del negocio y el de su local principal sí
 *  suelen ser el mismo escrito dos veces.
 */
export function puntosDelNegocio(b: {
  coords?: { lat: number; lng: number };
  sucursales?: { coords?: { lat: number; lng: number }; activa: boolean }[];
}): { lat: number; lng: number }[] {
  const todos = [
    ...(b.coords ? [b.coords] : []),
    ...(b.sucursales ?? []).filter((s) => s.activa && s.coords).map((s) => s.coords!),
  ];
  const vistos = new Set<string>();
  const unicos: { lat: number; lng: number }[] = [];
  for (const p of todos) {
    const llave = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
    if (vistos.has(llave)) continue;
    vistos.add(llave);
    unicos.push(p);
  }
  return unicos.slice(0, 10);
}
