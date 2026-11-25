"use client";

// La celebración: lo que pasa en la pantalla del cliente cuando su tarjeta se
// completa.
//
// Tres reglas, y las tres son del cliente, no del efecto:
//
//   · Una vez por premio. No cada vez que abre su tarjeta, no cada vez que la
//     pantalla se vuelve a dibujar: una vez, cuando se entera. Lo que ya vio
//     queda apuntado en su propio teléfono.
//   · Quien pidió menos movimiento no ve ninguno. El recado —«Premio
//     disponible»— se queda igual: la noticia no era la animación.
//   · No tapa nada ni se puede tocar. Pasa por encima y se va.

import { useEffect, useMemo, useState } from "react";
import type { Business, Customer } from "@/lib/types";
import { canRedeem, premioPendiente } from "@/lib/loyalty";
import { conAlfa, mezclaColor } from "@/lib/color";

export type Celebra = NonNullable<Business["celebracion"]>;

export const CELEBRACIONES: { id: Celebra; label: string }[] = [
  { id: "confeti", label: "Confeti" },
  { id: "destello", label: "Destello" },
  { id: "ninguna", label: "Sin animación" },
];

/** Lo que dura cada una, de principio a fin. */
const DURA: Record<Celebra, number> = { confeti: 1500, destello: 1100, ninguna: 0 };

export function celebracionDe(b: Pick<Business, "celebracion">): Celebra {
  const c = b.celebracion;
  return c === "destello" || c === "ninguna" ? c : "confeti";
}

function menosMovimiento(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * La celebración, pintada.
 *
 * Se monta encima de la tarjeta (el padre tiene que ser `relative`) y se
 * desmonta sola al terminar.
 */
export function Celebracion({
  tipo,
  acento,
  marca,
  alTerminar,
}: {
  tipo: Celebra;
  acento: string;
  marca: string;
  alTerminar?: () => void;
}) {
  // Los papelitos no son al azar: salen de una cuenta con el número de cada
  // uno. Al azar habría que leer el reloj o un random al pintar, y eso no es
  // puro; además así dos teléfonos enseñan lo mismo.
  const papeles = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const giro = (i * 137.508) % 360; // el ángulo áureo: reparte sin repetir
        const angulo = -90 + (giro - 180) * 0.42; // hacia arriba, abierto
        const fuerza = 54 + ((i * 37) % 46);
        return {
          dx: Math.cos((angulo * Math.PI) / 180) * fuerza * 1.5,
          dy: Math.sin((angulo * Math.PI) / 180) * fuerza,
          giro: (i % 2 ? 1 : -1) * (180 + ((i * 53) % 220)),
          retraso: (i % 7) * 28,
          ancho: 5 + (i % 3) * 2,
          alto: 8 + (i % 4) * 3,
          color: i % 3 === 0 ? acento : i % 3 === 1 ? "#FFFFFF" : mezclaColor(acento, "#FFFFFF", 0.5),
          izq: 18 + ((i * 29) % 64),
        };
      }),
    [acento],
  );

  useEffect(() => {
    if (tipo === "ninguna" || !alTerminar) return;
    const t = setTimeout(alTerminar, DURA[tipo] + 120);
    return () => clearTimeout(t);
  }, [tipo, alTerminar]);

  if (tipo === "ninguna") return null;

  if (tipo === "destello") {
    return (
      <span className="fiesta" aria-hidden>
        <span className="fiesta-luz" style={{ background: `radial-gradient(circle, ${conAlfa(acento, 0.55)} 0%, ${conAlfa(acento, 0)} 68%)` }} />
        <span className="fiesta-aro" style={{ borderColor: acento }} />
        <span className="fiesta-aro fiesta-aro-2" style={{ borderColor: conAlfa(acento, 0.55) }} />
        <span className="fiesta-barrido" style={{ background: `linear-gradient(100deg, ${conAlfa("#FFFFFF", 0)} 36%, ${conAlfa("#FFFFFF", 0.3)} 50%, ${conAlfa("#FFFFFF", 0)} 64%)` }} />
      </span>
    );
  }

  return (
    <span className="fiesta" aria-hidden>
      {papeles.map((p, i) => (
        <span
          key={i}
          className="fiesta-papel"
          style={
            {
              left: `${p.izq}%`,
              width: p.ancho,
              height: p.alto,
              background: p.color,
              borderRadius: i % 4 === 0 ? "50%" : 2,
              boxShadow: p.color === "#FFFFFF" ? `0 0 0 1px ${conAlfa(marca, 0.12)}` : "none",
              "--dx": `${Math.round(p.dx)}px`,
              "--dy": `${Math.round(p.dy)}px`,
              "--giro": `${p.giro}deg`,
              animationDelay: `${p.retraso}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

/**
 * ¿Toca celebrar?
 *
 * Devuelve el tipo de celebración mientras haya que enseñarla, y `null` el
 * resto del tiempo. Lo que ya se celebró queda apuntado en el teléfono del
 * cliente, así que volver a abrir la tarjeta no lo repite; canjear el premio
 * y volver a llenarla, sí.
 */
export function useCelebracion(b: Business, c: Customer | undefined): Celebra | null {
  const [toca, setToca] = useState<Celebra | null>(null);

  // Qué premio es este. Mientras no cambie, ya se celebró.
  const premio = c ? premioPendiente(b, c) : null;
  const sello = !c ? "" : premio ? `tramo-${premio.en}` : canRedeem(b, c) ? `meta-${b.loyalty.goal}` : "";
  const llave = c ? `cadencia.fiesta.${b.slug}.${c.id}` : "";

  useEffect(() => {
    if (!llave) return;
    let visto = "";
    try {
      visto = localStorage.getItem(llave) ?? "";
    } catch {
      // Sin memoria (modo privado): se celebra y ya. Mejor de más que de menos.
    }
    if (!sello) {
      // Ya no hay premio pendiente: se borra para que el siguiente sí se vea.
      if (visto) {
        try {
          localStorage.removeItem(llave);
        } catch {}
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setToca(null);
      return;
    }
    if (visto === sello) return;
    try {
      localStorage.setItem(llave, sello);
    } catch {}
    setToca(menosMovimiento() ? null : celebracionDe(b));
  }, [llave, sello, b]);

  useEffect(() => {
    if (!toca) return;
    const t = setTimeout(() => setToca(null), DURA[toca] + 200);
    return () => clearTimeout(t);
  }, [toca]);

  return toca;
}

/** Para el botón «Probar celebración» del editor.
 *
 *  Lleva un número además del tipo: con él, volver a picar el botón con la
 *  misma celebración la vuelve a empezar en vez de no hacer nada (es la
 *  `key` del componente). */
export function usePrueba(): [{ tipo: Celebra; n: number } | null, (t: Celebra) => void] {
  const [prueba, setPrueba] = useState<{ tipo: Celebra; n: number } | null>(null);
  useEffect(() => {
    if (!prueba) return;
    const t = setTimeout(() => setPrueba(null), DURA[prueba.tipo] + 200);
    return () => clearTimeout(t);
  }, [prueba]);
  return [prueba, (tipo: Celebra) => setPrueba((v) => ({ tipo, n: (v?.n ?? 0) + 1 }))];
}

