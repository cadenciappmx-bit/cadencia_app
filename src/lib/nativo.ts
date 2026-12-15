// El puente con la app, sin importar nada de la app.
//
// La app de iOS abre el sitio en vivo, así que este archivo corre en los dos
// lados: en el navegador de cualquiera y dentro de la app. Si importara
// `@capacitor/core`, ese paquete viajaría también al navegador de cada dueño
// que entra desde la web, para nada.
//
// En vez de eso se mira el objeto que la app inyecta en la página. Existe
// solo adentro; afuera, todo esto pesa lo que pesa un `if`, y el escáner de
// siempre sigue siendo el que atiende.

type PluginLector = {
  scan?: (o?: unknown) => Promise<{ barcodes?: { rawValue?: string }[] }>;
  requestPermissions?: () => Promise<{ camera?: string }>;
  isSupported?: () => Promise<{ supported?: boolean }>;
};

type Puente = {
  isNativePlatform?: () => boolean;
  Plugins?: Record<string, PluginLector | undefined>;
};

const puente = (): Puente | undefined => (globalThis as { Capacitor?: Puente }).Capacitor;

/** Si esto se está viendo dentro de la app y no en un navegador. */
export const enNativo = (): boolean => Boolean(puente()?.isNativePlatform?.());

/** Lo que contestó el lector del sistema.
 *
 *  `disponible: false` quiere decir "aquí no hay lector nativo", y entonces
 *  quien llama se va por la cámara del navegador, que es la de siempre. No es
 *  lo mismo que el usuario cerrando la cámara sin leer nada: eso es
 *  `disponible: true` con `valor: null`, y ahí no hay que insistir. */
export type Lectura = { disponible: false } | { disponible: true; valor: string | null };

/** Lee un QR con el lector del sistema: el de la cámara de Apple en iPhone y
 *  el de Google en Android. Es el mismo que usa el teléfono para todo, así
 *  que enfoca y lee mucho más rápido que leerlo nosotros por software. */
export async function escanearNativo(): Promise<Lectura> {
  const lector = puente()?.Plugins?.BarcodeScanner;
  if (!enNativo() || !lector?.scan) return { disponible: false };

  try {
    // Hay teléfonos donde el lector no está (o no se pudo instalar su módulo).
    // Preguntarlo antes es más barato que fallar en la cara del empleado.
    if (lector.isSupported) {
      const s = await lector.isSupported();
      if (s?.supported === false) return { disponible: false };
    }
    if (lector.requestPermissions) {
      const p = await lector.requestPermissions();
      // "denied" es una respuesta, no una falla: el dueño dijo que no a la
      // cámara. Se cae al escáner del navegador, que la pedirá a su manera.
      if (p?.camera && p.camera !== "granted" && p.camera !== "limited") return { disponible: false };
    }
    const r = await lector.scan();
    const valor = r?.barcodes?.[0]?.rawValue;
    return { disponible: true, valor: valor ?? null };
  } catch {
    // Cualquier cosa rara del lado nativo no deja al empleado sin sellar:
    // se vuelve al camino de siempre.
    return { disponible: false };
  }
}
