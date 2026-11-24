"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { allStats, relDays } from "@/lib/analytics";
import { PageTitle, Stat } from "@/components/panel/bits";
import { ContactButton } from "@/components/panel/ContactButton";

type Filtro = "pendientes" | "privadas" | "google" | "todas";

export default function OpinionesPage() {
  const { db, resolveReview, updateBusiness } = useStore();
  const [filtro, setFiltro] = useState<Filtro>("pendientes");
  const b = db.business;
  const now = useMemo(() => new Date(), []);
  const stats = useMemo(() => new Map(allStats(db, now).map((s) => [s.customer.id, s])), [db, now]);

  const reviews = [...db.reviews].sort((a, z) => z.at.localeCompare(a.at));
  const isPrivate = (r: (typeof reviews)[number]) => !r.sentToGoogle;
  const list = reviews.filter((r) =>
    filtro === "pendientes"
      ? isPrivate(r) && !r.resolvedAt
      : filtro === "privadas"
        ? isPrivate(r)
        : filtro === "google"
          ? r.sentToGoogle
          : true,
  );

  const avg = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : "—";
  const toGoogle = reviews.filter((r) => r.sentToGoogle).length;
  const pend = reviews.filter((r) => isPrivate(r) && !r.resolvedAt).length;

  const tabs: { id: Filtro; label: string; n: number }[] = [
    { id: "pendientes", label: "Sin atender", n: pend },
    { id: "privadas", label: "Privadas", n: reviews.filter(isPrivate).length },
    { id: "google", label: "Invitadas a Google", n: toGoogle },
    { id: "todas", label: "Todas", n: reviews.length },
  ];

  return (
    <div>
      <PageTitle title="Opiniones" subtitle="Las buenas se invitan a Google; las malas te llegan solo a ti." />

      <div className="grid grid-cols-3 gap-3 mb-6">
        <Stat label="Promedio" value={<>{avg}<span className="text-tinta-2 text-2xl"> ★</span></>} />
        <Stat label="Invitadas a Google" value={toGoogle} />
        <Stat label="Sin atender" value={pend} />
      </div>

      <div className="flex gap-2 overflow-x-auto sin-barra -mx-4 px-4 pb-3 mb-4">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setFiltro(t.id)}
            aria-pressed={filtro === t.id}
            className="pastilla h-10 px-4 text-sm"
          >
            {t.label} <span className="opacity-60 tabular">{t.n}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="tarjeta p-10 text-center text-tinta-2">
          {filtro === "pendientes" ? "Todo atendido. 👏" : "Sin opiniones aquí."}
        </div>
      ) : (
        <ul className="tarjeta divide-y divide-borde overflow-hidden">
          {list.map((r) => {
            const s = r.customerId ? stats.get(r.customerId) : undefined;
            return (
              <li key={r.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-tinta" aria-label={`${r.rating} estrellas`}>
                      {"★".repeat(r.rating)}
                      <span className="estrella-vacia">{"★".repeat(5 - r.rating)}</span>
                    </span>
                    <span className="font-semibold">{s?.customer.name ?? "Anónimo"}</span>
                    <span className="text-sm text-tinta-2">· {relDays(new Date(r.at), now)}</span>
                    {r.sentToGoogle ? (
                      <span className="text-xs rounded-full bg-superficie-2 px-2 py-0.5 text-tinta-2">Invitado a Google</span>
                    ) : r.resolvedAt ? (
                      <span className="text-xs rounded-full bg-exito/10 text-exito px-2 py-0.5 font-semibold">Atendida</span>
                    ) : (
                      <span className="text-xs rounded-full bg-alerta-soft text-alerta px-2 py-0.5 font-semibold">Sin atender</span>
                    )}
                  </div>
                  {r.comment && <p className="text-[15px] mt-1">“{r.comment}”</p>}
                  {s && (
                    <p className="text-sm text-tinta-2 mt-1">
                      {s.totalVisits} visitas · última {relDays(s.lastVisit, now)}
                    </p>
                  )}
                </div>
                {isPrivate(r) && !r.resolvedAt && (
                  <div className="flex gap-2">
                    {s && <ContactButton stats={s} reason="queja" compact />}
                    <button onClick={() => resolveReview(r.id)} className="boton boton-suave h-11 px-4 text-sm">
                      Marcar atendida
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <section className="mt-6 tarjeta p-5">
        <h2 className="titulo-seccion">Ajustes</h2>
        <label className="mt-4 flex items-center justify-between gap-4">
          <span>
            <span className="block">Invitar a Google desde</span>
            <span className="block text-sm text-tinta-2">Calificaciones menores llegan solo a ti.</span>
          </span>
          <select
            value={b.reviews.threshold}
            onChange={(e) => updateBusiness({ reviews: { ...b.reviews, threshold: Number(e.target.value) } })}
            className="h-11 rounded-full border border-borde bg-superficie px-3"
          >
            <option value={3}>3 estrellas</option>
            <option value={4}>4 estrellas</option>
            <option value={5}>5 estrellas</option>
          </select>
        </label>
        <label className="mt-4 flex items-center justify-between gap-4 cursor-pointer">
          <span>
            <span className="block">Pedir reseña en Google a todos</span>
            <span className="block text-sm text-tinta-2">
              Google prohíbe pedir reseñas solo a clientes contentos; activa esto si prefieres no correr ese riesgo.
            </span>
          </span>
          <input
            type="checkbox"
            checked={b.reviews.askEveryoneForGoogle}
            onChange={(e) => updateBusiness({ reviews: { ...b.reviews, askEveryoneForGoogle: e.target.checked } })}
            className="size-7 accent-[var(--noche)] shrink-0"
          />
        </label>
      </section>
    </div>
  );
}
