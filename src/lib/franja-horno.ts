// Cocer la franja: dejar el encuadre, el zoom y el desenfoque cocidos en los
// pixeles, una sola vez, en el navegador del dueño.
//
// Por qué aquí y no al armar el pase: el pase lo dibuja satori, que no sabe
// desenfocar —ni con `filter` ni con nada—. Si el desenfoque se dejara para
// después, el dueño vería una franja velada al configurarla y su cliente una
// nítida en el celular. Cociéndola aquí, las tres vistas enseñan la misma
// imagen porque es, literalmente, la misma imagen.

import { desenfoqueCocido, encuadre, FRANJA_RENDER } from "./franja";
import type { FranjaFondo } from "./types";

/** Lo que puede pesar cada imagen guardada, ya en base64.
 *
 *  La franja viaja dentro del negocio, y el negocio lo carga cada cliente que
 *  abre su tarjeta: de nada sirve una franja preciosa que tarda en llegar. Las
 *  dos juntas no pasan de unos 220 mil caracteres, parecido a lo que ya ocupa
 *  un logo, y solo en los negocios que suban una. */
const TOPE_FUENTE = 100_000;
const TOPE_RENDER = 120_000;

function leer(f: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error("No se pudo leer el archivo"));
    r.readAsDataURL(f);
  });
}

export function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("No se pudo abrir la imagen"));
    i.src = src;
  });
}

/** Reduce lo que subió el dueño a algo que quepa en el negocio.
 *  Sale JPEG: la franja siempre va encima de un color, nunca necesita
 *  transparencia, y un JPEG de lo mismo pesa la cuarta parte. */
export async function prepararFuente(archivo: File): Promise<string> {
  const img = await cargarImagen(await leer(archivo));
  const dibuja = (ancho: number, calidad: number) => {
    const escala = Math.min(1, ancho / img.width);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * escala));
    c.height = Math.max(1, Math.round(img.height * escala));
    const ctx = c.getContext("2d")!;
    // Fondo blanco: si viene un PNG con transparencia, el JPEG la pondría
    // negra y la franja saldría con manchones.
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", calidad);
  };

  // Se parte del ancho al que se cuece la franja: más resolución que esa no
  // se ve, solo pesa. Con zoom se recorta y la imagen se estira un poco, que
  // detrás de los sellos no se nota.
  let url = dibuja(1000, 0.76);
  for (const [ancho, calidad] of [[900, 0.7], [760, 0.66], [620, 0.6]] as const) {
    if (url.length <= TOPE_FUENTE) break;
    url = dibuja(ancho, calidad);
  }
  return url;
}

/** Qué tan oscura o clara tiene que quedar la franja para que lo de encima se
 *  lea. Con sellos blancos, un fondo claro los borra; con sellos oscuros, al
 *  revés. Son los límites que dejan a un elemento gráfico en 3:1, que es lo
 *  que pide la norma para algo que no es texto. */
const TECHO_CLARA = 0.24; // tinta clara encima: la franja no sube de aquí
const PISO_OSCURA = 0.52; // tinta oscura encima: no baja de aquí

/** El velo que hay que echarle a la imagen para que se quede de ese lado.
 *
 *  Se mide la imagen ya dibujada —no la original: el desenfoque y el encuadre
 *  cambian su claridad— y se busca el velo más flojo que la deja en su sitio.
 *  Negro o blanco, no el color del negocio: así la franja no hay que volver a
 *  cocerla cada vez que el dueño cambia de color. */
function veloNecesario(ctx: CanvasRenderingContext2D, ancho: number, alto: number, tintaClara: boolean): number {
  const d = ctx.getImageData(0, 0, ancho, alto).data;
  const aLineal = (v: number) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  // De a saltos: con una muestra de unos miles de pixeles basta y sobra.
  const salto = 4 * 37;
  const claridad = (velo: number) => {
    let suma = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += salto) {
      // El velo es negro sobre tinta clara y blanco sobre tinta oscura.
      const base = tintaClara ? 0 : 255;
      const r = d[i] * (1 - velo) + base * velo;
      const g = d[i + 1] * (1 - velo) + base * velo;
      const b = d[i + 2] * (1 - velo) + base * velo;
      suma += 0.2126 * aLineal(r) + 0.7152 * aLineal(g) + 0.0722 * aLineal(b);
      n++;
    }
    return n ? suma / n : 0.5;
  };

  const bien = (velo: number) => (tintaClara ? claridad(velo) <= TECHO_CLARA : claridad(velo) >= PISO_OSCURA);
  if (bien(0)) return 0;
  for (let velo = 0.1; velo <= 0.8; velo += 0.05) if (bien(velo)) return Math.round(velo * 100) / 100;
  return 0.8;
}

/** La franja ya resuelta, del tamaño de la tira del pase.
 *
 *  `tintaClara` dice de qué color va lo que se pinta encima (los sellos, el
 *  renglón del premio). Con eso se decide cuánto velo lleva la imagen: una
 *  foto de playa a mediodía detrás de sellos blancos no se lee, por bonita
 *  que sea, y eso no se arregla mirándola, se arregla midiéndola. */
export async function cocerFranja(f: FranjaFondo, tintaClara: boolean): Promise<string> {
  const img = await cargarImagen(f.fuente);
  const { ancho, alto } = FRANJA_RENDER;
  const desenfoque = desenfoqueCocido(f);

  const dibuja = (calidad: number) => {
    const c = document.createElement("canvas");
    c.width = ancho;
    c.height = alto;
    const ctx = c.getContext("2d")!;
    const caja = encuadre(f, FRANJA_RENDER, { ancho: img.width, alto: img.height });

    if (desenfoque > 0) {
      ctx.filter = `blur(${desenfoque}px)`;
      // Desenfocar mete el vacío de fuera del lienzo hacia adentro y deja los
      // cuatro bordes lavados. Se dibuja un poco más grande de lo que se ve, y
      // ese sobrante es el que se lava, fuera de cuadro.
      const sobra = desenfoque * 3;
      const k = 1 + (sobra * 2) / caja.ancho;
      ctx.drawImage(
        img,
        caja.x - sobra,
        caja.y - (caja.alto * k - caja.alto) / 2,
        caja.ancho + sobra * 2,
        caja.alto * k,
      );
      ctx.filter = "none";
    } else {
      ctx.drawImage(img, caja.x, caja.y, caja.ancho, caja.alto);
    }

    const velo = veloNecesario(ctx, ancho, alto, tintaClara);
    if (velo > 0) {
      ctx.globalAlpha = velo;
      ctx.fillStyle = tintaClara ? "#000000" : "#FFFFFF";
      ctx.fillRect(0, 0, ancho, alto);
      ctx.globalAlpha = 1;
    }
    return c.toDataURL("image/jpeg", calidad);
  };

  let url = dibuja(0.78);
  for (const calidad of [0.7, 0.6, 0.5]) {
    if (url.length <= TOPE_RENDER) break;
    url = dibuja(calidad);
  }
  return url;
}
