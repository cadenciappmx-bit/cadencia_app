"use client";

// "Agrégalo a tu pantalla de inicio".
//
// Nace de un mostrador: el dueño abría el link desde WhatsApp o desde una
// nota, y cada vez era una pestaña nueva. Con el ícono instalado siempre
// vuelve al mismo lugar, abre a pantalla completa y el turno sigue puesto.
//
// Los dos sistemas lo hacen distinto y por eso hay dos caminos:
//   · Android (Chrome) avisa que se puede instalar y deja hacerlo con un
//     botón de verdad, sin que la persona busque nada en el menú;
//   · el iPhone no da ese botón a nadie, así que ahí solo se puede explicar
//     dónde está: Compartir › Añadir a pantalla de inicio.
//
// Si ya está instalada, no se enseña. Y se puede cerrar para siempre: nadie
// quiere un cartel pegado en su panel.

import { useEffect, useState, useSyncExternalStore } from "react";
import { useNativo } from "@/lib/nativo";
import { IconDownload, IconExternal } from "@/components/ui/icons";

const OCULTO_KEY = "cadencia.instalar-oculto";

interface AvisoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Chrome lanza el aviso una sola vez y muy temprano, antes de que esta
// pantalla exista: hay que atraparlo al cargar el módulo y guardarlo.
let guardado: AvisoInstalar | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    guardado = e as AvisoInstalar;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    guardado = null;
    avisar();
  });
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};

/** Android con Chrome: se puede instalar de un botón. */
const useInstalable = () => useSyncExternalStore(suscribir, () => guardado !== null, () => false);

const quieto = () => () => {};

/** Ya abierta desde la pantalla de inicio: aquí no hay nada que ofrecer. */
const useYaInstalada = () =>
  useSyncExternalStore(
    quieto,
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => true, // en el servidor se asume que sí, para no parpadear el cartel
  );

const useEsIPhone = () =>
  useSyncExternalStore(quieto, () => /iphone|ipad|ipod/i.test(navigator.userAgent), () => false);

const useEsAndroid = () =>
  useSyncExternalStore(quieto, () => /android/i.test(navigator.userAgent), () => false);

export function InstalarApp() {
  const nativo = useNativo();
  const instalable = useInstalable();
  const yaInstalada = useYaInstalada();
  const esIPhone = useEsIPhone();
  const esAndroid = useEsAndroid();
  const [oculto, setOculto] = useState(true);
  const [comoAMano, setComoAMano] = useState(false);

  useEffect(() => {
    let vivo = true;
    Promise.resolve(((): boolean => {
      try {
        return localStorage.getItem(OCULTO_KEY) === "1";
      } catch {
        return false;
      }
    })()).then((v) => vivo && setOculto(v));
    return () => {
      vivo = false;
    };
  }, []);

  const cerrar = () => {
    setOculto(true);
    try {
      localStorage.setItem(OCULTO_KEY, "1");
    } catch {}
  };

  const instalar = async () => {
    if (!guardado) return;
    await guardado.prompt();
    await guardado.userChoice;
    guardado = null;
    avisar();
  };

  // Dentro de la app de iOS ya es una app: no hay nada que instalar.
  if (nativo || yaInstalada || oculto) return null;
  // En una computadora que no ofrece instalar no hay nada útil que decir.
  if (!instalable && !esIPhone && !esAndroid) return null;

  return (
    <div className="tarjeta p-4 mb-4">
      <div className="flex items-start gap-3">
        <span className="text-tinta-2 mt-0.5 shrink-0">
          <IconDownload size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Ponlo en tu pantalla de inicio</p>
          <p className="text-sm text-tinta-2 mt-0.5">
            Abre de un toque, a pantalla completa, y tu turno sigue puesto. Se acabó buscar el enlace cada vez.
          </p>

          {instalable ? (
            <button onClick={instalar} className="boton boton-principal mt-3 h-11 px-5 text-sm">
              Instalar
            </button>
          ) : comoAMano ? (
            // Sin botón: el camino a mano. En iPhone es el único que hay. En
            // Android lo es cuando Chrome no ofrece instalar —pasa según la
            // versión—, y el menú siempre funciona.
            <ol className="text-sm text-tinta-2 mt-3 space-y-1.5 list-decimal pl-5">
              {esIPhone ? (
                <>
                  <li>
                    Toca <b className="text-tinta">Compartir</b>{" "}
                    <span className="inline-flex align-middle text-tinta">
                      <IconExternal size={14} />
                    </span>{" "}
                    abajo, en la barra de Safari.
                  </li>
                  <li>
                    Baja y elige <b className="text-tinta">Añadir a pantalla de inicio</b>.
                  </li>
                  <li>
                    Toca <b className="text-tinta">Añadir</b>. La primera vez que abras el ícono te pedirá entrar a tu
                    cuenta; después ya no.
                  </li>
                </>
              ) : (
                <>
                  <li>
                    Toca los <b className="text-tinta">tres puntos</b> ⋮ arriba a la derecha, en Chrome.
                  </li>
                  <li>
                    Elige <b className="text-tinta">Instalar aplicación</b>, o{" "}
                    <b className="text-tinta">Añadir a pantalla de inicio</b> si no aparece la primera.
                  </li>
                  <li>
                    Confirma. Listo: queda el ícono de cadencia.
                  </li>
                </>
              )}
            </ol>
          ) : (
            <button onClick={() => setComoAMano(true)} className="boton boton-suave mt-3 h-11 px-5 text-sm">
              Cómo se hace
            </button>
          )}
        </div>
        <button onClick={cerrar} aria-label="No volver a mostrar" className="text-tinta-2 text-sm underline shrink-0 h-11 px-1">
          Ocultar
        </button>
      </div>
    </div>
  );
}
