// Tarjeta de lealtad en Google Wallet.
//
// Cómo funciona: se firma un JWT con la llave de la cuenta de servicio que
// lleva dentro la clase (el diseño del programa) y el objeto (la tarjeta de
// ese cliente). Al abrir el enlace, Google crea ambos y guarda la tarjeta.
// Después, cada vez que cambia el saldo, se actualiza el objeto por la API.
//
// Todo esto queda apagado hasta que existan las tres variables de entorno;
// sin ellas la app funciona igual que antes.

import crypto from "node:crypto";
import type { Business, Customer } from "@/lib/types";

// De la tarjeta solo hace falta esto.
export type Tarjeta = Pick<Customer, "code" | "name" | "stamps" | "saldoCentavos" | "premiosUsados" | "aviso">;
import { programPromise } from "@/lib/loyalty";
import { recadoFijo } from "@/lib/aviso";
import { huellaTarjeta } from "@/lib/huella-tarjeta";
import { puntosDelNegocio } from "@/lib/ubicacion";
import { progreso, VERSION_TIRA } from "./tira";
import { nombreCorto } from "./apple";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const OAUTH = "https://oauth2.googleapis.com/token";
const GUARDAR = "https://pay.google.com/gp/v/save/";

function config() {
  const emisor = process.env.GOOGLE_WALLET_ISSUER_ID?.trim();
  const correo = process.env.GOOGLE_WALLET_SA_EMAIL?.trim();
  // La llave se pega en una sola línea, con los saltos escritos como \n.
  const llave = process.env.GOOGLE_WALLET_SA_KEY?.replace(/\\n/g, "\n").trim();
  if (!emisor || !correo || !llave) return null;
  return { emisor, correo, llave };
}

export const walletListo = () => config() !== null;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

function firmar(claims: Record<string, unknown>, llave: string): string {
  const cabeza = b64({ alg: "RS256", typ: "JWT" });
  const cuerpo = b64(claims);
  const firma = crypto.createSign("RSA-SHA256").update(`${cabeza}.${cuerpo}`).end()
    .sign(llave)
    .toString("base64url");
  return `${cabeza}.${cuerpo}.${firma}`;
}

// --- Identificadores (solo letras, números, punto, guion y guion bajo) ---
const limpio = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, "-");
export const idClase = (emisor: string, b: Business) => `${emisor}.${limpio(b.slug)}`;
export const idObjeto = (emisor: string, b: Business, c: Tarjeta) => `${emisor}.${limpio(b.slug)}-${limpio(c.code)}`;

// --- Qué ve el cliente en la tarjeta ---
const color = (c: string) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : "#16233A");
const recorta = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** Lo que cambia con cada visita: el contador, la recompensa y la tira. */
function estado(b: Business, c: Tarjeta, origin: string) {
  const p = progreso(b, c);
  const saldo = b.loyalty.mecanica === "cashback" ? c.saldoCentavos ?? 0 : 0;
  return {
    loyaltyPoints: { label: recorta(p.etiqueta, 15), balance: { string: p.contador } },
    secondaryLoyaltyPoints: { label: "Recompensa", balance: { string: recorta(b.loyalty.reward || "Tu premio", 30) } },
    heroImage: {
      // El saldo va en la dirección: si cambia, Google trae la imagen nueva.
      sourceUri: { uri: `${origin}/api/tira/${b.slug}?n=${c.stamps}&c=${saldo}&v=${VERSION_TIRA}&h=${look(b)}` },
      contentDescription: { defaultValue: { language: "es-MX", value: p.pie } },
    },
    // Vacío a propósito: el texto del programa ahora vive en la clase, que es
    // "todos los clientes de este negocio". Lo que quedó escrito en tarjetas
    // viejas solo se va si se manda la lista vacía.
    textModulesData: [],
  };
}

