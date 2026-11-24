"use client";

// El tablero de cadencia: lo que ve el dueño de la plataforma, no el de un
// local. Quién está dado de alta, desde cuándo, cuánto paga, quién ya pagó
// este mes y quién no. Y de aquí salen los códigos de alta.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { PageTitle } from "@/components/panel/bits";
import { IconCheck } from "@/components/ui/icons";
import { mxnC } from "@/lib/loyalty";
import { relDays } from "@/lib/analytics";
import type { CobroEnPlataforma, NegocioEnPlataforma } from "@/lib/types";

const mes = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
const comoFecha = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "—";

export default function PlataformaPage() {
  const { esAdmin, adminNegocios, adminGuardarNegocio, adminPago, adminNuevoCodigo, adminCodigos, adminAvisoExtra, mode } =
    useStore();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [negocios, setNegocios] = useState<NegocioEnPlataforma[]>([]);
  const [codigo, setCodigo] = useState<{ codigo: string; venceEn: string } | null>(null);
  const [codigos, setCodigos] = useState<Awaited<ReturnType<typeof adminCodigos>>>([]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [ahora] = useState(() => Date.now());

  const recargar = useCallback(async () => {
    setNegocios(await adminNegocios());
    setCodigos(await adminCodigos());
  }, [adminNegocios, adminCodigos]);

  useEffect(() => {
    let vivo = true;
    esAdmin().then((si) => {
      if (!vivo) return;
      setAdmin(si);
      if (si) recargar();
    });
    return () => {
      vivo = false;
    };
  }, [esAdmin, recargar, mode]);

  if (admin === null) return <div className="p-8 text-pizarra">Un momento…</div>;
  if (!admin) {
    return (
      <div className="px-5 pt-8 max-w-md">
        <h1 className="text-xl font-bold">Esta parte no es para tu negocio</h1>
        <p className="text-pizarra mt-2">Es el tablero de cadencia. Si crees que deberías verlo, escríbenos.</p>
        <Link href="/panel" className="mt-6 inline-flex h-12 px-6 items-center rounded-full bg-noche text-white font-semibold">
          Ir a mi panel
        </Link>
      </div>
    );
  }

  const nuevoCodigo = async () => {
    const r = await adminNuevoCodigo();
    if (r.ok) {
      setCodigo({ codigo: r.codigo, venceEn: r.venceEn });
      setCodigos(await adminCodigos());
    } else setAviso(r.reason);
  };

  const guardar = async (n: NegocioEnPlataforma, cambios: Record<string, unknown>) => {
    const r = await adminGuardarNegocio(n.id, cambios);
    if (!r.ok) return setAviso(r.motivo ?? "No se pudo guardar.");
    setAviso("");
    recargar();
  };

  // Para una demostración o un aviso que salió mal: un permiso que salta el
  // freno una sola vez.
  const avisoExtra = async (n: NegocioEnPlataforma) => {
    const r = await adminAvisoExtra(n.id);
    setAviso(r.ok ? `Listo: ${n.nombre} puede mandar un aviso extra (12 horas o hasta que lo use).` : r.motivo ?? "No se pudo.");
  };

  const marcarPagado = async (n: NegocioEnPlataforma) => {
    const r = await adminPago(n.id, mes(new Date(ahora)), n.plan_centavos);
    if (!r.ok) return setAviso(r.motivo ?? "No se pudo anotar el pago.");
    setAviso("");
    recargar();
  };

  const activos = negocios.filter((n) => n.activo);
  const pagaron = activos.filter((n) => n.pagado_este_mes);
  const cobrado = pagaron.reduce((s, n) => s + n.plan_centavos, 0);
  // Lo que se debe, no lo que falta de este mes: un negocio puede deber tres
  // meses, y sumarlo como uno solo es engañarse en el dato que más importa.
  const porCobrar = activos.reduce((s, n) => s + n.debe_centavos, 0);
  const atrasados = negocios.filter((n) => n.vencido);

  return (
    <div className="px-5 pt-5 pb-10 max-w-3xl mx-auto">
      <PageTitle title="Tus negocios" subtitle="Quién está dado de alta, cuánto paga y quién ya pagó este mes." />

      {aviso && <p className="rounded-2xl bg-[#fbe3dc] text-alerta p-3 text-[15px] mb-4">{aviso}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Dato label="Negocios activos" valor={String(activos.length)} />
        <Dato label="Pagaron este mes" valor={`${pagaron.length} de ${activos.length}`} />
        <Dato label="Cobrado" valor={mxnC(cobrado)} />
        <Dato label="Por cobrar" valor={mxnC(porCobrar)} />
      </div>

      {atrasados.length > 0 && (
        <div className="mt-3 rounded-2xl bg-[#fbe3dc] text-alerta p-4 text-[15px]">
          <b>
            {atrasados.length} {atrasados.length === 1 ? "negocio va atrasado" : "negocios van atrasados"}:
          </b>{" "}
          {atrasados
            .map((n) => `${n.nombre} (${n.meses_debiendo} ${n.meses_debiendo === 1 ? "mes" : "meses"}, ${mxnC(n.debe_centavos)})`)
            .join(" · ")}
          .
        </div>
      )}

      {/* Código de alta */}
      <section className="mt-6 rounded-3xl bg-noche text-white p-5">
        <h2 className="font-semibold">Dar de alta un negocio</h2>
        <p className="text-white/70 text-[15px] mt-1">
          Genera un código y dícteselo a quien va a registrarse. Dura 15 minutos y sirve una sola vez.
        </p>
        {codigo ? (
          <div className="mt-4 rounded-2xl bg-white text-noche p-4 text-center">
            <div className="text-4xl font-bold tracking-[.3em] tabular">{codigo.codigo}</div>
            <div className="text-sm text-pizarra mt-1">
              Vence {new Date(codigo.venceEn).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" })} · se usa en
              appcadencia.com/alta
            </div>
            <button onClick={nuevoCodigo} className="mt-3 h-11 px-4 rounded-full border border-linea font-semibold text-sm">
              Generar otro
            </button>
          </div>
        ) : (
          <button onClick={nuevoCodigo} className="mt-4 h-12 px-5 rounded-full bg-ambar text-noche font-semibold">
            Generar código
          </button>
        )}
        {codigos.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-sm">
            {codigos.slice(0, 5).map((c) => (
              <li key={c.codigo} className="flex items-center justify-between gap-3 text-white/70">
                <span className="tabular">{c.codigo}</span>
                <span className="truncate">
                  {c.usado_en ? `usado · ${c.negocio ?? "sin negocio"}` : c.vigente ? "vigente" : "vencido"}
                </span>
                <span className="shrink-0">{relDays(new Date(c.creado_en))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Los negocios */}
      <section className="mt-8">
        <h2 className="font-semibold mb-2">Negocios</h2>
        <ul className="space-y-3">
          {negocios.map((n) => (
            <li key={n.id} className={`rounded-3xl border p-4 bg-white ${n.activo ? "border-linea" : "border-[#fbe3dc] bg-[#fdf6f4]"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-2">
                    {n.nombre}
                    {!n.activo && <span className="text-xs font-semibold rounded-full bg-[#fbe3dc] text-alerta px-2 py-0.5">Desactivado</span>}
                    {n.activo && n.pagado_este_mes && (
                      <span className="text-xs font-semibold rounded-full bg-exito text-white px-2 py-0.5 inline-flex items-center gap-1">
                        <IconCheck size={12} /> Pagó
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-pizarra">
                    /{n.slug} · desde {comoFecha(n.arranque)} · {n.dueno ?? "sin dueño"}
                  </div>
                  <div className="text-sm text-pizarra mt-0.5">
                    {n.clientes} {n.clientes === 1 ? "cliente" : "clientes"} · {n.visitas30} visitas en 30 días ·{" "}
                    {n.ultima_visita ? `última ${relDays(new Date(n.ultima_visita))}` : "sin visitas"}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold tabular">{n.plan_centavos ? mxnC(n.plan_centavos) : "sin precio"}</div>
                  <div className="text-sm text-pizarra">al mes · día {n.cobro_dia}</div>
                  {n.debe_centavos > 0 && (
                    <div className={`text-sm font-semibold mt-1 ${n.vencido ? "text-alerta" : "text-pizarra"}`}>
                      debe {mxnC(n.debe_centavos)}
                      <span className="block font-normal">
                        {n.meses_debiendo} {n.meses_debiendo === 1 ? "mes" : "meses"}
                        {n.debe_desde ? ` · desde el ${comoFecha(n.debe_desde)}` : ""}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mt-3">
                {n.activo && !n.pagado_este_mes && n.plan_centavos > 0 && (
                  <button onClick={() => marcarPagado(n)} className="h-10 px-4 rounded-full bg-noche text-white font-semibold text-sm">
                    Marcar pagado este mes
                  </button>
                )}
                <button
                  onClick={() => setAbierto(abierto === n.id ? null : n.id)}
                  className="h-10 px-4 rounded-full border border-linea font-semibold text-sm"
                >
                  {abierto === n.id ? "Cerrar" : "Cobro y estado"}
                </button>
                <Link href={`/l/${n.slug}`} target="_blank" className="h-10 px-4 rounded-full border border-linea font-semibold text-sm inline-flex items-center">
                  Ver su página
                </Link>
              </div>

              {abierto === n.id && <Detalle n={n} guardar={guardar} extra={avisoExtra} alCambiar={recargar} />}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Dato({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="rounded-2xl bg-white border border-linea p-3">
      <div className="text-xs text-pizarra">{label}</div>
      <div className="text-xl font-bold tabular">{valor}</div>
    </div>
  );
}

function Detalle({
  n,
  guardar,
  extra,
  alCambiar,
}: {
  n: NegocioEnPlataforma;
  guardar: (n: NegocioEnPlataforma, cambios: Record<string, unknown>) => void;
  extra: (n: NegocioEnPlataforma) => void;
  alCambiar: () => void;
}) {
  const [precio, setPrecio] = useState(String(n.plan_centavos / 100));
  const [dia, setDia] = useState(String(n.cobro_dia));
  const [arranque, setArranque] = useState((n.arranque ?? "").slice(0, 10));
  const [notas, setNotas] = useState(n.notas ?? "");

  return (
    <div className="mt-3 border-t border-linea pt-3 grid sm:grid-cols-2 gap-3">
      <label className="block">
        <span className="block text-sm font-semibold mb-1">Cuánto paga al mes</span>
        <div className="flex items-center input">
          <span className="text-pizarra mr-1">$</span>
          <input
            value={precio}
            onChange={(e) => setPrecio(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            className="flex-1 bg-transparent outline-none min-w-0 tabular"
          />
        </div>
      </label>
      <label className="block">
        <span className="block text-sm font-semibold mb-1">Qué día del mes</span>
        <input
          value={dia}
          onChange={(e) => setDia(e.target.value.replace(/\D/g, "").slice(0, 2))}
          inputMode="numeric"
          className="input tabular"
        />
      </label>
      <label className="block">
        <span className="block text-sm font-semibold mb-1">Desde cuándo paga</span>
        <input type="date" value={arranque} onChange={(e) => setArranque(e.target.value)} className="input" />
      </label>
      <label className="block">
        <span className="block text-sm font-semibold mb-1">Notas</span>
        <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Lo que haya que recordar" className="input" />
      </label>

      <div className="sm:col-span-2 flex flex-wrap gap-2">
        <button
          onClick={() =>
            guardar(n, {
              plan_centavos: Math.round((Number(precio) || 0) * 100),
              cobro_dia: Math.min(28, Math.max(1, Number(dia) || 1)),
              arranque: arranque || null,
              notas,
            })
          }
          className="h-11 px-5 rounded-full bg-noche text-white font-semibold"
        >
          Guardar
        </button>
        <button onClick={() => extra(n)} className="h-11 px-5 rounded-full border border-linea font-semibold">
          Permitir un aviso extra
        </button>
        <button
          onClick={() => guardar(n, { activo: !n.activo })}
          className={`h-11 px-5 rounded-full font-semibold border ${n.activo ? "border-alerta text-alerta" : "border-exito text-exito"}`}
        >
          {n.activo ? "Desactivar" : "Reactivar"}
        </button>
      </div>
      {n.activo && (
        <p className="sm:col-span-2 text-sm text-pizarra">
          Al desactivar, la página de sus clientes deja de abrir y sus tarjetas dejan de actualizarse. Su dueño sigue
          entrando a su panel y no se borra nada. Tampoco se le siguen generando cobros.
        </p>
      )}

      <EstadoDeCuenta n={n} alCambiar={alCambiar} />
    </div>
  );
}

/** Mes por mes: lo que se le cobró, cómo quedó y con qué se saldó.
 *
 *  Es el que contesta la llamada incómoda: "yo ya te pagué" / "¿cuál mes?".
 *  Por eso cada renglón guarda el método y, cuando lo haya, el folio. */
function EstadoDeCuenta({ n, alCambiar }: { n: NegocioEnPlataforma; alCambiar: () => void }) {
  const { adminCobros, adminPago, adminPerdonar, adminBorrarPago } = useStore();
  const [cobros, setCobros] = useState<CobroEnPlataforma[]>([]);
  const [ocupado, setOcupado] = useState("");

  const recargar = () => {
    Promise.resolve(adminCobros(n.id))
      .then(setCobros)
      .catch(() => {});
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(recargar, [n.id]);

  const tras = (p: Promise<unknown>) =>
    p.then(() => {
      setOcupado("");
      recargar();
      alCambiar();
    });

  return (
    <section className="sm:col-span-2">
      <h3 className="font-semibold text-[15px] mb-2">Estado de cuenta</h3>
      {cobros.length === 0 ? (
        <p className="text-sm text-pizarra">
          Todavía no hay cobros. Se crean solos en cuanto este negocio tenga precio y fecha de arranque.
        </p>
      ) : (
        <ul className="rounded-2xl border border-linea divide-y divide-linea bg-white">
          {cobros.map((k) => {
            const atrasado = k.estado === "por_cobrar" && new Date(k.vence_en) < new Date();
            return (
              <li key={k.periodo} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold tabular w-28 capitalize">
                  {new Date(k.periodo + "T12:00:00").toLocaleDateString("es-MX", { month: "long", year: "numeric" })}
                </span>
                <span className="tabular">{mxnC(k.monto_centavos)}</span>
                <span
                  className={`text-xs font-semibold rounded-full px-2 py-0.5 ${
                    k.estado === "pagado"
                      ? "bg-exito text-white"
                      : k.estado === "perdonado"
                        ? "bg-crema text-pizarra"
                        : atrasado
                          ? "bg-[#fbe3dc] text-alerta"
                          : "bg-ambar-soft text-noche"
                  }`}
                >
                  {k.estado === "pagado" ? "Pagado" : k.estado === "perdonado" ? "Perdonado" : atrasado ? "Vencido" : "Por cobrar"}
                </span>
                <span className="text-sm text-pizarra flex-1 min-w-0 truncate">
                  {k.estado === "pagado"
                    ? `${k.metodo ?? "sin método"}${k.referencia ? ` · ${k.referencia}` : ""}`
                    : k.estado === "perdonado"
                      ? k.nota || "sin razón anotada"
                      : `vence el ${comoFecha(k.vence_en)}`}
                </span>
                {k.estado === "por_cobrar" ? (
                  <span className="flex gap-2 shrink-0">
                    <button
                      disabled={ocupado === k.periodo}
                      onClick={() => {
                        const metodo = prompt("¿Cómo pagó? (transferencia, efectivo, tarjeta…)", "transferencia");
                        if (metodo === null) return;
                        setOcupado(k.periodo);
                        tras(Promise.resolve(adminPago(n.id, k.periodo, k.monto_centavos, metodo)));
                      }}
                      className="h-9 px-3 rounded-full bg-noche text-white font-semibold text-sm disabled:opacity-50"
                    >
                      Pagó
                    </button>
                    <button
                      disabled={ocupado === k.periodo}
                      onClick={() => {
                        const razon = prompt("¿Por qué se le perdona este mes?", "");
                        if (razon === null) return;
                        setOcupado(k.periodo);
                        tras(Promise.resolve(adminPerdonar(n.id, k.periodo, razon)));
                      }}
                      className="h-9 px-3 rounded-full border border-linea font-semibold text-sm disabled:opacity-50"
                    >
                      Perdonar
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => {
                      if (!confirm("¿Deshacer? Ese mes vuelve a quedar por cobrar.")) return;
                      tras(Promise.resolve(adminBorrarPago(n.id, k.periodo)));
                    }}
                    className="h-9 px-3 rounded-full border border-linea text-pizarra font-semibold text-sm shrink-0"
                  >
                    Deshacer
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
