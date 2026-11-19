// El aviso a Apple de que un pase cambió.
//
// Es un mensaje vacío a los servidores de Apple (APNs): no lleva texto ni
// suena, solo despierta al iPhone para que venga por la versión nueva del pase.
// Nos identificamos con el mismo certificado que firma el pase.

import http2 from "node:http2";
import { certificadoApple } from "./apple-firma";

const SERVIDOR = "https://api.push.apple.com";
const ESPERA = 8000;

export interface Aviso {
  dispositivo: string;
  push: string;
}

export interface ResultadoAviso {
  enviados: number;
  /** Aparatos que Apple ya no conoce: su registro se puede borrar. */
  olvidar: string[];
  errores: string[];
}

/** Avisa a cada iPhone registrado. Devuelve qué pasó con cada uno. */
export async function avisarPases(passTypeId: string, avisos: Aviso[]): Promise<ResultadoAviso> {
  const r: ResultadoAviso = { enviados: 0, olvidar: [], errores: [] };
  const cred = certificadoApple();
  if (!cred || avisos.length === 0) return r;

  const sesion = http2.connect(SERVIDOR, { cert: cred.cert, key: cred.key });
  const cerrar = () => sesion.close();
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
              ":path": `/3/device/${encodeURIComponent(a.push)}`,
              "apns-topic": passTypeId,
              "apns-expiration": "0",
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
              if (estado === 200) r.enviados++;
              // 410: el aparato ya no tiene el pase. 400 con BadDeviceToken: igual.
              else if (estado === 410 || /BadDeviceToken|Unregistered/.test(cuerpo)) r.olvidar.push(a.dispositivo);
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
            req.end("{}");
          }),
      ),
    );
  } catch (e) {
    r.errores.push(e instanceof Error ? e.message : "no pudimos avisar");
  } finally {
    cerrar();
  }
  return r;
}
