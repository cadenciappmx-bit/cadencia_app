// Logo de cadencia: la "C" de puntos. Siete puntos en curva que crecen
// hasta un sello ámbar; versión de 5 puntos debajo de 64 px.

type Props = {
  size?: number;
  mono?: string; // versión de una tinta
  className?: string;
};

export function LogoMark({ size = 32, mono, className }: Props) {
  const n = size < 64 ? 5 : 7;
  const cx = 50;
  const cy = 50;
  const R = 34;
  // La C abre hacia la derecha: arranca arriba a la derecha (48°) y recorre
  // por la izquierda hasta abajo a la derecha (312°), donde está el sello.
  const dots = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const ang = ((48 + t * 264) * Math.PI) / 180;
    const r = 4.2 + t * (n === 5 ? 8.8 : 8.6);
    const round = (v: number) => Math.round(v * 100) / 100;
    return { x: round(cx + R * Math.cos(ang)), y: round(cy - R * Math.sin(ang)), r: round(r), last: i === n - 1 };
  });
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={mono ?? (d.last ? "var(--ambar)" : "currentColor")} />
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
