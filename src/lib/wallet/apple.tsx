// Tarjeta de lealtad en Apple Wallet (.pkpass).
//
// Un pase es un zip con: pass.json (el contenido), las imágenes, manifest.json
// (la huella SHA-1 de cada archivo) y signature (la firma de ese manifiesto con
// el certificado del negocio emisor).
//
// Todo lo de aquí arma el pase menos la firma, que necesita el certificado de
// Apple y se inyecta desde fuera. Así esta parte se puede revisar sin tener
// todavía la cuenta de desarrollador.

import crypto from "node:crypto";
import JSZip from "jszip";
import { ImageResponse } from "next/og";
import type { Business, Customer } from "@/lib/types";
import { canRedeem, goalFor, mxnC, programPromise, unidadPlural } from "@/lib/loyalty";

export type Tarjeta = Pick<Customer, "code" | "name" | "stamps" | "saldoCentavos">;

export interface DatosEmisor {
  passTypeId: string; // pass.com.appcadencia.lealtad
  teamId: string; // el identificador del equipo de Apple
}

export function emisorApple(): DatosEmisor | null {
  const passTypeId = process.env.APPLE_PASS_TYPE_ID?.trim();
  const teamId = process.env.APPLE_TEAM_ID?.trim();
  return passTypeId && teamId ? { passTypeId, teamId } : null;
}

const rgb = (hex: string) => {
  const h = /^#([0-9a-f]{6})$/i.exec(hex ?? "")?.[1] ?? "16233A";
  const n = parseInt(h, 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

const campo = (key: string, label: string, value: string) => ({ key, label, value });

/** Lo que dice el pase. Con `token` (la sesión del cliente) el pase se puede
 *  actualizar solo: el iPhone lo usa para identificarse con nosotros. */
export function passJson(b: Business, c: Tarjeta, e: DatosEmisor, origin: string, token?: string) {
  const L = b.loyalty;
  const esCash = L.mecanica === "cashback";
  const esPuntos = L.mecanica === "puntos";
  const meta = goalFor(L);

  const encabezado = esCash
    ? campo("saldo", "Saldo", mxnC(c.saldoCentavos ?? 0))
    : campo("saldo", esPuntos ? "Puntos" : unidadPlural(L.unidad), String(c.stamps));

  const principal = esCash || esPuntos
    ? campo("progreso", "Tu saldo", esCash ? mxnC(c.saldoCentavos ?? 0) : `${c.stamps} puntos`)
    : campo("progreso", "Tu tarjeta", `${Math.min(c.stamps, L.goal)} de ${L.goal}`);

  const listo = canRedeem(b, { stamps: c.stamps, saldoCentavos: c.saldoCentavos });

  // El servicio de actualizaciones solo sirve por https; en desarrollo se deja
  // fuera para que el pase siga siendo válido.
  const servicio = token && origin.startsWith("https://")
    ? { webServiceURL: `${origin}/api/wallet/apple`, authenticationToken: token }
    : {};

  return {
    formatVersion: 1,
    ...servicio,
    passTypeIdentifier: e.passTypeId,
    teamIdentifier: e.teamId,
    serialNumber: `${b.slug}-${c.code}`,
    organizationName: b.name,
    description: `Tarjeta de lealtad de ${b.name}`,
    logoText: b.name,
    backgroundColor: rgb(b.brand?.primary),
    foregroundColor: rgb(b.brand?.onPrimary),
    labelColor: rgb(b.brand?.onPrimary),
    barcodes: [
      {
        format: "PKBarcodeFormatQR",
        message: `cadencia:${b.slug}:${c.code}`,
        messageEncoding: "iso-8859-1",
        altText: c.code,
      },
    ],
    storeCard: {
      headerFields: [encabezado],
      primaryFields: [principal],
      secondaryFields: [
        campo("premio", listo ? "¡Ya te lo ganaste!" : "Tu premio", L.reward || "Premio"),
        campo("titular", "A nombre de", c.name),
      ],
      auxiliaryFields: [campo("codigo", "Tu código", c.code)],
      backFields: [
        campo("programa", "Cómo funciona", programPromise(L)),
        campo("usar", "Para usarla", "Muestra el código al pagar y te suman tu visita."),
        campo("meta", "Meta", esCash ? `Puedes usar tu saldo desde ${mxnC(meta)}` : `${meta} para tu premio`),
        campo("local", "Tu página", `${origin}/l/${b.slug}`),
      ],
    },
  };
}

// --- Imágenes ---------------------------------------------------------------
// Apple las pide en tres tamaños. El icono lleva el color del negocio; el logo
// va sin fondo, porque se pinta encima del color del pase.

async function png(nodo: React.ReactElement, width: number, height: number): Promise<Buffer> {
  const r = new ImageResponse(nodo, { width, height });
  return Buffer.from(await r.arrayBuffer());
}

const iniciales = (b: Business) => (b.brand?.logoText || b.name || "?").slice(0, 3).toUpperCase();

function cuadro(b: Business, lado: number) {
  const fondo = /^#[0-9a-fA-F]{6}$/.test(b.brand?.primary ?? "") ? b.brand.primary : "#16233A";
  const tinta = /^#[0-9a-fA-F]{6}$/.test(b.brand?.onPrimary ?? "") ? b.brand.onPrimary : "#FFFFFF";
  const texto = iniciales(b);
  return (
    <div
      style={{
        width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
        background: fondo, color: tinta, fontSize: Math.round(lado * (texto.length > 2 ? 0.34 : 0.44)), fontWeight: 700,
      }}
    >
      {b.brand?.logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={b.brand.logoDataUrl} width={lado} height={lado} style={{ objectFit: "cover" }} alt="" />
      ) : (
        texto
      )}
    </div>
  );
}

function marca(b: Business, ancho: number, alto: number) {
  const tinta = /^#[0-9a-fA-F]{6}$/.test(b.brand?.onPrimary ?? "") ? b.brand.onPrimary : "#FFFFFF";
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", color: tinta, fontSize: Math.round(alto * 0.62), fontWeight: 700 }}>
      {b.brand?.logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={b.brand.logoDataUrl} height={alto} style={{ objectFit: "contain" }} alt="" />
      ) : (
        <span style={{ paddingLeft: Math.round(ancho * 0.02) }}>{iniciales(b)}</span>
      )}
    </div>
  );
}

