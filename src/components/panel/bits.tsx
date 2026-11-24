import Link from "next/link";
import type { Segment } from "@/lib/analytics";
import { SEGMENT_LABEL } from "@/lib/analytics";

const SEG_STYLE: Record<Segment, string> = {
  frecuente: "bg-noche text-white",
  nuevo: "bg-ambar-soft text-tinta",
  "en-riesgo": "bg-alerta-soft text-alerta",
  perdido: "bg-superficie-2 text-tinta-2 border border-borde",
  ocasional: "bg-superficie-2 text-tinta-2 border border-borde",
};

export function SegmentBadge({ segment }: { segment: Segment }) {
  return <span className={`ficha ${SEG_STYLE[segment]}`}>{SEGMENT_LABEL[segment]}</span>;
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
  return (
    <span
      className="rounded-full bg-superficie-2 border border-borde grid place-items-center font-semibold text-tinta shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials}
    </span>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    // El título no se estruja: pide más de la mitad del renglón y lo que
    // venga al lado se baja solo. Antes "Análisis" se cortaba para dejarle
    // sitio a dos botones de exportar.
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 mb-7">
      <div className="flex-1 min-w-[55%]">
        <h1 className="titulo-pantalla">{title}</h1>
        {subtitle && <p className="subtitulo mt-2 max-w-xl">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** La caja del icono que abre cada fila y cada sección. */
export function IconoCaja({ children, size = 40, ambar }: { children: React.ReactNode; size?: number; ambar?: boolean }) {
  return (
    <span className={`icono-caja ${ambar ? "icono-caja-ambar" : ""}`} style={{ width: size, height: size }}>
      {children}
    </span>
  );
}

export function Section({
  title,
  count,
  icon,
  children,
  empty,
  href,
  accion,
}: {
  title: string;
  count?: number;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  empty?: string;
  href?: string;
  // Algo que hacer con la lista entera, no con un renglón.
  accion?: React.ReactNode;
}) {
  const vacia = count === 0 && empty;
  return (
    <section className="tarjeta overflow-hidden">
      {/* Cuando no hay nada que atender, la sección es un renglón que lo
          dice y ya: el hueco en blanco debajo de un título no informa. */}
      <header className={`flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 sm:px-5 ${vacia ? "py-4" : "pt-4 pb-3"}`}>
        {icon && <IconoCaja>{icon}</IconoCaja>}
        {/* El título manda: pide más de la mitad del renglón, así que lo que
            venga después se baja solo en vez de estrujarlo. */}
        <div className="flex-1 min-w-[58%]">
          <h2 className="titulo-seccion">{title}</h2>
          {vacia && <p className="menudo mt-1">{empty}</p>}
        </div>
        {count != null && <span className={`tabular ${vacia ? "text-tinta-3 text-lg font-semibold" : "text-tinta-2 text-sm"}`}>{count}</span>}
        {href && (
          <Link href={href} className="inline-flex items-center h-11 px-1 text-sm font-semibold underline underline-offset-2">
            Ver todos
          </Link>
        )}
        {accion && <div className="ml-auto">{accion}</div>}
      </header>
      {!vacia && children}
    </section>
  );
}

/** Una cifra con su nombre. El número va primero y grande: es lo que se
 *  viene a ver, y el nombre es para confirmar qué se está viendo. */
export function Stat({ label, value, hint, i = 0 }: { label: string; value: React.ReactNode; hint?: string; i?: number }) {
  return (
    <div className="tarjeta-alta anim-entra p-4 sm:p-5" style={{ "--i": i } as React.CSSProperties}>
      <div className="cifra">{value}</div>
      <div className="menudo mt-2 !text-tinta-2">{label}</div>
      {hint && <div className="menudo mt-1 !text-tinta-3">{hint}</div>}
    </div>
  );
}

/** La curva de abajo de una cifra: el mismo número, día por día.
 *
 *  No es adorno: son los datos reales del periodo. Si no hubo movimiento no
 *  se dibuja nada, porque una línea plana inventada se lee como "no pasa
 *  nada" y lo que pasa es que no hay con qué dibujar. */
export function Minigrafica({ serie, alto = 34 }: { serie: number[]; alto?: number }) {
  if (serie.length < 2 || serie.every((v) => v === 0)) return null;
  const ancho = 100;
  const max = Math.max(...serie, 1);
  const paso = ancho / (serie.length - 1);
  const y = (v: number) => alto - 3 - (v / max) * (alto - 8);
  const puntos = serie.map((v, i) => [i * paso, y(v)] as const);
  // Curva suave: cada punto se une al siguiente con un cúbico de control
  // horizontal. Una polilínea con picos se vería como una sierra.
  let d = `M${puntos[0][0]},${puntos[0][1]}`;
  for (let i = 1; i < puntos.length; i++) {
    const [x0, y0] = puntos[i - 1];
    const [x1, y1] = puntos[i];
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return (
    <svg
      viewBox={`0 0 ${ancho} ${alto}`}
      preserveAspectRatio="none"
      className="w-full block text-tinta"
      style={{ height: alto }}
      aria-hidden="true"
    >
      <path d={`${d} L${ancho},${alto} L0,${alto} Z`} fill="currentColor" opacity={0.08} />
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" opacity={0.42} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** La tarjeta de una cifra del pulso, con su curva abajo. */
export function Pulso({ label, value, serie, icon, i = 0 }: { label: string; value: number; serie?: number[]; icon?: React.ReactNode; i?: number }) {
  return (
    <div className="tarjeta-alta anim-entra overflow-hidden flex flex-col" style={{ "--i": i } as React.CSSProperties}>
      <div className="p-3 sm:p-4 flex-1">
        {icon && <IconoCaja size={34}>{icon}</IconoCaja>}
        <div className="cifra mt-3">{value}</div>
        <div className="menudo mt-2 !text-[12px] sm:!text-[13px]">{label}</div>
      </div>
      {serie && <Minigrafica serie={serie} />}
    </div>
  );
}

/** Cuando no hay nada que enseñar todavía. */
export function Vacio({ icon, titulo, pie, accion }: { icon?: React.ReactNode; titulo: string; pie?: string; accion?: React.ReactNode }) {
  return (
    <div className="estado-vacio">
      {icon && (
        <span className="icono-caja mx-auto mb-4 text-tinta-3" style={{ width: 52, height: 52 }}>
          {icon}
        </span>
      )}
      <p className="titulo-seccion text-tinta">{titulo}</p>
      {pie && <p className="cuerpo mt-1.5 max-w-sm mx-auto">{pie}</p>}
      {accion && <div className="mt-5">{accion}</div>}
    </div>
  );
}
