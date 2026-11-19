// La letra de las imágenes del pase.
//
// Las carteras no dibujan: lo que no es texto de sus campos tiene que ir en un
// PNG, y ese PNG lo arma el servidor. Sin una fuente propia, todo sale en una
// sola gruesa y el pase no se parece a la página, que usa Inter.
//
// Se leen del disco como dice la documentación de Next (`process.cwd()` +
// `assets/`), que es lo que el hospedaje sí se lleva a la nube.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

export interface Fuente {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700;
  style: "normal";
}

let cargadas: Fuente[] | null = null;

/** Inter en normal y negrita. Si algo falla, se devuelve vacío y la imagen
 *  sale con la letra de siempre: mejor eso que un pase que no se arma. */
export async function fuentes(): Promise<Fuente[]> {
  if (cargadas) return cargadas;
  try {
    const [normal, negrita] = await Promise.all([
      readFile(join(process.cwd(), "assets/inter-400.ttf")),
      readFile(join(process.cwd(), "assets/inter-700.ttf")),
    ]);
    cargadas = [
      { name: "Inter", data: new Uint8Array(normal).buffer, weight: 400, style: "normal" },
      { name: "Inter", data: new Uint8Array(negrita).buffer, weight: 700, style: "normal" },
    ];
  } catch {
    cargadas = [];
  }
  return cargadas;
}
