"use client";

// La pantalla de carga de cadencia: la "C" de puntos armándose.
//
// Es un solo componente para los tres momentos en que aparece —abrir la app,
// entrar al panel después de iniciar sesión, y abrir el registro del local—,
// porque tres implementaciones del mismo gesto son, a la tercera semana, tres
// gestos distintos.
//
// La geometría no se reinventa: los puntos se calculan con la misma fórmula
// que LogoMark (mismo centro, mismo radio, mismos ángulos, mismos tamaños).
// Lo único que agrega la animación es *cuándo* aparece cada uno.
//
// Dos reglas que parecen detalles y no lo son:
//
//   · Se queda hasta que los datos están, pero nunca menos de lo que tarda
//     en leerse. Sin ese mínimo, una carga rápida es un parpadeo —peor que
//     no poner nada—; con un máximo artificial, es una espera inventada.
//   · No se muestra esqueleto antes. El esqueleto sirve para una pantalla
//     que ya conoces; esto es la puerta de entrada.

import { useEffect, useRef, useState } from "react";

/** Los siete puntos del símbolo, con la fórmula del logotipo. */
function puntos() {
  const n = 7;
  const R = 34;
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const ang = ((48 + t * 264) * Math.PI) / 180;
    const r = 4.2 + t * 8.6;
    const round = (v: number) => Math.round(v * 100) / 100;
    return { x: round(50 + R * Math.cos(ang)), y: round(50 - R * Math.sin(ang)), r: round(r), sello: i === n - 1 };
  });
}

export function CargaMarca({
  /** Mientras sea falso, la pantalla se queda. */
  listo,
  /** Un recado discreto. Solo sale si la espera llega a justificarlo. */
  mensaje,
  /** A partir de cuándo una espera "se justifica". */
  recadoMs = 1500,
  /** Sobre azul, para cuando la pantalla que viene detrás también lo es. */
  noche,
  /** Lo mínimo que se queda en pantalla, para que no sea un parpadeo. */
  minimoMs = 1150,
  /** Qué hacer cuando ya se fue del todo (para desmontarla). */
  alSalir,
}: {
  listo: boolean;
  mensaje?: string;
  recadoMs?: number;
  noche?: boolean;
  minimoMs?: number;
  alSalir?: () => void;
}) {
  const [yendose, setYendose] = useState(false);
  // El recado no sale de entrada: sale cuando la espera se hace larga. Si
  // saliera siempre, diría "esto tarda" también cuando no tarda.
  const [tardando, setTardando] = useState(false);
  // La hora de nacimiento se apunta en un efecto y no al pintar: leer el
  // reloj durante el render no es puro y React lo marca con razón.
  const nacio = useRef<number | null>(null);
  useEffect(() => {
    nacio.current = Date.now();
  }, []);

  useEffect(() => {
    if (listo) return;
    const t = setTimeout(() => setTardando(true), recadoMs);
    return () => clearTimeout(t);
  }, [listo, recadoMs]);

  useEffect(() => {
    if (!listo) return;
    const falta = Math.max(0, minimoMs - (Date.now() - (nacio.current ?? Date.now())));
    const t = setTimeout(() => setYendose(true), falta);
    return () => clearTimeout(t);
  }, [listo, minimoMs]);

  // Se desmonta cuando terminó de irse, no cuando empezó: si no, el último
  // cuadro del desvanecido se corta en seco.
  useEffect(() => {
    if (!yendose || !alSalir) return;
    const t = setTimeout(alSalir, 320);
    return () => clearTimeout(t);
  }, [yendose, alSalir]);

  return (
    <div
      className={`carga-marca grano ${noche ? "carga-marca-noche" : ""}`}
      data-yendose={yendose ? "si" : "no"}
      role="status"
      aria-live="polite"
      aria-busy={!listo}
    >
      <div className="sobre-luz flex flex-col items-center gap-4 px-6 text-center">
        <svg width={88} height={88} viewBox="0 0 100 100" aria-hidden="true">
          {puntos().map((d, i) => (
            <circle
              key={i}
              cx={d.x}
              cy={d.y}
              r={d.r}
              fill={d.sello ? "var(--ambar)" : "currentColor"}
              className={d.sello ? "carga-sello" : "carga-punto"}
              style={d.sello ? undefined : ({ "--i": i } as React.CSSProperties)}
            />
          ))}
        </svg>

        <span className="carga-palabra text-[26px] font-bold tracking-[-.03em] leading-none">cadencia</span>

        {mensaje && tardando && <span className="carga-recado menudo max-w-[22ch]">{mensaje}</span>}

        {/* Para quien no ve la pantalla. */}
        <span className="sr-only">{listo ? "Listo" : mensaje || "Cargando"}</span>
      </div>
    </div>
  );
}

/**
 * ¿Sigue haciendo falta la pantalla de carga?
 *
 * Devuelve `true` hasta que los datos están y además pasó el mínimo. Se usa
 * para dejar de montarla; la animación de salida la maneja ella misma.
 */
export function useCarga(listo: boolean, minimoMs = 1100) {
  const [mostrar, setMostrar] = useState(true);
  const nacio = useRef<number | null>(null);
  useEffect(() => {
    nacio.current = Date.now();
  }, []);
  useEffect(() => {
    if (!listo) return;
    const falta = Math.max(0, minimoMs - (Date.now() - (nacio.current ?? Date.now()))) + 340;
    const t = setTimeout(() => setMostrar(false), falta);
    return () => clearTimeout(t);
  }, [listo, minimoMs]);
  return mostrar;
}
