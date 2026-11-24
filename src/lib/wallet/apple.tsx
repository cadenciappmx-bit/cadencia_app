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
import { avisoDeLaTarjeta, recadoFijo, textoAlPasarCerca } from "@/lib/aviso";
import { telMostrar } from "@/lib/telefono";
import { puntosDelNegocio } from "@/lib/ubicacion";
import { progreso, tiraNodo } from "./tira";
import { claridadColor, claridadMarca, marcaDelNegocio, mezclaColor, proporcion, tieneAlfa } from "./imagen";
import { fuentes } from "./fuentes";

export type Tarjeta = Pick<Customer, "code" | "name" | "stamps" | "saldoCentavos" | "premiosUsados" | "aviso">;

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

const recorta = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** Un nombre corto, para donde el sistema solo acepta una línea. */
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

  // El aviso vigente del negocio (una promo). Va en un campo con
  // `changeMessage`: iOS enseña ese texto cuando el pase se actualiza, que es
  // la única forma de avisar sin tener una app.
  const promo = avisoDeLaTarjeta(b, c);
  // El recado de siempre: no suena, solo se queda escrito.
  const recado = recadoFijo(b);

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
    // Sin logoText: el nombre ya va dentro de la imagen del encabezado, donde
    // cabe completo. Repetirlo aquí lo duplicaría y lo cortaría.
    backgroundColor: rgb(b.brand?.primary),
    foregroundColor: rgb(b.brand?.onPrimary),
    labelColor: rgb(b.brand?.onPrimary),
    // Que la tarjeta aparezca en la pantalla de bloqueo al pasar cerca del
    // local. Sin coordenadas, esto no se activa y el pase funciona igual.
    // Que la tarjeta aparezca al pasar cerca de cualquiera de sus locales.
    // Apple acepta hasta diez puntos; con uno solo, un negocio con sucursales
    // dejaba fuera a todas menos una.
    ...(puntosDelNegocio(b).length
      ? {
          locations: puntosDelNegocio(b).map((p) => ({
            latitude: p.lat,
            longitude: p.lng,
            relevantText: textoAlPasarCerca(b, nombreCorto(b)),
          })),
          maxDistance: 150,
        }
      : {}),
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
        campo("premio", "Recompensa", recorta(L.reward || "Tu premio", 30)),
        campo("titular", "Titular", c.name.split(" ")[0]),
      ],
      auxiliaryFields: [
        // La promo lleva `changeMessage`: eso es lo que hace que iOS la enseñe
        // como aviso al actualizarse el pase. El recado fijo no lo lleva, a
        // propósito: no tiene por qué sonarle a nadie.
        ...(promo ? [{ key: "aviso", label: "Promoción", value: promo, changeMessage: "%@" }] : []),
        ...(recado ? [{ key: "recado", label: "Del negocio", value: recado }] : []),
      ],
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

/** El icono chiquito (avisos y listas). El logo entra entero, sin recortar. */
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
        <img
          src={b.brand.logoDataUrl}
          width={Math.round(lado * 0.82)}
          height={Math.round(lado * 0.82)}
          style={{ objectFit: "contain" }}
          alt=""
        />
      ) : (
        texto
      )}
    </div>
  );
}