/**
 * El programa del negocio tal como lo ve Google.
 *
 * `reviewStatus` va SIEMPRE en `UNDER_REVIEW`, también al actualizar, y no es
 * un descuido: al modificar, Google mezcla lo que mandamos con lo que ya tiene
 * y, si ahí queda `approved`, rechaza la llamada con un 400 diciendo que ese
 * estado no se pone a mano. Con la cuenta ya aprobada, Google lo vuelve a
 * aprobar solo. Esto se rompió el día que nos dieron la publicación.
 */
/** Un pedacito de huella de cómo se ve hoy la tarjeta. Va en la dirección de
 *  cada imagen porque Google las guarda por dirección: si el dueño cambia el
 *  logo, los colores o la mecánica y la dirección no cambia, Google se queda
 *  con la imagen vieja para siempre. */
function look(b: Business): string {
  return crypto.createHash("sha1").update(huellaTarjeta(b)).digest("hex").slice(0, 10);
}

export function clase(b: Business, origin: string) {
  const cfg = config()!;
  return {
    id: idClase(cfg.emisor, b),
    issuerName: recorta(b.name, 60),
    programName: nombreCorto(b),
    programLogo: {
      // La versión va en la dirección: si cambia el logo o cómo se arma,
      // Google trae la imagen nueva en vez de quedarse con la de antes.
      sourceUri: { uri: `${origin}/api/logo/${b.slug}?v=${VERSION_TIRA}&h=${look(b)}` },
      contentDescription: { defaultValue: { language: "es-MX", value: `Logo de ${b.name}` } },
    },
    hexBackgroundColor: color(b.brand.primary),
    countryCode: "MX",
    // Google avisa cuando el cliente se queda un rato dentro de un radio que
    // fija Google. El campo viejo (`locations`) quedó deprecado y ya no
    // dispara nada; este es el que sirve.
    ...(puntosDelNegocio(b).length
      ? { merchantLocations: puntosDelNegocio(b).map((p) => ({ latitude: p.lat, longitude: p.lng })) }
      : {}),
    reviewStatus: "UNDER_REVIEW",
    // El recado de siempre va aquí, en el programa, y no en cada tarjeta: así
    // un solo cambio lo cambia para todos los clientes a la vez.
    textModulesData: [
      ...(recadoFijo(b) ? [{ id: "recado", header: "Del negocio", body: recadoFijo(b) }] : []),
      { id: "programa", header: "Cómo funciona", body: programPromise(b.loyalty) },
      { id: "como", header: "Para usarla", body: "Muestra este código al pagar y te suman tu visita." },
    ],
    linksModuleData: {
      uris: [{ uri: `${origin}/l/${b.slug}`, description: "Ver el local", id: "local" }],
    },
  };
}

export function objeto(b: Business, c: Tarjeta, origin: string, token?: string) {
  const cfg = config()!;
  return {
    id: idObjeto(cfg.emisor, b, c),
    classId: idClase(cfg.emisor, b),
    state: "ACTIVE",
    accountId: c.code,
    accountName: recorta(c.name.split(" ")[0], 20),
    ...estado(b, c, origin),
    barcode: { type: "QR_CODE", value: `cadencia:${b.slug}:${c.code}`, alternateText: c.code },
    linksModuleData: {
      uris: [
        {
          // Con su sesión adentro: abre su tarjeta sin pedirle nada.
          uri: token ? `${origin}/l/${b.slug}/tarjeta?t=${token}` : `${origin}/l/${b.slug}/tarjeta`,
          description: "Ver mi tarjeta",
          id: "tarjeta",
        },
      ],
    },
  };
}

/** Enlace "Agregar a Google Wallet" para este cliente.
 *
 *  La clase y el objeto se crean por la API y el enlace solo lleva firmado el
 *  identificador: meter todo el pase dentro del enlace lo deja en más de 2 000
 *  caracteres y los navegadores lo cortan (Google pide menos de 1 800). */
