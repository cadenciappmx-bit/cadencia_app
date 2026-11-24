// Logo de cadencia: la "C" de puntos. Cinco puntos en curva que crecen hasta
// un sello ámbar.
//
// La geometría vive aquí y en ningún otro lado. La pantalla de carga anima
// estos mismos puntos (los pide con `puntosDelLogo`), así que el símbolo que
// se arma al entrar y el que está en la cabecera son el mismo dibujo: si
// algún día cambia el radio o un ángulo, cambian los dos a la vez.

type Props = {
  size?: number;
  mono?: string; // versión de una tinta
  className?: string;
};

/** Los cinco puntos del símbolo, en coordenadas de un lienzo de 100 × 100.
 *
 *  La "C" abre hacia la derecha: arranca arriba a la derecha (48°) y recorre
 *  por la izquierda hasta abajo a la derecha (312°), donde está el sello. */
export function puntosDelLogo() {
  const n = 5;
  const R = 34;
  const round = (v: number) => Math.round(v * 100) / 100;
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const ang = ((48 + t * 264) * Math.PI) / 180;
    return {
      x: round(50 + R * Math.cos(ang)),
      y: round(50 - R * Math.sin(ang)),
      r: round(4.2 + t * 8.8),
      sello: i === n - 1,
    };
  });
}

export function LogoMark({ size = 32, mono, className }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      {puntosDelLogo().map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={mono ?? (d.sello ? "var(--ambar)" : "currentColor")} />
      ))}
    </svg>
  );
}

export function Logo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <LogoMark size={size} />
      <span style={{ fontSize: size * 0.72 }}>cadencia</span>
    </span>
  );
}
