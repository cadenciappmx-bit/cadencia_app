// Cómo se pinta un sello. Una sola fuente para los tres lugares donde aparece:
// la tarjeta de la página, la vista previa de Ajustes y el pase de la cartera.
//
// La regla que importa: el fondo del sello depende de la tinta del logo. El de
// un negocio puede ser blanco (hecho para fondos oscuros) y entonces una
// moneda blanca lo borra; y al revés.

import { claridadColor, conAlfa, mezclaColor } from "./color";

/** Sobre este color, ¿qué tinta se lee? La misma regla de `onColor`, aquí para
 *  no arrastrar `giros` (que trae las plantillas enteras) a la cartera. */
const tintaSobre = (hex: string) => (claridadColor(hex) > 0.4 ? "#16233A" : "#FFFFFF");

export interface Pinta {
  /** Relleno del sello ya puesto y del que falta. */
  fondoPuesto: string;
  fondoPendiente: string;
  /** Aro de cada uno ("none" cuando no lleva). */
  aroPuesto: string;
  aroPendiente: string;
  /** Color del dibujo cuando el sello es un dibujo nuestro, no una imagen. */
  dibujoPuesto: string;
  dibujoPendiente: string;
  /** La palomita que marca lo ya conseguido. */
  insignia: string;
  insigniaTinta: string;
  opacidadPendiente: number;
}

export function pintaSello(opciones: {
  marca: string;
  tinta: string;
  acento: string;
  /** El negocio subió su propia imagen (logo o sello). */
  conImagen: boolean;
  /** Qué tan clara es la tinta de esa imagen (0 a 1); null si no se sabe. */
  claridad: number | null;
  /** El color que el negocio eligió para el sello puesto. Manda sobre todo
   *  lo demás: lo eligió mirando su propio logo, que es más de lo que puede
   *  hacer una cuenta de luminancia. */
  fondoElegido?: string;
}): Pinta {
  const { marca, tinta, acento, conImagen, fondoElegido } = opciones;
  const claridad = opciones.claridad ?? 0.3;
  const imagenClara = conImagen && claridad > 0.6;

  if (fondoElegido) {
    const sobre = tintaSobre(fondoElegido);
    // Un sello casi del color del fondo del pase se perdería sin aro.
    const seConfunde = Math.abs(claridadColor(fondoElegido) - claridadColor(marca)) < 0.12;
    // Y la palomita, si el elegido es justo el color de acento, se perdería
    // encima del sello: entonces se viste al revés.
    const insignia = Math.abs(claridadColor(fondoElegido) - claridadColor(acento)) < 0.12 ? sobre : acento;
    return {
      fondoPuesto: fondoElegido,
      aroPuesto: seConfunde ? acento : "none",
      fondoPendiente: conAlfa(fondoElegido, 0.18),
      aroPendiente: conAlfa(tinta, 0.34),
      dibujoPuesto: sobre,
      dibujoPendiente: conAlfa(tinta, 0.55),
      insignia,
      insigniaTinta: tintaSobre(insignia),
      opacidadPendiente: 0.5,
    };
  }

  return {
    // Con imagen clara, moneda oscura con aro de acento; si no, moneda clara.
    fondoPuesto: imagenClara ? mezclaColor(marca, "#000000", 0.22) : tinta,
    aroPuesto: imagenClara ? acento : "none",
    fondoPendiente: imagenClara ? "transparent" : conAlfa(tinta, 0.2),
    aroPendiente: conAlfa(tinta, 0.34),
    dibujoPuesto: marca,
    dibujoPendiente: conAlfa(tinta, 0.55),
    insignia: acento,
    insigniaTinta: claridadColor(acento) > 0.55 ? marca : "#FFFFFF",
    opacidadPendiente: 0.5,
  };
}

/** Cuántas columnas se ven mejor para una meta dada.
 *  `banda` es la franja ancha y baja del pase: ahí caben todos de un renglón. */
export function columnasSello(meta: number, banda = false): number {
  if (meta <= 5) return meta;
  if (banda) return meta <= 8 ? meta : Math.ceil(meta / 2);
  return Math.ceil(meta / 2);
}