export async function imagenesPase(b: Business): Promise<Record<string, Buffer>> {
  const [i1, i2, i3, l1, l2, l3] = await Promise.all([
    png(cuadro(b, 29), 29, 29),
    png(cuadro(b, 58), 58, 58),
    png(cuadro(b, 87), 87, 87),
    png(marca(b, 160, 50), 160, 50),
    png(marca(b, 320, 100), 320, 100),
    png(marca(b, 480, 150), 480, 150),
  ]);
  return {
    "icon.png": i1, "icon@2x.png": i2, "icon@3x.png": i3,
    "logo.png": l1, "logo@2x.png": l2, "logo@3x.png": l3,
  };
}

// --- Empaquetado ------------------------------------------------------------

const sha1 = (b: Buffer) => crypto.createHash("sha1").update(b).digest("hex");

/** Arma el .pkpass. `firmar` recibe el manifiesto y devuelve la firma PKCS#7;
 *  sin ella el pase queda sin firmar y iOS lo rechaza (sirve para revisarlo). */
export async function armarPkpass(
  b: Business,
  c: Tarjeta,
  e: DatosEmisor,
  origin: string,
  firmar?: (manifiesto: Buffer) => Promise<Buffer>,
  token?: string,
): Promise<Buffer> {
  const archivos: Record<string, Buffer> = {
    "pass.json": Buffer.from(JSON.stringify(passJson(b, c, e, origin, token), null, 2)),
    ...(await imagenesPase(b)),
  };
  const manifiesto = Buffer.from(
    JSON.stringify(Object.fromEntries(Object.entries(archivos).map(([n, d]) => [n, sha1(d)])), null, 2),
  );

  const zip = new JSZip();
  for (const [nombre, datos] of Object.entries(archivos)) zip.file(nombre, datos);
  zip.file("manifest.json", manifiesto);
  if (firmar) zip.file("signature", await firmar(manifiesto));

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
