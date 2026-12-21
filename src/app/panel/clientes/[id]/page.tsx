"use client";

import Link from "next/link";
import { use, useMemo } from "react";
import { useStore } from "@/lib/store";
import { telMostrar } from "@/lib/telefono";
import { avisoCartera, customerStats, daysBetween, isNearReward, mxn, relDays } from "@/lib/analytics";
import { saldoTexto } from "@/lib/giros";
import { amountText } from "@/lib/loyalty";
import { PackageCard } from "@/components/loyalty/StampCard";
import { useState } from "react";
import { Avatar, SegmentBadge } from "@/components/panel/bits";
import { ContactButton } from "@/components/panel/ContactButton";
import { AvisoCartera } from "@/components/panel/AvisoCartera";
import { EntregarTarjeta } from "@/components/panel/EntregarTarjeta";
import { FechasDelCliente } from "@/components/panel/FechasDelCliente";
import { BorrarCliente } from "@/components/panel/BorrarCliente";
import { IconBack } from "@/components/ui/icons";

const REASON_LABEL: Record<string, string> = {
  cumpleanos: "cumpleaños",
  "te-extranamos": "te echamos de menos",
  "cerca-premio": "cerca del premio",
  bienvenida: "bienvenida",
  queja: "respuesta a queja",
  "paquete-bajo": "paquete por terminarse",
  "paquete-vence": "paquete por vencer",
  "saldo-vence": "saldo por vencer",
  otro: "mensaje",
};