export async function enlaceGuardar(b: Business, c: Tarjeta, origin: string, sesion?: string): Promise<ResultadoEnlace> {
  const cfg = config();
  if (!cfg) return { ok: false, paso: "apagado", estado: null };
  const clasePaso = await asegurarClase(b, origin);
  if (!clasePaso.ok) return { ok: false, paso: "programa", estado: clasePaso.estado };
  const objetoPaso = await asegurarObjeto(b, c, origin, sesion);
  if (!objetoPaso.ok) return { ok: false, paso: "tarjeta", estado: objetoPaso.estado };
  const token = firmar(
    {
      iss: cfg.correo,
      aud: "google",
      typ: "savetowallet",
      iat: Math.floor(Date.now() / 1000),
      origins: [origin],
      payload: { loyaltyObjects: [{ id: idObjeto(cfg.emisor, b, c) }] },
    },
    cfg.llave,
  );
  return { ok: true, url: GUARDAR + token };
}

// --- Llamadas a la API de Google ---

let cache: { token: string; vence: number } | null = null;

async function accessToken(): Promise<string | null> {
  const cfg = config();
  if (!cfg) return null;
  if (cache && cache.vence > Date.now() + 60_000) return cache.token;
  const ahora = Math.floor(Date.now() / 1000);
  const assertion = firmar(
    {
      iss: cfg.correo,
      scope: "https://www.googleapis.com/auth/wallet_object.issuer",
      aud: OAUTH,
      iat: ahora,
      exp: ahora + 3600,
    },
    cfg.llave,
  );
  const r = await fetch(OAUTH, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!r.ok) return null;
  const d = (await r.json()) as { access_token?: string; expires_in?: number };
  if (!d.access_token) return null;
  cache = { token: d.access_token, vence: Date.now() + (d.expires_in ?? 3600) * 1000 };
  return d.access_token;
}

