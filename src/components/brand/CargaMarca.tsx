"use client";

// La pantalla de entrada de cadencia: la "C" de puntos armándose.
//
// Es un solo componente para los cuatro momentos en que aparece —abrir la
// portada, abrir la app, entrar al panel después de iniciar sesión y abrir el
// registro del local—, porque cuatro implementaciones del mismo gesto son, a
// la tercera semana, cuatro gestos distintos.
//
// La geometría no se reinventa: los puntos los da `puntosDelLogo`, los mismos
// cinco que dibuja el logotipo de la cabecera. Lo único que agrega la
// animación es *cuándo* aparece cada uno.
//
// Tres reglas que parecen detalles y no lo son:
//
//   · Se queda el tiempo que tarda en leerse, aunque los datos ya estén. No
//     es una espera inventada: es la entrada, y una entrada que parpadea no
//     es una entrada. Si los datos tardan más, se queda más.
//   · No se muestra esqueleto antes. El esqueleto sirve para una pantalla que
//     ya conoces; esto es la puerta.
//   · Solo sale la primera vez en cada carga de la página. Volver a la
//     portada desde el panel no es entrar: es regresar.

import { useEffect, useRef, useState } from "react";
import { puntosDelLogo } from "@/components/brand/Logo";

/** Lo que dura la secuencia completa, hasta que el destello se apaga.
 *  Vive aquí y no repartido en el CSS para que el mínimo y la animación no se
 *  desincronicen: si uno dura menos que la otra, se ve cortada. */
export const DURA_LA_MARCA = 1700;

// El origen del tiempo de la entrada que está en curso.
//
// Dos piezas preguntan por él casi en el mismo instante: el gancho, que
// decide cuándo desmontar, y la pantalla, que decide cuándo empezar a irse.
// Tienen que recibir la misma respuesta o se desincronizan, así que la
// respuesta se guarda un momento y se reparte a quien pregunte enseguida.
let origenEnCurso: { valor: number; decididoEn: number } | null = null;

/** Desde cuándo se cuenta el tiempo de esta pantalla.
 *
 *  La animación la mueve el CSS, y el CSS arranca cuando el navegador pinta
 *  —no cuando React hidrata—. Si el reloj de salida arrancara al montar, la
 *  pantalla duraría lo suyo *más* lo que haya tardado la hidratación: en una
 *  conexión lenta son dos segundos de logo de más, que es justo lo que se
 *  veía en producción.
 *
 *  Por eso la primera de la página cuenta desde que arrancó la página —viene
 *  en el HTML, así que se pintó entonces— y las que se montan después al
 *  navegar cuentan desde su montaje, que es cuando empieza su animación. */
function origenDelTiempo(): number {
  let ahora = 0;
  try {
    ahora = performance.now();
  } catch {
    return 0;
  }
  if (origenEnCurso && ahora - origenEnCurso.decididoEn < 1000) return origenEnCurso.valor;
  const valor = origenEnCurso === null ? 0 : ahora;
  origenEnCurso = { valor, decididoEn: ahora };
  return valor;
}

function yaPasaron(origen: number): number {
  try {
    return performance.now() - origen;
  } catch {
    return 0;
  }
}

export function CargaMarca({
  /** Mientras sea falso, la pantalla se queda. */
  listo,
  /** Un recado discreto. Solo sale si la espera llega a justificarlo. */
  mensaje,
  /** A partir de cuándo una espera "se justifica". */
  recadoMs = 2800,
  /** Sobre azul, para cuando la pantalla que viene detrás también lo es. */
  noche,
  /** Lo mínimo que se queda en pantalla. */
  minimoMs = DURA_LA_MARCA,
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
  const [tardando, setTardando] = useState(false);

  // El origen se apunta en un efecto y no al pintar: leer el reloj durante
  // el render no es puro y React lo marca con razón.
  const origen = useRef<number | null>(null);
  useEffect(() => {
    origen.current = origenDelTiempo();
  }, []);

  useEffect(() => {
    if (listo) return;
    const t = setTimeout(() => setTardando(true), recadoMs);
    return () => clearTimeout(t);
  }, [listo, recadoMs]);

  useEffect(() => {
    if (!listo) return;
    const falta = Math.max(0, minimoMs - yaPasaron(origen.current ?? 0));
    const t = setTimeout(() => setYendose(true), falta);
    return () => clearTimeout(t);
  }, [listo, minimoMs]);

  // Se desmonta cuando terminó de irse, no cuando empezó: si no, el último
  // cuadro del desvanecido se corta en seco.
  useEffect(() => {
    if (!yendose || !alSalir) return;
    const t = setTimeout(alSalir, 340);
    return () => clearTimeout(t);
  }, [yendose, alSalir]);

  const puntos = puntosDelLogo();
  const sello = puntos[puntos.length - 1];

  return (
    <div
      className={`carga-marca grano ${noche ? "carga-marca-noche" : ""}`}
      data-yendose={yendose ? "si" : "no"}
      role="status"
      aria-live="polite"
      aria-busy={!listo}
    >
      <div className="sobre-luz flex flex-col items-center gap-4 px-6 text-center">
        <span className="carga-simbolo">
          <svg width={96} height={96} viewBox="0 0 100 100" aria-hidden="true">
            {puntos.map((d, i) => (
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
          {/* El destello: una luz que sale del punto ámbar cuando el símbolo
              queda cerrado. Es ámbar y no blanca porque sobre marfil una luz
              blanca no se vería, y porque ese punto es la marca. */}
          <span className="carga-destello" style={{ left: `${sello.x}%`, top: `${sello.y}%` }} aria-hidden />
        </span>

        <span className="carga-palabra text-[26px] font-bold tracking-[-.03em] leading-none">cadencia</span>

        {mensaje && tardando && <span className="carga-recado menudo max-w-[22ch]">{mensaje}</span>}

        {/* Para quien no ve la pantalla. */}
        <span className="sr-only">{listo ? "Listo" : mensaje || "Cargando"}</span>
      </div>
    </div>
  );
}

// Qué entradas ya se vieron en esta carga de la página.
const yaVistas = new Set<string>();

/**
 * ¿Sigue haciendo falta la pantalla de entrada?
 *
 * Devuelve `true` hasta que los datos están y además pasó el mínimo. Se usa
 * para dejar de montarla; la animación de salida la maneja ella misma.
 *
 * `llave` marca una entrada que solo se enseña una vez por carga de página:
 * volver a la portada desde el panel no la vuelve a disparar.
 */
export function useCarga(listo: boolean, minimoMs = DURA_LA_MARCA, llave?: string) {
  const [mostrar, setMostrar] = useState(() => !llave || !yaVistas.has(llave));
  const origen = useRef<number | null>(null);
  useEffect(() => {
    origen.current = origenDelTiempo();
    if (llave) yaVistas.add(llave);
  }, [llave]);
  useEffect(() => {
    if (!listo) return;
    const falta = Math.max(0, minimoMs - yaPasaron(origen.current ?? 0)) + 360;
    const t = setTimeout(() => setMostrar(false), falta);
    return () => clearTimeout(t);
  }, [listo, minimoMs]);
  return mostrar;
}
