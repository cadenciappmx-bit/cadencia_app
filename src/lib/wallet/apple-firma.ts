// La firma del pase de Apple.
//
// Un .pkpass se cierra con una firma PKCS#7 "desprendida" (detached) del
// manifiesto: no lleva el contenido dentro, solo su huella firmada con el
// certificado del Pass Type ID que Apple nos dio. El iPhone revisa esa firma
// contra el certificado intermedio de Apple y su raíz; si no cuadra, rechaza el
// pase sin explicar nada, así que aquí preferimos avisar antes.
//
// El certificado y su llave viven en las variables de entorno del hospedaje
// (APPLE_PASS_CERT y APPLE_PASS_KEY). La llave nunca pasa por el repositorio.

import crypto from "node:crypto";
import forge from "node-forge";
import { WWDR_G4 } from "./apple-wwdr";

/** El texto de un bloque PEM, sin lo que el `.p12` exportado pone alrededor. */
function bloquePem(texto: string, tipo: string): string | null {
  const limpio = texto.includes("\\n") && !texto.includes("\n") ? texto.replace(/\\n/g, "\n") : texto;
  const m = new RegExp(`-----BEGIN ${tipo}-----[\\s\\S]*?-----END ${tipo}-----`).exec(limpio);
  return m ? m[0] : null;
}

const env = (n: string) => process.env[n]?.trim() || "";

/** El certificado tal como lo pegaron, listo para node-forge. */
function certificadoPem(): string | null {
  return bloquePem(env("APPLE_PASS_CERT"), "CERTIFICATE");
}

/**
 * La llave privada en el formato que entiende node-forge. Pasa primero por
 * node, que acepta cualquier variante (PKCS#1, PKCS#8, con contraseña) y nos
 * devuelve siempre la misma.
 */
function llavePem(): string | null {
  const bruto = env("APPLE_PASS_KEY");
  if (!bruto) return null;
  const texto = bruto.includes("\\n") && !bruto.includes("\n") ? bruto.replace(/\\n/g, "\n") : bruto;
  const pem =
    bloquePem(texto, "PRIVATE KEY") ??
    bloquePem(texto, "RSA PRIVATE KEY") ??
    bloquePem(texto, "ENCRYPTED PRIVATE KEY");
  if (!pem) return null;
  const clave = env("APPLE_PASS_KEY_PASS");
  try {
    const k = crypto.createPrivateKey(clave ? { key: pem, passphrase: clave } : { key: pem });
    return k.export({ type: "pkcs1", format: "pem" }).toString();
  } catch {
    return null;
  }
}

export function firmaLista(): boolean {
  return Boolean(certificadoPem() && llavePem());
}

/** El certificado y su llave, para quien también los necesita por fuera de la
 *  firma: los avisos a Apple se identifican con los mismos. */
export function certificadoApple(): { cert: string; key: string } | null {
  const cert = certificadoPem();
  const key = llavePem();
  return cert && key ? { cert, key } : null;
}

/** Lo que dice el certificado: para avisar si está vencido o no es el del pase. */
export interface RevisionFirma {
  configurado: boolean;
  valida?: boolean;
  motivo?: string;
  passTypeId?: string;
  teamId?: string;
  nombre?: string;
  vence?: string;
  diasParaVencer?: number;
}

export function revisarCertificado(): RevisionFirma {
  const certPem = certificadoPem();
  const keyPem = llavePem();
  if (!certPem || !keyPem) {
    return {
      configurado: false,
      motivo: !certPem && !keyPem ? "faltan el certificado y la llave" : !certPem ? "falta el certificado" : "falta la llave, o no se pudo leer",
    };
  }
  try {
    const cert = forge.pki.certificateFromPem(certPem);
    const campo = (t: string) => cert.subject.getField(t)?.value as string | undefined;
    const uid = (cert.subject.getField({ type: "0.9.2342.19200300.100.1.1" })?.value as string | undefined) ?? undefined;
    const cn = campo("CN");
    const vence = cert.validity.notAfter;
    const dias = Math.floor((vence.getTime() - Date.now()) / 86_400_000);
    const passTypeId = uid ?? cn?.replace(/^Pass Type ID:\s*/i, "");

    // Que la llave sea de este certificado: si no, la firma sale pero iOS la tira.
    const prueba = Buffer.from("cadencia");
    const firma = crypto.sign("sha256", prueba, crypto.createPrivateKey(keyPem));
    const pareja = crypto.verify("sha256", prueba, crypto.createPublicKey(certPem), firma);

    return {
      configurado: true,
      valida: pareja && dias > 0,
      motivo: !pareja ? "la llave no es de este certificado" : dias <= 0 ? "el certificado está vencido" : undefined,
      passTypeId,
      teamId: campo("OU"),
      nombre: campo("O"),
      vence: vence.toISOString().slice(0, 10),
      diasParaVencer: dias,
    };
  } catch {
    return { configurado: true, valida: false, motivo: "no pudimos leer el certificado" };
  }
}

/**
 * Firma el manifiesto. Devuelve el PKCS#7 en DER, que es lo que va en el
 * archivo `signature` del pase.
 */
export async function firmarManifiesto(manifiesto: Buffer): Promise<Buffer> {
  const certPem = certificadoPem();
  const keyPem = llavePem();
  if (!certPem || !keyPem) throw new Error("falta el certificado de Apple");

  const cert = forge.pki.certificateFromPem(certPem);
  const key = forge.pki.privateKeyFromPem(keyPem);
  const wwdr = forge.pki.certificateFromPem(WWDR_G4);

  // SHA-256 es lo normal hoy; si alguna vez un iPhone viejo se queja, se puede
  // volver a SHA-1 con APPLE_PASS_DIGEST=sha1 sin tocar el código.
  const digest = env("APPLE_PASS_DIGEST") === "sha1" ? forge.pki.oids.sha1 : forge.pki.oids.sha256;

  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(manifiesto.toString("binary"));
  p7.addCertificate(cert);
  p7.addCertificate(wwdr);
  p7.addSigner({
    key,
    certificate: cert,
    digestAlgorithm: digest,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date().toISOString() },
    ],
  });
  p7.sign({ detached: true });

  return Buffer.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), "binary");
}