// --- El nombre, medido a ojo pero bien -------------------------------------
// Satori no deja preguntar cuánto mide un texto, así que se estima por letra.
// Las mayúsculas ocupan bastante más que las minúsculas, y de no contarlo
// salía el nombre partido a media palabra.
function anchoTexto(t: string, tam: number): number {
  let u = 0;
  for (const c of t) {
    if (/\s/.test(c)) u += 0.27;
    else if (/[ilj.,'!|]/.test(c)) u += 0.3;
    else if (/[A-ZÁÉÍÓÚÑÜ0-9]/.test(c)) u += 0.64;
    else if (/[mwMW]/.test(c)) u += 0.85;
    else u += 0.53;
  }
  return u * tam;
}

/** Parte el nombre en dos renglones lo más parejos posible. */
function enDosRenglones(nombre: string): [string, string] {
  const palabras = nombre.split(/\s+/);
  if (palabras.length < 2) return [nombre, ""];
  let mejor = 1;
  let dif = Infinity;
  for (let i = 1; i < palabras.length; i++) {
    const a = palabras.slice(0, i).join(" ");
    const z = palabras.slice(i).join(" ");
    const d = Math.abs(anchoTexto(a, 10) - anchoTexto(z, 10));
    if (d < dif) {
      dif = d;
      mejor = i;
    }
  }
  return [palabras.slice(0, mejor).join(" "), palabras.slice(mejor).join(" ")];
}

/**
 * El encabezado del pase: el logo y el nombre juntos en una sola imagen.
 *
 * Va así porque Apple corta el nombre cuando lo escribe él (`logoText`) y no
 * avisa: lo deja en "CENPOD Q…". Armándolo aquí se controla el tamaño, el
 * acomodo y, si hace falta, el segundo renglón. El nombre completo sigue
 * viajando como texto del pase para los avisos y para quien no ve.
 */
function encabezado(b: Business, ancho: number, alto: number) {
  const esc = alto / 50; // la medida que reserva Apple es 160 × 50
  const nombre = (b.name ?? "").trim();
  // Se prefiere la imagen que tenga transparencia: va suelta sobre el color de
  // la marca y se ve como parte del pase, no como una calcomanía.
  const logo = marcaDelNegocio(b.brand?.logoDataUrl, b.brand?.selloDataUrl);
  const suelto = logo ? tieneAlfa(logo) : true; // un JPEG trae fondo propio

  // Si la tinta del logo y el fondo del pase se parecen demasiado, el logo se
  // pierde: ahí sí se le pone una placa detrás, clara u oscura según convenga.
  const claridadLogo = logo && suelto ? claridadMarca(logo) : null;
  const claridadFondo = claridadColor(fondo(b));
  const placa =
    !logo || !suelto
      ? logo
        ? "#FFFFFF"
        : ""
      : claridadLogo != null && Math.abs(claridadLogo - claridadFondo) < 0.3
        ? claridadLogo > 0.55
          ? mezclaColor(fondo(b), "#000000", 0.55)
          : "#FFFFFF"
        : "";

  const altoLogo = Math.round(alto * (suelto ? 0.92 : 0.84));
  const anchoLogo = logo
    ? Math.max(Math.round(altoLogo * 0.6), Math.min(Math.round(altoLogo * proporcion(logo)), Math.round(ancho * 0.46)))
    : 0;
  const hueco = Math.round(10 * esc);
  const libre = ancho - anchoLogo - (logo ? hueco : 0);

  // El tamaño más grande con el que el nombre cabe; si no cabe de un renglón,
  // se parte en dos.
  const tope = Math.round(17 * esc);
  const piso = Math.round(9 * esc);
  let tam = piso;
  let renglones: string[] = [nombre];
  for (let t = tope; t >= piso; t -= Math.max(1, Math.round(esc))) {
    if (anchoTexto(nombre, t) <= libre) {
      tam = t;
      renglones = [nombre];
      break;
    }
    const [a, z] = enDosRenglones(nombre);
    if (z && anchoTexto(a, t) <= libre && anchoTexto(z, t) <= libre && t * 2.3 <= alto) {
      tam = t;
      renglones = [a, z];
      break;
    }
  }

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: hueco, fontFamily: "Inter" }}>
      {logo && (
        <div
          style={{
            width: anchoLogo, height: altoLogo, display: "flex", alignItems: "center", justifyContent: "center",
            ...(placa
              ? { background: placa, borderRadius: Math.round(10 * esc), padding: Math.round(3 * esc), overflow: "hidden" }
              : {}),
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={anchoLogo} height={altoLogo} style={{ objectFit: "contain" }} alt="" />
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", color: tinta(b) }}>
        {renglones.map((r, i) => (
          <div key={i} style={{ display: "flex", fontSize: tam, fontWeight: 700, lineHeight: 1.12, letterSpacing: -0.3 * esc }}>
            {r}
          </div>
        ))}
      </div>
    </div>
  );
}

// El espacio que Apple reserva para la tira en una tarjeta de lealtad. Si la
// imagen viene con otra proporción, iOS la agranda y le recorta los lados: así
// se perdían el último sello y el borde del panel.
const TIRA = { ancho: 375, alto: 144 };

export const CABEZA = { ancho: 160, alto: 50 };

export async function imagenesPase(b: Business, c: Tarjeta): Promise<Record<string, Buffer>> {
  const [i1, i2, i3, l1, l2, l3, t1, t2, t3] = await Promise.all([
    png(cuadro(b, 29), 29, 29),
    png(cuadro(b, 58), 58, 58),
    png(cuadro(b, 87), 87, 87),
    png(encabezado(b, CABEZA.ancho, CABEZA.alto), CABEZA.ancho, CABEZA.alto),
    png(encabezado(b, CABEZA.ancho * 2, CABEZA.alto * 2), CABEZA.ancho * 2, CABEZA.alto * 2),
    png(encabezado(b, CABEZA.ancho * 3, CABEZA.alto * 3), CABEZA.ancho * 3, CABEZA.alto * 3),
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
