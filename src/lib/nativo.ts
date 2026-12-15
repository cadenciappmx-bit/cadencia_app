"use client";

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

import { useSyncExternalStore } from "react";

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

// --- Avisos al dueño ---------------------------------------------------------

type PluginAvisos = {
  requestPermissions?: () => Promise<{ receive?: string }>;
  register?: () => Promise<void>;
  addListener?: (evento: string, fn: (d: { value?: string }) => void) => Promise<unknown> | unknown;
};

/** Pedirle permiso al dueño y quedarse con el token de su teléfono.
 *
 *  Se llama al entrar al panel dentro de la app. `guardar` recibe el token
 *  cuando Apple lo entrega, que no es en el momento: llega por un evento,
 *  unos instantes después del registro.
 *
 *  Devuelve false cuando aquí no hay avisos que pedir —la web, o un dueño que
 *  dijo que no—, y entonces no se insiste: quien quiera prenderlos lo hará
 *  desde los ajustes del teléfono. */
let yaPedidos = false;

export async function pedirAvisos(
  guardar: (token: string, plataforma: "ios" | "android") => void,
): Promise<boolean> {
  // Una sola vez por carga. Si no, cada vez que el panel se vuelve a montar se
  // apila otro oyente del mismo evento y Apple entrega el token a todos.
  if (yaPedidos) return false;
  const p = puente();
  const avisos = p?.Plugins?.PushNotifications as PluginAvisos | undefined;
  if (!enNativo() || !avisos?.register || !avisos.addListener) return false;
  yaPedidos = true;

  try {
    if (avisos.requestPermissions) {
      const permiso = await avisos.requestPermissions();
      if (permiso?.receive !== "granted") return false;
    }
    // El de iOS es un token de APNs; en Android sería el de Firebase. Se
    // guarda de qué tipo es porque se mandan por caminos distintos.
    const plataforma = (p as { getPlatform?: () => string }).getPlatform?.() === "android" ? "android" : "ios";
    await avisos.addListener("registration", (d) => {
      if (d?.value) guardar(d.value, plataforma);
    });
    await avisos.register();
    return true;
  } catch {
    return false;
  }
}

// --- Saberlo durante el dibujo -----------------------------------------------

/** `enNativo()` para usar dentro de un componente.
 *
 *  No se puede llamar `enNativo()` a secas al dibujar: el servidor arma el HTML
 *  sin saber nada de la app y el navegador lo armaría distinto, que es la
 *  discrepancia que React reclama al hidratar. `useSyncExternalStore` es
 *  justo para esto: le decimos qué contestar en el servidor —que no— y qué en
 *  el navegador. Y como esto no cambia en toda la vida de la página, la
 *  suscripción no tiene a quién avisar. */
export function useNativo(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => enNativo(),
    () => false,
  );
}
