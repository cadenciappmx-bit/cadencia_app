// Lo poquito que hay que saber de la imagen que subió el negocio para
// acomodarla bien en el pase: cuánto mide y si tiene transparencia.
//
// Se lee del propio archivo, sin pintarlo: en el servidor no hay navegador, y
// el pase necesita decidir si el logo va suelto sobre el color de la marca
// (PNG con transparencia) o dentro de una moneda clara (un JPEG, que siempre
// trae fondo).

export interface Medida {
  ancho: number;
  alto: number;
}

function bytes(dataUrl: string): Buffer | null {
  const i = dataUrl.indexOf(";base64,");
  if (i < 0) return null;
  try {
    return Buffer.from(dataUrl.slice(i + 8), "base64");
  } catch {
    return null;
  }
}

const tipo = (dataUrl: string) => /^data:image\/([a-z+]+)/i.exec(dataUrl ?? "")?.[1]?.toLowerCase() ?? "";

/** Cuánto mide la imagen. null si no se pudo leer. */
export function medidaImagen(dataUrl: string): Medida | null {
  const b = bytes(dataUrl);
  if (!b || b.length < 24) return null;
  const t = tipo(dataUrl);

  if (t === "png" && b.readUInt32BE(0) === 0x89504e47) {
    return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
  }

  if (t === "jpeg" || t === "jpg") {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const marca = b[i + 1];
      // Los marcos de inicio (SOF) traen el tamaño; los demás se saltan.
      const esSOF = marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc;
      const largo = b.readUInt16BE(i + 2);
      if (esSOF) return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
      i += 2 + largo;
    }
  }

  return null;
}

/** ¿La imagen puede tener fondo transparente? Un JPEG nunca lo tiene. */
export function tieneAlfa(dataUrl: string): boolean {
  const t = tipo(dataUrl);
  if (t === "jpeg" || t === "jpg") return false;
  if (t !== "png") return true; // webp, svg y demás: se asume que sí

  const b = bytes(dataUrl);
  if (!b || b.length < 26) return true;
  const color = b[25]; // 4 y 6 traen canal alfa; 3 (paleta) puede traer tRNS
  if (color === 4 || color === 6) return true;
  return b.includes(Buffer.from("tRNS"));
}

/** La proporción ancho/alto, o 1 si no se pudo averiguar. */
export function proporcion(dataUrl: string): number {
  const m = medidaImagen(dataUrl);
  return m && m.alto > 0 ? m.ancho / m.alto : 1;
}

// --- Qué tan clara es la tinta de la marca ----------------------------------
// Hace falta para decidir sobre qué fondo ponerla: un logo blanco encima de un
// círculo blanco desaparece, y uno negro sobre fondo negro, igual. Se lee
// descomprimiendo el PNG, que es lo único que tenemos aquí (de un JPEG se
// asume tinta oscura, que es lo normal: vienen con fondo claro).

import { inflateSync } from "node:zlib";

const CANALES: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** Promedio de claridad (0 = negra, 1 = blanca) de lo que se ve de la imagen.
 *  null si no se pudo leer. */
export function claridadMarca(dataUrl: string): number | null {
  const t = tipo(dataUrl);
  if (t === "jpeg" || t === "jpg") return 0.25; // trae fondo claro y tinta oscura
  if (t !== "png") return null;

  const b = bytes(dataUrl);
  if (!b || b.length < 33) return null;
  try {
    const ancho = b.readUInt32BE(16);
    const alto = b.readUInt32BE(20);
    const bits = b[24];
    const color = b[25];
    const entrelazado = b[28];
    const canales = CANALES[color];
    if (bits !== 8 || entrelazado !== 0 || !canales || ancho < 1 || alto < 1) return null;

    // Juntar los trozos de datos y descomprimirlos.
    const trozos: Buffer[] = [];
    let i = 8;
    while (i + 8 <= b.length) {
      const largo = b.readUInt32BE(i);
      const nombre = b.toString("ascii", i + 4, i + 8);
      if (nombre === "IDAT") trozos.push(b.subarray(i + 8, i + 8 + largo));
      if (nombre === "IEND") break;
      i += 12 + largo;
    }
    if (!trozos.length) return null;
    const crudo = inflateSync(Buffer.concat(trozos));

    // Deshacer el filtro de cada renglón (así se guarda un PNG).
    const bpp = canales;
    const paso = ancho * bpp;
    const prev = Buffer.alloc(paso);
    const linea = Buffer.alloc(paso);
    let suma = 0;
    let cuenta = 0;
    for (let y = 0, o = 0; y < alto; y++) {
      const filtro = crudo[o++];
      if (o + paso > crudo.length) break;
      crudo.copy(linea, 0, o, o + paso);
      o += paso;
      for (let x = 0; x < paso; x++) {
        const a = x >= bpp ? linea[x - bpp] : 0;
        const bArr = prev[x];
        const c = x >= bpp ? prev[x - bpp] : 0;
        let v = linea[x];
        if (filtro === 1) v += a;
        else if (filtro === 2) v += bArr;
        else if (filtro === 3) v += (a + bArr) >> 1;
        else if (filtro === 4) {
          const p = a + bArr - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - bArr), pc = Math.abs(p - c);
          v += pa <= pb && pa <= pc ? a : pb <= pc ? bArr : c;
        }
        linea[x] = v & 255;
      }
      linea.copy(prev);

      // Promediar solo lo que de verdad se ve.
      for (let x = 0; x < ancho; x += 2) {
        const p = x * bpp;
        const alfa = canales === 4 ? linea[p + 3] : canales === 2 ? linea[p + 1] : 255;
        if (alfa < 140) continue;
        const [r, g, bl] = canales >= 3 ? [linea[p], linea[p + 1], linea[p + 2]] : [linea[p], linea[p], linea[p]];
        suma += (0.2126 * r + 0.7152 * g + 0.0722 * bl) / 255;
        cuenta++;
      }
    }
    return cuenta > 20 ? suma / cuenta : null;
  } catch {
    return null;
  }
}

/** Claridad de un color de la marca, con la misma vara. */
export function claridadColor(hex: string): number {
  const n = parseInt((hex ?? "#000000").slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

/** Dos colores mezclados: para aclarar u oscurecer el de la marca. */
export function mezclaColor(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const c = (d: number) => {
    const v = Math.round(((x >> d) & 255) * (1 - t) + ((y >> d) & 255) * t);
    return v.toString(16).padStart(2, "0");
  };
  return `#${c(16)}${c(8)}${c(0)}`;
}

/** La marca que mejor se ve suelta: la que tenga transparencia. */
export function marcaDelNegocio(logo?: string, sello?: string): string {
  if (logo && tieneAlfa(logo)) return logo;
  if (sello && tieneAlfa(sello)) return sello;
  return logo || sello || "";
}