export default function ClientePage({ params }: PageProps<"/panel/clientes/[id]">) {
  const { id } = use(params);
  const { db, sellPackage } = useStore();
  const [selling, setSelling] = useState(false);
  const now = useMemo(() => new Date(), []);
  const c = db.customers.find((x) => x.id === id);
  const s = useMemo(() => (c ? customerStats(db, c, now) : null), [db, c, now]);

  if (!c || !s) {
    return (
      <div className="text-center py-16">
        <p className="text-tinta-2">No encontramos a este cliente.</p>
        <Link href="/panel/clientes" className="underline font-semibold mt-3 inline-block">
          Volver a clientes
        </Link>
      </div>
    );
  }

  const [mm, dd] = c.birthday.split("-").map(Number);
  const bday = new Date(2000, mm - 1, dd).toLocaleDateString("es-MX", { day: "numeric", month: "long" });
  const contacts = db.contacts.filter((x) => x.customerId === c.id).sort((a, b) => b.at.localeCompare(a.at));
  const redemptions = db.redemptions.filter((x) => x.customerId === c.id);
  const allPackages = db.packages.filter((p) => p.customerId === c.id).sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt));
  const reason = s.segment === "en-riesgo" || s.segment === "perdido" ? "te-extranamos" : isNearReward(db.business, s.customer) ? "cerca-premio" : "otro";

  return (
    <div>
      <Link href="/panel/clientes" className="inline-flex items-center gap-2 text-tinta-2 h-11 -ml-1 px-1 mb-2">
        <IconBack size={20} /> Clientes
      </Link>

      <div className="tarjeta p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
        <Avatar name={c.name} size={64} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold">{c.name}</h1>
            <SegmentBadge segment={s.segment} />
          </div>
          <div className="text-tinta-2 mt-1 text-[15px]">
            {telMostrar(c.phone)} · Cumpleaños {bday} · Desde{" "}
            {new Date(c.joinedAt).toLocaleDateString("es-MX", { month: "short", year: "numeric" })}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <AvisoCartera
            ids={[c.id]}
            sugerido={avisoCartera(db.business, reason, s)}
            motivo={reason}
            etiqueta="Por la tarjeta"
          />
          <EntregarTarjeta clienteId={c.id} nombre={c.name.split(" ")[0]} compact />
          <ContactButton stats={s} reason={reason} />
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
        <Mini label="Última visita" value={relDays(s.lastVisit, now)} />
        <Mini label="Visitas" value={String(s.totalVisits)} sub={s.avgFrequency ? `cada ${s.avgFrequency} días` : "aún sin patrón"} />
        <Mini label="Total gastado" value={mxn(s.totalSpent)} sub={s.avgTicket ? `${mxn(s.avgTicket)} por visita` : undefined} />
        <Mini
          label={db.business.loyalty.mecanica === "puntos" ? "Puntos" : "Tarjeta"}
          value={saldoTexto(db.business, c.stamps, c.saldoCentavos)}
          sub={`${redemptions.length} ${redemptions.length === 1 ? "premio canjeado" : "premios canjeados"}`}
        />
      </div>

      {s.expiry && db.business.loyalty.vence.activo && (
        <p
          className={`mt-4 rounded-2xl p-4 text-[15px] ${
            s.expiry.inDays <= db.business.loyalty.vence.avisoDias ? "bg-alerta-soft text-alerta" : "bg-superficie border border-borde"
          }`}
        >
          Vencen {amountText(db.business.loyalty, s.expiry.amount)} el{" "}
          {new Date(s.expiry.at).toLocaleDateString("es-MX", { day: "numeric", month: "long" })} (en {s.expiry.inDays} días).
        </p>
      )}

      {s.daysSince > s.missAfter && (
        <p className="mt-4 rounded-2xl bg-alerta-soft text-alerta p-4 text-[15px]">
          Normalmente viene cada {s.avgFrequency ?? db.business.missDays} días y lleva {s.daysSince} sin venir.
        </p>
      )}

      {db.business.packages.length > 0 && (
        <section className="tarjeta p-5 mt-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="titulo-seccion">Paquetes</h2>
            {!selling && (
              <button onClick={() => setSelling(true)} className="boton boton-suave h-10 px-4 text-sm">
                Vender paquete
              </button>
            )}
          </div>
          {selling && (
            <div className="mb-3 grid sm:grid-cols-2 gap-2">
              {db.business.packages.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    sellPackage(c.id, p.id);
                    setSelling(false);
                  }}
                  className="rounded-2xl border border-borde bg-superficie-2 px-4 py-3 text-left"
                >
                  <span className="block font-semibold">{p.name}</span>
                  <span className="block text-sm text-tinta-2">
                    {mxn(p.price)} · vigencia {p.validDays} días
                  </span>
                </button>
              ))}
              <button onClick={() => setSelling(false)} className="h-11 text-tinta-2 font-semibold">
                Cancelar
              </button>
            </div>
          )}
          {allPackages.length === 0 ? (
            <p className="text-tinta-2 text-[15px]">No tiene paquetes.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {allPackages.map((p) => (
                <PackageCard key={p.id} pkg={p} accent={db.business.brand.primary} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Solo aparece si el negocio prendió el bloque; si no, devuelve null. */}
      <div className="mt-4">
        <FechasDelCliente clienteId={s.customer.id} nombre={s.customer.name} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mt-4">
        <section className="tarjeta p-5">
          <h2 className="titulo-seccion mb-3">Historial de visitas</h2>
          {s.visits.length === 0 ? (
            <p className="text-tinta-2">Sin visitas aún.</p>
          ) : (
            <ul className="divide-y divide-borde text-[15px]">
              {[...s.visits].reverse().slice(0, 12).map((v) => (
                <li key={v.id} className="py-2.5 flex justify-between gap-3">
                  <span>
                    {new Date(v.at).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" })}{" "}
                    <span className="text-tinta-2">
                      {new Date(v.at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </span>
                  <span className="text-tinta-2 tabular">
                    {v.packageId ? "Sesión de paquete" : v.spent ? mxn(v.spent) : "—"} · {v.staff}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <section className="tarjeta p-5">
            <h2 className="titulo-seccion mb-3">Contactos</h2>
            {contacts.length === 0 ? (
              <p className="text-tinta-2 text-[15px]">Aún no le has escrito.</p>
            ) : (
              <ul className="space-y-2 text-[15px]">
                {contacts.map((ct) => {
                  const back = s.visits.find((v) => v.at > ct.at);
                  return (
                    <li key={ct.id} className="tarjeta-honda p-3.5">
                      Mensaje enviado el{" "}
                      {new Date(ct.at).toLocaleDateString("es-MX", { day: "numeric", month: "short" })} por {ct.by} (
                      {ct.channel === "whatsapp" ? "WhatsApp" : "tarjeta"}, {REASON_LABEL[ct.reason]})
                      {back && (
                        <span className="block text-exito font-semibold mt-1">
                          Volvió {daysBetween(new Date(ct.at), new Date(back.at))} días después del mensaje
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="tarjeta p-5">
            <h2 className="titulo-seccion mb-3">Opiniones</h2>
            {s.reviews.length === 0 ? (
              <p className="text-tinta-2 text-[15px]">Sin opiniones.</p>
            ) : (
              <ul className="space-y-2 text-[15px]">
                {s.reviews.map((r) => (
                  <li key={r.id}>
                    <span className="text-tinta">{"★".repeat(r.rating)}</span>
                    <span className="estrella-vacia">{"★".repeat(5 - r.rating)}</span>{" "}
                    <span className="text-tinta-2">{relDays(new Date(r.at), now)}</span>
                    {r.comment && <p>“{r.comment}”</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Hasta abajo y discreto: se busca cuando se necesita, no se encuentra
          sin querer. Solo lo ve el dueño. */}
      <div className="mt-8 pt-4 border-t border-borde flex justify-end">
        <BorrarCliente clienteId={s.customer.id} nombre={s.customer.name} />
      </div>
    </div>
  );
}

function Mini({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="tarjeta p-4">
      <div className="text-sm text-tinta-2">{label}</div>
      <div className="text-xl font-bold tabular mt-0.5">{value}</div>
      {sub && <div className="text-sm text-tinta-2">{sub}</div>}
    </div>
  );
}
