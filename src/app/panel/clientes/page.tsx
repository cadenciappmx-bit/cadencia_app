"use client";

import Link from "next/link";
import { use, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { allStats, avisoCartera, isExpiringSoon, mxn, relDays, SEGMENT_LABEL, type Segment } from "@/lib/analytics";
import { amountText } from "@/lib/loyalty";
import type { ContactReason } from "@/lib/types";
import { Avatar, PageTitle, SegmentBadge, Vacio } from "@/components/panel/bits";
import { ContactButton } from "@/components/panel/ContactButton";
import { AvisoCartera } from "@/components/panel/AvisoCartera";
import { descargarCsv } from "@/lib/exportar";
import { IconDownload, IconSearch } from "@/components/ui/icons";
import { FilaPestanas } from "@/components/ui/Pestanas";

type Orden = "ultima" | "visitas" | "gasto" | "nombre";

export default function ClientesPage({ searchParams }: PageProps<"/panel/clientes">) {
  const sp = use(searchParams);
  const { db } = useStore();
  const now = useMemo(() => new Date(), []);
  const stats = useMemo(() => allStats(db, now), [db, now]);

  const [q, setQ] = useState("");
  const [seg, setSeg] = useState<Segment | "todos">((sp.segmento as Segment) ?? "todos");
  const [minDays, setMinDays] = useState(0);
  const [orden, setOrden] = useState<Orden>("ultima");
  const [porVencer, setPorVencer] = useState(sp.filtro === "por-vencer");
  const venceOn = db.business.loyalty.vence.activo;

  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const r = stats.filter(
      (s) =>
        (seg === "todos" || s.segment === seg) &&
        s.daysSince >= minDays &&
        (!porVencer || isExpiringSoon(db.business, s)) &&
        (!qq || s.customer.name.toLowerCase().includes(qq) || s.customer.phone.includes(qq.replace(/\D/g, "") || "~")),
    );
    const sorters: Record<Orden, (a: (typeof r)[number], b: (typeof r)[number]) => number> = {
      ultima: (a, b) => a.daysSince - b.daysSince,
      visitas: (a, b) => b.totalVisits - a.totalVisits,
      gasto: (a, b) => b.totalSpent - a.totalSpent,
      nombre: (a, b) => a.customer.name.localeCompare(b.customer.name),
    };
    return r.sort(sorters[orden]);
  }, [stats, q, seg, minDays, orden, porVencer, db.business]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { todos: stats.length };
    stats.forEach((s) => (c[s.segment] = (c[s.segment] ?? 0) + 1));
    return c;
  }, [stats]);

  const exportCsv = () => {
    const rows = [
      ["nombre", "telefono", "cumpleanos", "inscripcion", "visitas", "ultima_visita", "frecuencia_dias", "total_gastado", "ticket_promedio", "sellos", "segmento"],
      ...stats.map((s) => [
        s.customer.name,
        s.customer.phone,
        s.customer.birthday,
        s.customer.joinedAt.slice(0, 10),
        s.totalVisits,
        s.lastVisit?.toISOString().slice(0, 10) ?? "",
        s.avgFrequency ?? "",
        s.totalSpent,
        s.avgTicket ?? "",
        s.customer.stamps,
        SEGMENT_LABEL[s.segment],
      ]),
    ];
    descargarCsv(`clientes-${db.business.slug}`, rows);
  };

  const segs: (Segment | "todos")[] = ["todos", "frecuente", "nuevo", "en-riesgo", "ocasional", "perdido"];

  return (
    <div>
      <PageTitle
        title="Clientes"
        subtitle={`${stats.length} inscritos en tu tarjeta`}
        action={
          <button onClick={exportCsv} className="boton boton-suave h-11 px-4 text-sm">
            <IconDownload size={18} /> <span className="hidden sm:inline">Exportar CSV</span>
          </button>
        }
      />

      <div className="space-y-3 mb-4">
        <label className="flex items-center gap-2 input bg-superficie">
          <IconSearch className="text-tinta-2" size={20} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre o celular"
            className="flex-1 bg-transparent outline-none"
            aria-label="Buscar cliente"
          />
        </label>
        <FilaPestanas etiqueta="Segmentos" className="-mx-4 px-4 pb-3">
          {segs.map((s) => (
            <button
              key={s}
              onClick={() => setSeg(s)}
              aria-pressed={seg === s}
              className="pastilla h-10 px-4 text-sm"
            >
              {s === "todos" ? "Todos" : SEGMENT_LABEL[s]} <span className="opacity-60 tabular">{counts[s] ?? 0}</span>
            </button>
          ))}
        </FilaPestanas>
        <div className="flex flex-wrap gap-2 items-center text-sm">
          <select value={minDays} onChange={(e) => setMinDays(Number(e.target.value))} className="input auto h-10 text-[15px] px-4">
            <option value={0}>Cualquier última visita</option>
            <option value={14}>Más de 14 días sin venir</option>
            <option value={30}>Más de 30 días sin venir</option>
            <option value={60}>Más de 60 días sin venir</option>
          </select>
          <select value={orden} onChange={(e) => setOrden(e.target.value as Orden)} className="input auto h-10 text-[15px] px-4">
            <option value="ultima">Ordenar: última visita</option>
            <option value="visitas">Ordenar: más visitas</option>
            <option value="gasto">Ordenar: más gasto</option>
            <option value="nombre">Ordenar: nombre</option>
          </select>
          {venceOn && (
            <button
              onClick={() => setPorVencer((v) => !v)}
              aria-pressed={porVencer}
              className={`pastilla h-10 px-4 text-sm ${porVencer ? "!bg-alerta !border-alerta !text-white" : ""}`}
            >
              Saldo por vencer
            </button>
          )}
          <span className="text-tinta-2 ml-auto tabular">{list.length} resultados</span>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="tarjeta">
          <Vacio icon={<IconSearch size={24} />} titulo="Ningún cliente coincide" pie="Prueba con otro segmento, otro orden o borra lo que escribiste en la búsqueda." />
        </div>
      ) : (
        <ul className="tarjeta divide-y divide-borde overflow-hidden">
          {list.map((s) => (
            <li key={s.customer.id} className="px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <Link href={`/panel/clientes/${s.customer.id}`} className="flex items-center gap-3 flex-1 min-w-0">
                <Avatar name={s.customer.name} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate">{s.customer.name}</div>
                  <div className="menudo mt-0.5 line-clamp-2">
                    {relDays(s.lastVisit, now)} · {s.totalVisits} visitas
                    {s.avgFrequency ? ` · cada ${s.avgFrequency} días` : ""}
                    {porVencer && s.expiry && (
                      <span className="text-alerta font-semibold">
                        {" "}
                        · vencen {amountText(db.business.loyalty, s.expiry.amount)} en {s.expiry.inDays} días
                      </span>
                    )}
                  </div>
                </div>
                <div className="hidden md:block text-right text-sm w-28">
                  <div className="font-semibold tabular">{mxn(s.totalSpent)}</div>
                  <div className="text-tinta-2 tabular">{s.avgTicket ? `${mxn(s.avgTicket)} ticket` : "—"}</div>
                </div>
                <div className="hidden sm:block w-24 text-right">
                  <SegmentBadge segment={s.segment} />
                </div>
              </Link>
              {(() => {
                // El mismo motivo para los dos botones: el de WhatsApp y el de
                // la tarjeta dicen lo mismo, cada uno por su canal.
                const motivo: ContactReason =
                  porVencer && s.expiry
                    ? "saldo-vence"
                    : s.segment === "en-riesgo" || s.segment === "perdido"
                      ? "te-extranamos"
                      : s.segment === "nuevo"
                        ? "bienvenida"
                        : "otro";
                return (
                  <>
                    <AvisoCartera
                      ids={[s.customer.id]}
                      sugerido={avisoCartera(db.business, motivo, s)}
                      motivo={motivo}
                      compact
                    />
                    <ContactButton stats={s} reason={motivo} compact />
                  </>
                );
              })()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