async function llamar(metodo: string, ruta: string, cuerpo?: unknown): Promise<Response | null> {
  const token = await accessToken();
  if (!token) return null;
  return fetch(`${API}/${ruta}`, {
    method: metodo,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
}

/** Crea el programa del negocio en Google si no existe; si ya existe, lo deja
 *  al día (nombre, color y logo pueden haber cambiado en Ajustes). */
export async function asegurarClase(b: Business, origin: string): Promise<Paso> {
  const cfg = config();
  if (!cfg) return { ok: false, estado: null };
  const id = idClase(cfg.emisor, b);
  const existe = await llamar("GET", `loyaltyClass/${encodeURIComponent(id)}`);
  if (!existe) return { ok: false, estado: null };
  if (existe.status === 404) {
    const r = await llamar("POST", "loyaltyClass", clase(b, origin));
    return { ok: !!r?.ok, estado: r?.status ?? null, error: r && !r.ok ? (await r.text()).slice(0, 500) : undefined };
  }
  if (!existe.ok) return { ok: false, estado: existe.status };
  const r = await llamar("PATCH", `loyaltyClass/${encodeURIComponent(id)}`, clase(b, origin));
  // Cuando Google dice que no, lo dice con razones: hay que poder leerlas.
  return { ok: !!r?.ok, estado: r?.status ?? null, error: r && !r.ok ? (await r.text()).slice(0, 500) : undefined };
}

/** Crea la tarjeta de este cliente si no existe; si ya existe, actualiza su saldo. */
export async function asegurarObjeto(b: Business, c: Tarjeta, origin: string, token?: string): Promise<Paso> {
  const cfg = config();
  if (!cfg) return { ok: false, estado: null };
  const id = idObjeto(cfg.emisor, b, c);
  const existe = await llamar("GET", `loyaltyObject/${encodeURIComponent(id)}`);
  if (!existe) return { ok: false, estado: null };
  if (existe.status === 404) {
    const r = await llamar("POST", "loyaltyObject", objeto(b, c, origin, token));
    return { ok: !!r?.ok, estado: r?.status ?? null };
  }
  if (!existe.ok) return { ok: false, estado: existe.status };
  const r = await llamar("PATCH", `loyaltyObject/${encodeURIComponent(id)}`, estado(b, c, origin));
  return { ok: !!r?.ok, estado: r?.status ?? null };
}

// --- Actualizar el saldo de una tarjeta ya guardada ---

/** Qué tiene Google guardado del programa de un negocio y de sus tarjetas.
 *  Sirve para ver por qué falla un pase sin tener que adivinar. */
export async function revisarPrograma(b: Business): Promise<Record<string, unknown>> {
  const cfg = config();
  if (!cfg) return { configurado: false };
  const id = idClase(cfg.emisor, b);
  const r = await llamar("GET", `loyaltyClass/${encodeURIComponent(id)}`);
  if (!r) return { clase: "sin conexión" };
  const texto = await r.text();
  let cuerpo: Record<string, unknown> = {};
  try {
    cuerpo = JSON.parse(texto);
  } catch {}
  const salida: Record<string, unknown> = {
    clase_id: id,
    clase_estado: r.status,
    clase_revision: cuerpo.reviewStatus ?? null,
    clase_logo: ((cuerpo.programLogo as Record<string, Record<string, string>>)?.sourceUri?.uri) ?? null,
    clase_nombre: cuerpo.programName ?? null,
    clase_mensajes: Array.isArray(cuerpo.messages) ? (cuerpo.messages as unknown[]).length : 0,
    clase_error: r.ok ? null : texto.slice(0, 400),
  };
  const objs = await llamar("GET", `loyaltyObject?classId=${encodeURIComponent(id)}`);
  if (objs) {
    const t = await objs.text();
    let d: Record<string, unknown> = {};
    try {
      d = JSON.parse(t);
    } catch {}
    const lista = (d.resources as Record<string, unknown>[]) ?? [];
    salida.tarjetas_estado = objs.status;
    salida.tarjetas = lista.length;
    salida.tarjetas_ids = lista.slice(0, 5).map((o) => o.id);
    // Para ver desde afuera si el diseño nuevo ya llegó a cada tarjeta.
    salida.tarjetas_detalle = lista.slice(0, 5).map((o) => {
      const x = o as Record<string, Record<string, Record<string, string>>> & { id?: string };
      return {
        id: String(x.id ?? "").split(".").pop(),
        contador: x.loyaltyPoints?.balance?.string ?? null,
        tira: Boolean(x.heroImage?.sourceUri?.uri),
      };
    });
    if (!objs.ok) salida.tarjetas_error = t.slice(0, 300);
  }
  return salida;
}

/** Revisión rápida: ¿Google nos reconoce y nos deja trabajar con este emisor?
 *  Sirve para saber si faltó invitar a la cuenta de servicio en la consola.
 *  No devuelve nada secreto, solo si cada paso pasó. */
export async function revisarCuenta(): Promise<{ configurado: boolean; entra: boolean; permiso: boolean; estado: number | null }> {
  const cfg = config();
  if (!cfg) return { configurado: false, entra: false, permiso: false, estado: null };
  const token = await accessToken();
  if (!token) return { configurado: true, entra: false, permiso: false, estado: null };
  const r = await llamar("GET", `loyaltyClass?issuerId=${encodeURIComponent(cfg.emisor)}`);
  return { configurado: true, entra: true, permiso: !!r?.ok, estado: r?.status ?? null };
}

type Paso = { ok: boolean; estado: number | null; error?: string };
export type ResultadoEnlace = { ok: true; url: string } | { ok: false; paso: "apagado" | "programa" | "tarjeta"; estado: number | null };

export type ResultadoWallet = "actualizada" | "sin-tarjeta" | "apagado" | "error";

/** Pone al día el saldo de la tarjeta guardada. Si el cliente no la ha
 *  guardado, Google responde 404 y no hay nada que hacer. */
export async function actualizarSaldo(b: Business, c: Tarjeta, origin: string): Promise<ResultadoWallet> {
  const cfg = config();
  if (!cfg) return "apagado";
  // Va también la tira: si solo se mandara el contador, la imagen se quedaría
  // con los sellos de antes.
  const r = await llamar("PATCH", `loyaltyObject/${encodeURIComponent(idObjeto(cfg.emisor, b, c))}`, estado(b, c, origin));
  if (!r) return "error";
  if (r.status === 404) return "sin-tarjeta";
  return r.ok ? "actualizada" : "error";
}


// --- Avisos (promos) --------------------------------------------------------

/** Quita los mensajes que el programa tenga puestos. La notificación que ya
 *  salió no se puede desenviar; esto limpia lo que se sigue viendo. */
export async function limpiarAvisos(b: Business, origin: string): Promise<{ ok: boolean; estado: number | null }> {
  const cfg = config();
  if (!cfg) return { ok: false, estado: null };
  // Va el programa completo con la lista de mensajes vacía: al modificar,
  // Google reemplaza la lista por la que reciba.
  const r = await llamar("PATCH", `loyaltyClass/${encodeURIComponent(idClase(cfg.emisor, b))}`, {
    ...clase(b, origin),
    messages: [],
  });
  return { ok: !!r?.ok, estado: r?.status ?? null };
}

/**
 * Manda un mensaje a todos los que guardaron la tarjeta de este negocio.
 *
 * `TEXT_AND_NOTIFY` es lo que lo convierte en notificación del teléfono además
 * de dejarlo escrito en la tarjeta. Va a nivel de programa (la clase), que es
 * justo "todos los clientes de este negocio".
 */
export async function mandarAvisoPersonal(
  b: Business,
  c: Tarjeta,
  texto: string,
  hasta: Date,
): Promise<{ ok: boolean; estado: number | null }> {
  const cfg = config();
  if (!cfg) return { ok: false, estado: null };
  // El mismo mecanismo que el aviso del programa, pero en la tarjeta de esa
  // persona: Google tiene un endpoint aparte para eso. Guarda hasta 10
  // mensajes por tarjeta; con uno a la semana como tope, no se llena.
  const id = idObjeto(cfg.emisor, b, c);
  const r = await llamar("POST", `loyaltyObject/${encodeURIComponent(id)}/addMessage`, {
    message: {
      header: recorta(b.name, 50),
      body: recorta(texto, 180),
      id: `personal-${Date.now()}`,
      messageType: "TEXT_AND_NOTIFY",
      displayInterval: { start: { date: new Date().toISOString() }, end: { date: hasta.toISOString() } },
    },
  });
  return { ok: !!r?.ok, estado: r?.status ?? null };
}

/** Quitar de esa tarjeta los mensajes que ya se vencieron. */
export async function limpiarAvisoPersonal(
  b: Business,
  c: Tarjeta,
  origin: string,
): Promise<{ ok: boolean; estado: number | null }> {
  const cfg = config();
  if (!cfg) return { ok: false, estado: null };
  const id = idObjeto(cfg.emisor, b, c);
  const r = await llamar("PATCH", `loyaltyObject/${encodeURIComponent(id)}`, {
    ...estado(b, c, origin),
    messages: [],
  });
  return { ok: !!r?.ok, estado: r?.status ?? null };
}

export async function mandarAviso(b: Business, texto: string, hasta: Date): Promise<{ ok: boolean; estado: number | null }> {
  const cfg = config();
  if (!cfg) return { ok: false, estado: null };
  const id = idClase(cfg.emisor, b);
  const r = await llamar("POST", `loyaltyClass/${encodeURIComponent(id)}/addMessage`, {
    message: {
      header: recorta(b.name, 50),
      body: recorta(texto, 180),
      id: `aviso-${Date.now()}`,
      messageType: "TEXT_AND_NOTIFY",
      displayInterval: { start: { date: new Date().toISOString() }, end: { date: hasta.toISOString() } },
    },
  });
  return { ok: !!r?.ok, estado: r?.status ?? null };
}
