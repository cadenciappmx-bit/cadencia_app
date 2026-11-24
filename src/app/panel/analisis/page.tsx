"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { mxn, panelMetrics, porSucursal, SEGMENT_LABEL, staffReport, todayView, WEEKDAYS, type Segment } from "@/lib/analytics";
import { earnLabel, mxnC } from "@/lib/loyalty";
import { PageTitle, Stat } from "@/components/panel/bits";
import { IconDownload } from "@/components/ui/icons";
import { comoArchivo, comoPeriodo, RANGOS, rangoDe, type ClaveRango } from "@/lib/rango";
import { descargarCsv, diaDe, horaDe } from "@/lib/exportar";

const segOrdenFijo: Segment[] = ["frecuente", "nuevo", "ocasional", "en-riesgo", "perdido"];

const TAP_LABEL: Record<string, string> = {
  abrir: "Abrieron la página",
  menu: "Menú",
  servicios: "Servicios",
  wifi: "Wi-Fi",
  unirme: "Inscripción",
  opinar: "Opinar",
  ubicacion: "Ubicación",
  redes: "Instagram",
  agendar: "Agendar",
};

export default function AnalisisPage() {
  const { db } = useStore();
  const now = useMemo(() => new Date(), []);

  // El periodo que se está mirando, y de qué local.
  const [clave, setClave] = useState<ClaveRango>("30");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const rango = useMemo(() => rangoDe(clave, now, desde, hasta), [clave, now, desde, hasta]);

  const sucursales = (db.business.sucursales ?? []).filter((x) => x.activa);
  const esDueno = (db.business.rol ?? "dueno") === "dueno";
  const [suc, setSuc] = useState<string | null>(null);
  const vista = useMemo(() => porSucursal(db, suc), [db, suc]);

  const m = useMemo(() => panelMetrics(vista, now, rango), [vista, now, rango]);
  const t = useMemo(() => todayView(vista, now), [vista, now]);
  const staff = useMemo(() => staffReport(vista, now), [vista, now]);

  // Las visitas del periodo, que son la materia prima de todo lo de arriba.
  const visitas = useMemo(
    () =>
      vista.visits
        .filter((v) => {
          const x = new Date(v.at).getTime();
          return x >= rango.desde.getTime() && x <= rango.hasta.getTime();
        })
        .sort((a, b) => b.at.localeCompare(a.at)),
    [vista.visits, rango],
  );

  const nombreDe = (id: string) => vista.customers.find((c) => c.id === id)?.name ?? "—";
  const sucursalDe = (id?: string) => sucursales.find((x) => x.id === id)?.name ?? "";
  const comoArchivoNombre = (que: string) =>
    `${que}-${db.business.slug}-${comoArchivo(rango.desde)}_a_${comoArchivo(rango.hasta)}`;

  // Dos archivos, no uno: el resumen es para pegar en un mensaje y el detalle
  // es para hacerle tablas dinámicas. Mezclarlos deja un archivo que no
  // sirve para ninguna de las dos cosas.
  const bajarResumen = () =>
    descargarCsv(comoArchivoNombre("resumen"), [
      ["Negocio", db.business.name],
      ["Periodo", comoPeriodo(rango)],
      ["Sucursal", suc ? sucursalDe(suc) : "Todas"],
      [],
      ["Dato", "Valor"],
      ["Inscritos (total)", m.members],
      ["Nuevos en el periodo", m.newMembers30],
      ["Visitas", m.visits30],
      ["Clientes que regresaron", m.returning30],
      ["Premios canjeados", m.redeemed30],
      ["Ticket promedio", m.avgTicket ?? ""],
      ["Calificación promedio", m.avgRating ?? ""],
      ["Hora pico", m.peakHour != null ? `${m.peakHour}:00` : ""],
      ["Día más fuerte", m.peakDay != null ? WEEKDAYS[m.peakDay] : ""],
      ["Abrieron la página", m.opens30],
      ["De abrir a inscribirse (%)", m.conversion30 ?? ""],
      [],
      ["Clientes por segmento", "Cuántos"],
      ...segOrdenFijo.map((x) => [SEGMENT_LABEL[x], m.segments[x]] as (string | number)[]),
      [],
      ["Visitas por día de la semana", "Cuántas"],
      ...[1, 2, 3, 4, 5, 6, 0].map((d) => [WEEKDAYS[d], m.byWeekday[d]] as (string | number)[]),
      [],
      ["Visitas por hora", "Cuántas"],
      ...m.byHour.map((v, h) => [`${h}:00`, v] as (string | number)[]),
      [],
      // El reporte por empleado siempre mira los últimos 30 días, no el
      // periodo elegido: su gracia es comparar contra el ritmo de cada quien.
      ["Quién atendió (últimos 30 días)", "Visitas", "Canjes", "Deshechas", "Promedio al día"],
      ...staff.map((e) => [e.name, e.last30, e.redemptions30, e.undone30, e.avgDaily] as (string | number)[]),
    ]);

  const bajarVisitas = () =>
    descargarCsv(comoArchivoNombre("visitas"), [
      ["Fecha", "Hora", "Cliente", "Atendió", "Sucursal", "Gastó", "Ganó", "Ticket"],
      ...visitas.map((v) => [
        diaDe(v.at),
        horaDe(v.at),
        nombreDe(v.customerId),
        v.staff ?? "",
        sucursalDe(v.sucursalId),
        v.spent ?? "",
        v.packageId ? "sesión de paquete" : earnLabel(db.business.loyalty, v.stamps),
        v.ticket ?? "",
      ]),
    ]);

  // Resumen en lenguaje simple. En v3 lo redacta la IA; por ahora son reglas.
  const lines = useMemo(() => {
    const out: string[] = [];
    out.push(`En este periodo hubo ${m.visits30} visitas y ${m.returning30} clientes regresaron más de una vez.`);
    if (t.missing.length) out.push(`${t.missing.length} clientes frecuentes no vienen desde hace más del doble de lo normal.`);
    const complaints = db.reviews.filter((r) => r.rating < db.business.reviews.threshold && r.comment);
    const espera = complaints.filter((r) => /espera|tard/i.test(r.comment ?? "")).length;
    if (espera >= 2) out.push(`${espera} opiniones mencionan la espera, sobre todo en fin de semana.`);
    if (m.peakDay != null && m.peakHour != null)
      out.push(`Tu momento más fuerte es el ${WEEKDAYS[m.peakDay]} alrededor de las ${m.peakHour}:00.`);
    return out;
  }, [m, t, db.reviews, db.business.reviews.threshold]);


  const maxHour = Math.max(...m.byHour.slice(6, 23), 1);
  const maxDay = Math.max(...m.byWeekday, 1);
  const segOrder = segOrdenFijo;
  const tapEntries = Object.entries(m.taps30).sort((a, b) => b[1] - a[1]);
  const maxTap = Math.max(...tapEntries.map((e) => e[1]), 1);

  return (
    <div>
      <PageTitle
        title="Análisis"
        subtitle={comoPeriodo(rango)}
        action={
          <span className="flex gap-2">
            <button
              onClick={bajarResumen}
              className="h-11 px-4 rounded-full border border-linea bg-white font-semibold text-sm flex items-center gap-2"
            >
              <IconDownload size={18} /> <span className="hidden sm:inline">Resumen</span>
            </button>
            <button
              onClick={bajarVisitas}
              className="h-11 px-4 rounded-full border border-linea bg-white font-semibold text-sm flex items-center gap-2"
            >
              <IconDownload size={18} /> <span className="hidden sm:inline">Visitas</span>
            </button>
          </span>
        }
      />

      <div className="flex lg:flex-wrap gap-2 overflow-x-auto lg:overflow-visible -mx-1 px-1 pb-1 mb-2">
        {RANGOS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setClave(r.id)}
            aria-pressed={clave === r.id}
            className={`h-10 px-4 rounded-full border font-semibold text-sm whitespace-nowrap ${
              clave === r.id ? "bg-noche text-white border-noche" : "bg-white border-linea"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {clave === "personalizado" && (
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} aria-label="Desde" className="input max-w-44" />
          <span className="text-pizarra">a</span>
          <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} aria-label="Hasta" className="input max-w-44" />
        </div>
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

      <section className="rounded-3xl bg-noche text-white p-6 mb-6">
        <div className="text-sm text-white/60 font-semibold uppercase tracking-wider">Resumen</div>
        <ul className="mt-3 space-y-2 text-[17px] leading-snug">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <div className="mt-5 text-sm text-white/60 font-semibold">Sugerencias</div>
        <ul className="mt-2 flex flex-wrap gap-2">
          {t.missing.length > 0 && <Suggest href="/panel/clientes?segmento=en-riesgo">Escribir a {t.missing.length} frecuentes que no han vuelto</Suggest>}
          {t.nearReward.length > 0 && <Suggest href="/panel">Avisar a {t.nearReward.length} que están a un sello</Suggest>}
          {t.openComplaints.length > 0 && <Suggest href="/panel/opiniones">Atender {t.openComplaints.length} quejas pendientes</Suggest>}
        </ul>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Inscritos" value={m.members} hint={`+${m.newMembers30} en el periodo`} />
        <Stat label="Visitas" value={m.visits30} />
        <Stat label="Regresaron" value={m.returning30} hint="2 o más visitas" />
        <Stat label="Premios canjeados" value={m.redeemed30} />
        <Stat label="Ticket promedio" value={m.avgTicket ? mxn(m.avgTicket) : "—"} />
        <Stat label="Calificación" value={m.avgRating ? `${m.avgRating} ★` : "—"} />
        <Stat label="Hora pico" value={m.peakHour != null ? `${m.peakHour}:00` : "—"} />
        <Stat label="Día más fuerte" value={m.peakDay != null ? WEEKDAYS[m.peakDay] : "—"} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mt-4">
        <Card title="Visitas por hora">
          <div className="flex items-end gap-1 h-36" role="img" aria-label="Gráfica de visitas por hora">
            {m.byHour.slice(6, 23).map((v, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                <div
                  className={`w-full rounded-t-md ${i + 6 === m.peakHour ? "bg-ambar" : "bg-noche/80"}`}
                  style={{ height: `${(v / maxHour) * 100}%`, minHeight: v ? 3 : 0 }}
                  title={`${i + 6}:00 · ${v} visitas`}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-between text-xs text-pizarra mt-1.5 tabular">
            <span>6:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>22:00</span>
          </div>
        </Card>

        <Card title="Visitas por día">
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <div key={d} className="flex items-center gap-3 text-sm">
                <span className="w-20 capitalize text-pizarra">{WEEKDAYS[d]}</span>
                <div className="flex-1 h-5 bg-crema rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${d === m.peakDay ? "bg-ambar" : "bg-noche/80"}`} style={{ width: `${(m.byWeekday[d] / maxDay) * 100}%` }} />
                </div>
                <span className="w-8 text-right tabular">{m.byWeekday[d]}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Clientes por segmento">
          <div className="flex h-4 rounded-full overflow-hidden">
            {segOrder.map((s, i) => (
              <div key={s} style={{ width: `${(m.segments[s] / m.members) * 100}%`, opacity: 1 - i * 0.17 }} className="bg-noche first:bg-noche" />
            ))}
          </div>
          <ul className="mt-4 space-y-2 text-[15px]">
            {segOrder.map((s, i) => (
              <li key={s} className="flex items-center gap-3">
                <span className="size-3 rounded-full bg-noche" style={{ opacity: 1 - i * 0.17 }} />
                <span className="flex-1">{SEGMENT_LABEL[s]}</span>
                <span className="tabular font-semibold">{m.segments[s]}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Del stand a la tarjeta">
          {m.opens30 === 0 ? (
            <p className="text-pizarra text-[15px]">
              Aún no hay aperturas registradas. Cada vez que alguien toque el stand o escanee el QR se cuenta aquí.
            </p>
          ) : (
            <>
              <div className="flex items-end gap-3">
                <span className="text-[44px] font-bold tabular leading-none">{m.conversion30}%</span>
                <span className="text-pizarra pb-1.5">se unieron</span>
              </div>
              <p className="text-pizarra text-[15px] mt-2">
                {m.opens30} personas abrieron tu página y {m.newMembers30} crearon su tarjeta.
              </p>
              <div className="mt-4 h-3 rounded-full bg-crema overflow-hidden">
                <div className="h-full rounded-full bg-ambar" style={{ width: `${Math.min(100, m.conversion30 ?? 0)}%` }} />
              </div>
              <p className="text-sm text-pizarra mt-3">
                Si este número es bajo, prueba cambiar qué abre el stand en Ajustes → Página.
              </p>
            </>
          )}
        </Card>

        <Card title="Toques en tu página del local">
          <div className="space-y-2">
            {tapEntries.map(([k, v]) => (
              <div key={k} className="flex items-center gap-3 text-sm">
                <span className="w-24 text-pizarra">{TAP_LABEL[k] ?? k}</span>
                <div className="flex-1 h-5 bg-crema rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-noche/80" style={{ width: `${(v / maxTap) * 100}%` }} />
                </div>
                <span className="w-10 text-right tabular">{v}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <section className="rounded-3xl bg-white border border-linea p-5 mt-4">
        <h2 className="font-semibold">Por empleado</h2>
        <p className="text-sm text-pizarra mt-0.5 mb-4">
          Últimos 30 días. Se marca en alerta si hoy registra más de {db.business.rules.alertaFactor}× su promedio diario.
        </p>
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-[15px] min-w-[560px]">
            <thead>
              <tr className="text-left text-sm text-pizarra">
                <th className="font-semibold pb-2">Empleado</th>
                <th className="font-semibold pb-2 text-right">Hoy</th>
                <th className="font-semibold pb-2 text-right">Promedio/día</th>
                <th className="font-semibold pb-2 text-right">30 días</th>
                <th className="font-semibold pb-2 text-right">Dio</th>
                <th className="font-semibold pb-2 text-right">Canjes</th>
                <th className="font-semibold pb-2 text-right">Deshechos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {staff.map((s) => (
                <tr key={s.name} className={s.flagged ? "bg-[#fbe3dc]" : ""}>
                  <td className="py-2.5 font-semibold">
                    {s.name}
                    {s.flagged && <span className="ml-2 text-xs font-bold text-alerta">Revisar</span>}
                  </td>
                  <td className="py-2.5 text-right tabular">{s.today}</td>
                  <td className="py-2.5 text-right tabular">{s.avgDaily}</td>
                  <td className="py-2.5 text-right tabular">{s.last30}</td>
                  <td className="py-2.5 text-right tabular">
                    {db.business.loyalty.mecanica === "cashback" ? mxnC(s.earned30) : earnLabel(db.business.loyalty, s.earned30)}
                  </td>
                  <td className="py-2.5 text-right tabular">{s.redemptions30}</td>
                  <td className="py-2.5 text-right tabular">{s.undone30}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-white border border-linea p-5">
      <h2 className="font-semibold mb-4">{title}</h2>
      {children}
    </section>
  );
}

function Suggest({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="inline-flex items-center h-10 px-4 rounded-full bg-ambar text-noche font-semibold text-sm">
        {children}
      </Link>
    </li>
  );
}
