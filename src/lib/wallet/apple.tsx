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
import { expiryRuleText, programPromise } from "@/lib/loyalty";
import { telMostrar } from "@/lib/telefono";
import { progreso, tiraNodo } from "./tira";
import { fuentes } from "./fuentes";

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

/** Un nombre corto que quepa sin cortarse arriba del pase. */
export function nombreCorto(b: Business): string {
  const bruto = (b.name ?? "").split(/[·|–—-]|,/)[0].trim() || b.name || "";
  return bruto.length > 18 ? bruto.slice(0, 18).trim() : bruto;
}

/** Lo que dice el pase. Con `token` (la sesión del cliente) el pase se puede
 *  actualizar solo: el iPhone lo usa para identificarse con nosotros. */
export function passJson(b: Business, c: Tarjeta, e: DatosEmisor, origin: string, token?: string) {
  const L = b.loyalty;
  const p = progreso(b, c);

  // El servicio de actualizaciones solo sirve por https; en desarrollo se deja
  // fuera para que el pase siga siendo válido.
  const servicio = token && origin.startsWith("https://")
    ? { webServiceURL: `${origin}/api/wallet/apple`, authenticationToken: token }
    : {};

  // Quien ya trae el pase no tiene por qué volver a escribir su celular ni un
  // código: este enlace abre su tarjeta ya identificada.
  const miPagina = token
    ? `${origin}/l/${b.slug}/tarjeta?t=${token}`
    : `${origin}/l/${b.slug}`;

  const contacto = [b.address, b.phoneWhatsApp ? `WhatsApp ${telMostrar(b.phoneWhatsApp)}` : "", b.hours]
    .filter(Boolean)
    .join("\n");

  return {
    formatVersion: 1,
    ...servicio,
    passTypeIdentifier: e.passTypeId,
    teamIdentifier: e.teamId,
    serialNumber: `${b.slug}-${c.code}`,
    organizationName: nombreCorto(b),
    description: `Tarjeta de lealtad de ${b.name}`,
    // El logo ya dice el nombre; repetirlo aquí lo parte a media palabra.
    ...(b.brand?.logoDataUrl ? { logoText: nombreCorto(b) } : {}),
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
      // Arriba, el contador compacto: "2/6".
      headerFields: [campo("progreso", p.etiqueta, p.contador)],
      // Vacío a propósito: en ese espacio va la tira de sellos (strip.png).
      primaryFields: [],
      secondaryFields: [
        campo("premio", "Recompensa", L.reward || "Tu premio"),
        campo("titular", "Titular", c.name.split(" ")[0]),
      ],
      auxiliaryFields: [],
      backFields: [
        campo("programa", "Cómo funciona", programPromise(L)),
        campo("usar", "Para usarla", "Muestra el código de esta tarjeta al pagar y te suman tu visita."),
        campo("vigencia", "Vigencia", expiryRuleText(L)),
        ...(contacto ? [campo("donde", "Dónde estamos", contacto)] : []),
        campo("local", "Tu tarjeta en línea", miPagina),
      ],
    },
  };
}

// --- Imágenes ---------------------------------------------------------------
// Apple las pide en tres tamaños. El icono es la marca en chiquito (avisos y
// listas); el logo va arriba del pase y dice el nombre del negocio; la tira es
// el progreso, lo único que cambia con cada visita.

async function png(nodo: React.ReactElement, width: number, height: number): Promise<Buffer> {
  const r = new ImageResponse(nodo, { width, height, fonts: await fuentes() });
  return Buffer.from(await r.arrayBuffer());
}

const tinta = (b: Business) => (/^#[0-9a-fA-F]{6}$/.test(b.brand?.onPrimary ?? "") ? b.brand.onPrimary : "#FFFFFF");
const fondo = (b: Business) => (/^#[0-9a-fA-F]{6}$/.test(b.brand?.primary ?? "") ? b.brand.primary : "#16233A");
const iniciales = (b: Business) => (b.brand?.logoText || b.name || "?").slice(0, 3).toUpperCase();

function cuadro(b: Business, lado: number) {
  const texto = iniciales(b);
  return (
    <div
      style={{
        width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
        background: fondo(b), color: tinta(b), fontFamily: "Inter",
        fontSize: Math.round(lado * (texto.length > 2 ? 0.34 : 0.44)), fontWeight: 700,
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

/** El logo de arriba del pase: la imagen del negocio o, si no tiene, su nombre.
 *  Nunca las iniciales: eso no dice de quién es la tarjeta. */
function marca(b: Business, ancho: number, alto: number) {
  const nombre = nombreCorto(b);
  // El nombre se achica para caber de una línea; 0.62 del alto es el tope.
  const porLetra = ancho / Math.max(nombre.length, 1);
  const tam = Math.max(Math.round(alto * 0.28), Math.min(Math.round(alto * 0.62), Math.round(porLetra * 1.55)));
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", color: tinta(b), fontFamily: "Inter" }}>
      {b.brand?.logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={b.brand.logoDataUrl} height={alto} style={{ objectFit: "contain" }} alt="" />
      ) : (
        <span style={{ fontSize: tam, fontWeight: 700, letterSpacing: -0.5 }}>{nombre}</span>
      )}
    </div>
  );
}

// La tira de Apple se escala al ancho del pase; se manda un poco más baja de
// lo que cabe para que iOS no le recorte los bordes.
const TIRA = { ancho: 375, alto: 123 };

export async function imagenesPase(b: Business, c: Tarjeta): Promise<Record<string, Buffer>> {
  const [i1, i2, i3, l1, l2, l3, t1, t2, t3] = await Promise.all([
    png(cuadro(b, 29), 29, 29),
    png(cuadro(b, 58), 58, 58),
    png(cuadro(b, 87), 87, 87),
    png(marca(b, 160, 50), 160, 50),
    png(marca(b, 320, 100), 320, 100),
    png(marca(b, 480, 150), 480, 150),
    png(tiraNodo(b, c, TIRA.ancho, TIRA.alto), TIRA.ancho, TIRA.alto),
    png(tiraNodo(b, c, TIRA.ancho * 2, TIRA.alto * 2), TIRA.ancho * 2, TIRA.alto * 2),
    png(tiraNodo(b, c, TIRA.ancho * 3, TIRA.alto * 3), TIRA.ancho * 3, TIRA.alto * 3),
  ]);
  return {
    "icon.png": i1, "icon@2x.png": i2, "icon@3x.png": i3,
    "logo.png": l1, "logo@2x.png": l2, "logo@3x.png": l3,
    "strip.png": t1, "strip@2x.png": t2, "strip@3x.png": t3,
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
    ...(await imagenesPase(b, c)),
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
