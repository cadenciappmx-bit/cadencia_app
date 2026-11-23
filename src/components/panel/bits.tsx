import Link from "next/link";
import type { Segment } from "@/lib/analytics";
import { SEGMENT_LABEL } from "@/lib/analytics";

const SEG_STYLE: Record<Segment, string> = {
  frecuente: "bg-noche text-white",
  nuevo: "bg-ambar-soft text-noche",
  "en-riesgo": "bg-[#fbe3dc] text-alerta",
  perdido: "bg-linea text-pizarra",
  ocasional: "bg-crema text-pizarra border border-linea",
};

export function SegmentBadge({ segment }: { segment: Segment }) {
  return (
    <span className={`text-xs font-semibold rounded-full px-2.5 py-1 whitespace-nowrap ${SEG_STYLE[segment]}`}>
      {SEGMENT_LABEL[segment]}
    </span>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
  return (
    <span
      className="rounded-full bg-crema border border-linea grid place-items-center font-semibold text-noche shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials}
    </span>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="text-pizarra mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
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
  return (
    <section className="rounded-3xl bg-white border border-linea overflow-hidden">
      <header className="flex items-center gap-3 px-5 pt-4 pb-3">
        {icon && <span className="size-9 rounded-xl bg-crema grid place-items-center text-noche">{icon}</span>}
        <h2 className="font-semibold flex-1">{title}</h2>
        {count != null && <span className="text-sm text-pizarra tabular">{count}</span>}
        {accion}
        {href && (
          <Link href={href} className="text-sm font-semibold underline underline-offset-2">
            Ver todos
          </Link>
        )}
      </header>
      {count === 0 && empty ? <p className="px-5 pb-5 text-pizarra text-[15px]">{empty}</p> : children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-3xl bg-white border border-linea p-5">
      <div className="text-sm text-pizarra">{label}</div>
      <div className="text-[30px] font-bold tabular leading-tight mt-1">{value}</div>
      {hint && <div className="text-sm text-pizarra mt-1">{hint}</div>}
    </div>
  );
}
