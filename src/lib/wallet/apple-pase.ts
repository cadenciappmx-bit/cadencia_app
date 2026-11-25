// Armar el pase de Apple de un cliente de verdad: lo usan tanto el botón
// "Agregar a Apple Wallet" como el servicio de actualizaciones, para que el
// pase que se descarga y el que el iPhone pide después sean el mismo.

import { rowToBusiness, type Fila } from "@/lib/fila";
import { rpcDetallado, rpcServidor } from "@/lib/supabase/servidor";
import { armarPkpass, emisorApple, type Tarjeta } from "./apple";
import { firmaLista, firmarManifiesto } from "./apple-firma";

export const SLUG = /^[a-z0-9][a-z0-9-]{0,58}$/;
export const TOKEN = /^[0-9a-f]{64}$/;

/** Que ya esté todo: el identificador del pase y el certificado que lo firma. */
export const appleListo = () => Boolean(emisorApple()) && firmaLista();

/** El serial de un pase es "local-codigo"; el código es lo que va al final. */
export function partirSerial(serial: string): { slug: string; codigo: string } | null {
  const i = serial.lastIndexOf("-");
  if (i <= 0) return null;
  const slug = serial.slice(0, i);
  const codigo = serial.slice(i + 1);
  if (!SLUG.test(slug) || !/^[0-9]{3,10}$/.test(codigo)) return null;
  return { slug, codigo };
}

/** De dónde viene la petición, visto desde afuera. El hospedaje habla con la
 *  app por http aunque el visitante venga por https, y el pase necesita la
 *  dirección pública de verdad: con http, Apple no actualiza nada. */
export function origenDe(req: Request): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (host && proto) return `${proto}://${host}`;
  if (host) return `https://${host}`;
  return new URL(req.url).origin;
}

export interface Pase {
  zip: Buffer;
  serial: string;
  /** Cuándo cambió la tarjeta por última vez, para el encabezado Last-Modified. */
  actualizado: string | null;
}

const tarjetaDeFila = (c: Fila): Tarjeta => ({
  code: String(c.codigo),
  name: String(c.nombre ?? ""),
  stamps: Number(c.saldo ?? 0),
  saldoCentavos: Number(c.saldo_centavos ?? 0),
  premiosUsados: (c.premios_usados as number[]) ?? [],
  aviso: (c.aviso as Tarjeta["aviso"]) ?? undefined,
});

async function armar(fila: Fila, c: Fila, token: string, origin: string, actualizado: string | null): Promise<Pase | null> {
  const e = emisorApple();
  if (!e || !firmaLista()) return null;
  const b = rowToBusiness(fila);
  const cliente = tarjetaDeFila(c);
  const zip = await armarPkpass(b, cliente, e, origin, firmarManifiesto, token);
  return { zip, serial: `${b.slug}-${cliente.code}`, actualizado };
}

/** El pase de quien trae su sesión de cliente (el botón de la tarjeta). */
export async function paseDeToken(slug: string, token: string, origin: string): Promise<Pase | null> {
  const [fila, tarjeta] = await Promise.all([
    rpcServidor<Fila>("pagina_publica", { p_slug: slug }),
    rpcServidor<Fila>("mi_tarjeta", { p_token: token }),
  ]);
  const c = tarjeta?.cliente as Fila | undefined;
  if (!fila || !c || c.negocio_id !== fila.id) return null;
  // El pase se queda con esta llave: de aquí en adelante vale por sí sola,
  // aunque el cliente cierre su sesión en el navegador.
  await rpcServidor("apple_llave", { p_token: token, p_serial: `${fila.slug}-${c.codigo}` });
  return armar(fila, c, token, origin, null);
}

/**
 * El pase que el iPhone pide por su serial, ya registrado.
 *
 * Devuelve además si la base contestó. Hace falta: cuando este pase no se
 * puede armar, quien llama tiene que decidir entre un 401 —que hace que Apple
 * borre el pase del teléfono para siempre— y un 503 —"ahorita no"—. Si la base
 * no contestó, nadie puede afirmar que esa tarjeta no existe.
 */
export async function paseDeSerial(
  serial: string,
  token: string,
  origin: string,
): Promise<{ pase: Pase | null; hubo: boolean }> {
  const partes = partirSerial(serial);
  if (!partes) return { pase: null, hubo: true };
  const [negocio, cliente] = await Promise.all([
    rpcDetallado<Fila>("pagina_publica", { p_slug: partes.slug }),
    rpcDetallado<Fila>("apple_tarjeta", { p_token: token, p_serial: serial }),
  ]);
  const hubo = negocio.hubo && cliente.hubo;
  const fila = negocio.datos;
  const c = cliente.datos;
  if (!fila || !c || c.negocio_id !== fila.id) return { pase: null, hubo };
  return { pase: await armar(fila, c, token, origin, (c.actualizado_en as string | undefined) ?? null), hubo };
}
