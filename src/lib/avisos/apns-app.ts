// Mandarle un aviso a la app del dueño.
//
// Esto NO es lo mismo que avisarle a un pase del wallet, aunque los dos
// terminen en los servidores de Apple. El pase se identifica con el
// certificado que lo firma; la app se identifica con una llave de APNs (un
// archivo .p8 que Apple da una sola vez) y un tema que es el identificador de
// la app, no el del pase. Por eso este archivo existe aparte y no reusa
// `wallet/apple-push.ts`: comparten servidor y nada más.
//
// Mientras no haya llave, `avisarApp` contesta "cero enviados" sin ruido. La
// cola se llena, no se pierde nada, y el día que la llave esté en Vercel
// empieza a salir sola.

import crypto from "node:crypto";
import http2 from "node:http2";

const SERVIDOR = "https://api.push.apple.com";
const ESPERA = 8000;
// Un aviso que lleva un día esperando ya no es noticia, pero tampoco hay que
// tirarlo al primer intento: el teléfono puede estar sin señal diez minutos.
const GUARDA_HORAS = 12;

const env = (n: string) => process.env[n]?.trim() || "";

export interface AvisoApp {
  id: string;
  token: string;
  titulo: string;
  cuerpo: string;
  ruta: string;
}

export interface Resultado {
  enviados: string[];
  /** Teléfonos que Apple ya no conoce: su registro se borra. */
  olvidar: string[];
  errores: string[];
}

function credenciales() {
  // La llave llega como el contenido del .p8, con sus saltos de línea. Algunos
  // paneles los guardan como "\n" literales, así que se aceptan los dos.
  const llave = env("APPLE_APNS_KEY").replace(/\\n/g, "\n");
  const kid = env("APPLE_APNS_KEY_ID");
  const iss = env("APPLE_TEAM_ID");
  const topic = env("APPLE_APP_BUNDLE_ID") || "com.appcadencia.panel";
  if (!llave || !kid || !iss) return null;
  return { llave, kid, iss, topic };
}

/** Si el sitio tiene con qué mandarle avisos a la app. */
export const avisosAppListos = () => credenciales() !== null;

// Apple rechaza un token con más de una hora y regaña si se piden muchos, así
// que se guarda el mismo mientras sirva.
let guardado: { jwt: string; hasta: number } | null = null;

function token(): string | null {
  const c = credenciales();
  if (!c) return null;
  if (guardado && guardado.hasta > Date.now()) return guardado.jwt;

  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const cabeza = b64({ alg: "ES256", kid: c.kid });
  const cuerpo = b64({ iss: c.iss, iat: Math.floor(Date.now() / 1000) });
  // ES256 pide la firma en formato crudo (r‖s). Sin `ieee-p1363` Node la
  // entrega en DER y Apple contesta InvalidProviderToken, que es de esos
  // errores que no dicen lo que pasa.
  const firma = crypto
    .sign("sha256", Buffer.from(`${cabeza}.${cuerpo}`), {
      key: c.llave,
      dsaEncoding: "ieee-p1363",
    })
    .toString("base64url");

  const jwt = `${cabeza}.${cuerpo}.${firma}`;
  guardado = { jwt, hasta: Date.now() + 50 * 60_000 };
  return jwt;
}

/** Manda cada aviso y dice qué pasó con cada uno. */
export async function avisarApp(avisos: AvisoApp[]): Promise<Resultado> {
  const r: Resultado = { enviados: [], olvidar: [], errores: [] };
  const c = credenciales();
  const jwt = token();
  if (!c || !jwt || avisos.length === 0) return r;

  const vence = String(Math.floor(Date.now() / 1000) + GUARDA_HORAS * 3600);
  const sesion = http2.connect(SERVIDOR);
  try {
    await new Promise<void>((listo, falla) => {
      sesion.once("connect", () => listo());
      sesion.once("error", falla);
      setTimeout(() => falla(new Error("tardó en conectar")), ESPERA);
    });

    await Promise.all(
      avisos.map(
        (a) =>
          new Promise<void>((listo) => {
            const req = sesion.request({
              ":method": "POST",
              ":path": `/3/device/${encodeURIComponent(a.token)}`,
              authorization: `bearer ${jwt}`,
              "apns-topic": c.topic,
              "apns-push-type": "alert",
              // 10 = entrégalo ya. Son avisos que pierden valor con el rato.
              "apns-priority": "10",
              "apns-expiration": vence,
              "content-type": "application/json",
            });
            let estado = 0;
            let cuerpo = "";
            req.on("response", (h) => {
              estado = Number(h[":status"] ?? 0);
            });
            req.on("data", (d: Buffer) => {
              cuerpo += d.toString();
            });
            req.on("end", () => {
              if (estado === 200) r.enviados.push(a.id);
              else if (estado === 410 || /BadDeviceToken|Unregistered/.test(cuerpo)) r.olvidar.push(a.token);
              else r.errores.push(`${estado} ${cuerpo.slice(0, 120)}`);
              listo();
            });
            req.on("error", (e) => {
              r.errores.push(String(e.message).slice(0, 120));
              listo();
            });
            req.setTimeout(ESPERA, () => {
              r.errores.push("tardó en contestar");
              req.close();
            });
            req.end(
              JSON.stringify({
                aps: { alert: { title: a.titulo, body: a.cuerpo }, sound: "default" },
                // A dónde lleva el toque, para abrir el panel donde toca.
                ruta: a.ruta,
              }),
            );
          }),
      ),
    );
  } catch (e) {
    r.errores.push(e instanceof Error ? e.message : "no pudimos avisar");
  } finally {
    sesion.close();
  }
  return r;
}
