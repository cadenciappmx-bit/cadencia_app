"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { avisoCartera, panelMetrics, porSucursal, relDays, staffReport, todayView, type CustomerStats } from "@/lib/analytics";
import { saldoTexto } from "@/lib/giros";
import type { Business, ContactReason } from "@/lib/types";
import { Avatar, PageTitle, Section, SegmentBadge } from "@/components/panel/bits";
import { ContactButton } from "@/components/panel/ContactButton";
import { AvisoCartera } from "@/components/panel/AvisoCartera";
import { IconAlert, IconCake, IconCard, IconChart, IconClock, IconGift, IconSprout, IconUsers } from "@/components/ui/icons";
import { amountText } from "@/lib/loyalty";

export default function HoyPage() {
  const { db, resolveReview, esAdmin, mode } = useStore();
  const [esDeCadencia, setEsDeCadencia] = useState<string | null>(null);
  useEffect(() => {
    if (mode !== "dueno") return;
    let vivo = true;
    esAdmin().then((si) => {
      if (vivo) setEsDeCadencia(si ? "si" : "no");
    });
    return () => {
      vivo = false;
    };
  }, [mode, esAdmin]);
  const admin = mode === "dueno" && esDeCadencia === "si";
  // Una sola marca de tiempo por pintada, para saber si la promo sigue viva.
  const [ahora] = useState(() => Date.now());
  const now = useMemo(() => new Date(), []);
  // Con sucursales, el tablero se puede mirar de un local a la vez. Un
  // encargado no elige: las reglas de la base ya le dieron solo lo suyo.
  const sucursales = (db.business.sucursales ?? []).filter((x) => x.activa);
  const esDueno = (db.business.rol ?? "dueno") === "dueno";
  const [suc, setSuc] = useState<string | null>(null);
  const vista = useMemo(() => porSucursal(db, suc), [db, suc]);
  const t = useMemo(() => todayView(vista, now), [vista, now]);
  const m = useMemo(() => panelMetrics(vista, now), [vista, now]);
  const flagged = useMemo(() => staffReport(vista, now).filter((s) => s.flagged), [vista, now]);

  const fecha = now.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
  const pendientes =
    t.birthdaysToday.length + t.nearReward.length + Math.min(t.missing.length, 5) + t.openComplaints.length + t.packageAlerts.length + t.expiring.length;

  const promo =
    db.business.aviso && new Date(db.business.aviso.hasta).getTime() > ahora ? db.business.aviso.texto : "";

  return (
    <div>
      <PageTitle
        title="Hoy"
        subtitle={`${fecha.charAt(0).toUpperCase() + fecha.slice(1)} · ${pendientes} ${pendientes === 1 ? "persona" : "personas"} a quien atender`}
      />

      {flagged.length > 0 && (
        <Link href="/panel/analisis" className="mb-4 flex items-start gap-3 rounded-2xl bg-[#fbe3dc] text-alerta p-4">
          <IconAlert size={20} className="shrink-0 mt-0.5" />
          <span className="text-[15px]">
            <b>Movimientos inusuales hoy:</b>{" "}
            {flagged.map((s) => `${s.name} lleva ${s.today} (su promedio es ${s.avgDaily})`).join("; ")}. Revisa el detalle en Análisis.
          </span>
        </Link>
      )}

      {esDueno && sucursales.length > 0 && (
        <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1 mb-4">
          {[{ id: null as string | null, name: "Todas" }, ...sucursales].map((x) => (
            <button
              key={x.id ?? "todas"}
              type="button"
              onClick={() => setSuc(x.id)}
              aria-pressed={suc === x.id}
              className={`h-10 px-4 rounded-full border font-semibold text-sm whitespace-nowrap ${
                suc === x.id ? "bg-noche text-white border-noche" : "bg-white border-linea"
              }`}
            >
              {x.name}
            </button>
          ))}
        </div>
      )}

      {/* Pulso rápido */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <Pulse label="Visitas (30 días)" value={m.visits30} />
        <Pulse label="Regresaron" value={m.returning30} />
        <Pulse label="Volvieron por tu mensaje" value={m.returnedThanksToContact} />
      </div>

      {/* El tablero de la plataforma, para llegar a él desde el celular:
          la barra lateral solo existe en pantalla grande. */}
      {admin && (
        <Link href="/plataforma" className="flex items-center gap-3 rounded-3xl bg-white border border-linea p-4 min-h-[64px] mb-4">
          <IconChart size={22} />
          <span className="flex-1">
            <span className="font-semibold block leading-tight">Tablero de cadencia</span>
            <span className="text-pizarra text-sm">Todos los negocios, su cobro y los códigos de alta</span>
          </span>
        </Link>
      )}

      {/* Un aviso por la tarjeta llega al teléfono de todos los que la
          guardaron, sin pedirles nada. Es el canal más barato del negocio. */}
      <Link
        href="/panel/avisos"
        className="flex items-center gap-3 rounded-3xl bg-noche text-white p-4 min-h-[64px] mb-4"
      >
        <IconCard size={22} />
        <span className="flex-1">
          <span className="font-semibold block leading-tight">{promo ? "Tu promoción está en sus tarjetas" : "Avisar por la tarjeta"}</span>
          <span className="text-white/70 text-sm">{promo || "Una promo al teléfono de quien ya la guardó"}</span>
        </span>
      </Link>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="Cumpleaños"
          icon={<IconCake size={20} />}
          count={t.birthdaysToday.length + t.birthdaysWeek.length}
          empty="Nadie cumple años esta semana."
        >
          <ul className="divide-y divide-linea">
            {t.birthdaysToday.map((s) => (
              <Row key={s.customer.id} negocio={db.business} s={s} reason="cumpleanos" detail={<b className="text-ambar">¡Hoy!</b>} />
            ))}
            {t.birthdaysWeek.map((s) => (
              <Row
                negocio={db.business}
                key={s.customer.id}
                s={s}
                reason="cumpleanos"
                detail={`En ${s.inDays} ${s.inDays === 1 ? "día" : "días"}`}
              />
            ))}
          </ul>
        </Section>

        <Section
          title="A una visita de su premio"
          icon={<IconGift size={20} />}
          count={t.nearReward.length}
          empty="Nadie está a un sello del premio."
          accion={
            <AvisoCartera
              ids={t.nearReward.map((x) => x.customer.id)}
              sugerido={avisoCartera(db.business, "cerca-premio")}
              motivo="cerca-premio"
              etiqueta="Avisar a todos"
            />
          }
        >
          <ul className="divide-y divide-linea">
            {t.nearReward.slice(0, 5).map((s) => (
              <Row key={s.customer.id} negocio={db.business} s={s} reason="cerca-premio" detail={`${saldoTexto(db.business, s.customer.stamps, s.customer.saldoCentavos)} · ${relDays(s.lastVisit, now)}`} />
            ))}
          </ul>
        </Section>

        {db.business.loyalty.vence.activo && (
          <Section
            title="Saldos por vencer"
            icon={<IconClock size={20} />}
            count={t.expiring.length}
            empty={`A nadie se le vence su saldo en los próximos ${db.business.loyalty.vence.avisoDias} días.`}
          accion={
            <AvisoCartera
              ids={t.expiring.map((x) => x.customer.id)}
              sugerido={avisoCartera(db.business, "saldo-vence")}
              motivo="saldo-vence"
              etiqueta="Avisar a todos"
            />
          }
            href={t.expiring.length > 5 ? "/panel/clientes?filtro=por-vencer" : undefined}
          >
            <ul className="divide-y divide-linea">
              {t.expiring.slice(0, 5).map((s) => (
                <Row
                  negocio={db.business}
                  key={s.customer.id}
                  s={s}
                  reason="saldo-vence"
                  detail={
                    <span className={s.expiry!.inDays <= 3 ? "text-alerta font-semibold" : ""}>
                      Vencen {amountText(db.business.loyalty, s.expiry!.amount)}{" "}
                      {s.expiry!.inDays === 0 ? "hoy" : s.expiry!.inDays === 1 ? "mañana" : `en ${s.expiry!.inDays} días`}
                    </span>
                  }
                />
              ))}
            </ul>
          </Section>
        )}

        {db.business.packages.length > 0 && (
          <Section
            title="Paquetes por renovar"
            icon={<IconCard size={20} />}
            count={t.packageAlerts.length}
            empty="Ningún paquete por terminarse ni por vencer."
          >
            <ul className="divide-y divide-linea">
              {t.packageAlerts.slice(0, 5).map((a) => (
                <Row
                  negocio={db.business}
                  key={a.pkg.id}
                  s={a.stats}
                  reason={a.reason}
                  pkg={a.pkg}
                  detail={
                    a.reason === "paquete-vence" ? (
                      <span className="text-alerta font-semibold">
                        Vence {a.expiresIn <= 0 ? "hoy" : `en ${a.expiresIn} ${a.expiresIn === 1 ? "día" : "días"}`} · le quedan {a.pkg.remaining}
                      </span>
                    ) : (
                      `${a.pkg.name} · le ${a.pkg.remaining === 1 ? "queda 1 sesión" : `quedan ${a.pkg.remaining}`}`
                    )
                  }
                />
              ))}
            </ul>
          </Section>
        )}

        <Section
          title="Frecuentes que no han vuelto"
          icon={<IconUsers size={20} />}
          count={t.missing.length}
          empty="Todos tus frecuentes siguen viniendo. 👏"
          href={t.missing.length > 5 ? "/panel/clientes?segmento=en-riesgo" : undefined}
          accion={
            <AvisoCartera
              ids={t.missing.map((x) => x.customer.id)}
              sugerido={avisoCartera(db.business, "te-extranamos")}
              motivo="te-extranamos"
              etiqueta="Avisar a todos"
            />
          }
        >
          <ul className="divide-y divide-linea">
            {t.missing.slice(0, 5).map((s) => (
              <Row
                negocio={db.business}
                key={s.customer.id}
                s={s}
                reason="te-extranamos"
                detail={`Venía cada ${s.avgFrequency} días · ${relDays(s.lastVisit, now)}`}
              />
            ))}
          </ul>
        </Section>

        <Section
          title="Nuevos esta semana"
          icon={<IconSprout size={20} />}
          count={t.newThisWeek.length}
          empty="Aún no hay inscritos esta semana. ¿Los stands están a la vista?"
        >
          <ul className="divide-y divide-linea">
            {t.newThisWeek.slice(0, 5).map((s) => (
              <Row key={s.customer.id} negocio={db.business} s={s} reason="bienvenida" detail={`${s.totalVisits} ${s.totalVisits === 1 ? "visita" : "visitas"}`} />
            ))}
          </ul>
        </Section>

        <div className="lg:col-span-2">
          <Section
            title="Quejas sin atender"
            icon={<IconAlert size={20} />}
            count={t.openComplaints.length}
            empty="No hay quejas pendientes."
            href={t.openComplaints.length > 3 ? "/panel/opiniones" : undefined}
          >
            <ul className="divide-y divide-linea">
              {t.openComplaints.slice(0, 3).map((r) => (
                <li key={r.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-ambar tracking-tight" aria-label={`${r.rating} estrellas`}>
                        {"★".repeat(r.rating)}
                        <span className="text-linea">{"★".repeat(5 - r.rating)}</span>
                      </span>
                      <span className="font-semibold truncate">{r.stats?.customer.name ?? "Anónimo"}</span>
                      <span className="text-sm text-pizarra">· {relDays(new Date(r.at), now)}</span>
                    </div>
                    {r.comment && <p className="text-[15px] mt-1">“{r.comment}”</p>}
                  </div>
                  <div className="flex gap-2">
                    {r.stats && <ContactButton stats={r.stats} reason="queja" compact />}
                    <button
                      onClick={() => resolveReview(r.id)}
                      className="h-11 px-4 rounded-full border border-linea font-semibold text-sm"
                    >
                      Marcar atendida
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Pulse({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-white border border-linea p-3 sm:p-4">
      <div className="text-2xl sm:text-3xl font-bold tabular">{value}</div>
      <div className="text-xs sm:text-sm text-pizarra leading-tight mt-0.5">{label}</div>
    </div>
  );
}

function Row({ s, reason, detail, pkg, negocio }: { s: CustomerStats; reason: ContactReason; detail: React.ReactNode; pkg?: import("@/lib/types").CustomerPackage; negocio: Business }) {
  return (
    <li className="px-5 py-3 flex items-center gap-3">
      <Link href={`/panel/clientes/${s.customer.id}`} className="flex items-center gap-3 flex-1 min-w-0">
        <Avatar name={s.customer.name} />
        <div className="min-w-0">
          <div className="font-semibold truncate flex items-center gap-2">
            {s.customer.name}
            <span className="hidden sm:inline">
              <SegmentBadge segment={s.segment} />
            </span>
          </div>
          <div className="text-sm text-pizarra truncate">{detail}</div>
        </div>
      </Link>
      <AvisoCartera
        ids={[s.customer.id]}
        sugerido={avisoCartera(negocio, reason, s)}
        motivo={reason}
        compact
      />
      <ContactButton stats={s} reason={reason} compact pkg={pkg} />
    </li>
  );
}
