"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { customerStats, mxn, relDays } from "@/lib/analytics";
import {
  amountText, balanceText, canRedeem, checkVisit, earnLabel, earnRuleText, goalFor, mxnC, needsAmount, premioPendiente,
  progressFor, unidadPlural,
} from "@/lib/loyalty";
import { PackageCard } from "@/components/loyalty/StampCard";
import { Avatar, PageTitle, SegmentBadge } from "@/components/panel/bits";
import { NumField } from "@/components/business/editors";
import { ShiftPicker } from "@/components/panel/ShiftPicker";
import { EntregarTarjeta } from "@/components/panel/EntregarTarjeta";
import { CameraScanner } from "@/components/panel/CameraScanner";
import { escanearNativo } from "@/lib/nativo";
import { IconCheck, IconGift, IconScan, IconSearch } from "@/components/ui/icons";

type Feedback = { kind: "ok" | "premio" | "error"; text: string } | null;

const parseMoney = (s: string) => {
  const n = Number(s.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

// Escáner web para el personal: escanea el QR de la tarjeta con la cámara
// o busca por código / celular. Aplica las reglas del negocio en cada movimiento.
export default function EscanerPage() {
  const { db, addVisit, redeem, undoVisit, undoRedeem, consumeSession: descontar, sellPackage, deliverCode, changePhone, mode, pin, clientesAlDia } = useStore();
  const b = db.business;
  const L = b.loyalty;
  const R = b.rules;
  const [staff, setStaff] = useState(b.staff[0] ?? "Personal");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [spent, setSpent] = useState("");
  const [ticket, setTicket] = useState("");
  const [useAmount, setUseAmount] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [camera, setCamera] = useState(false);
  const [selling, setSelling] = useState(false);
  // Ayudas del mostrador: entregar un código y corregir el número.
  const [ayuda, setAyuda] = useState<null | "codigo" | "telefono">(null);
  const [codigo, setCodigo] = useState<{ code: string; minutos: number } | null>(null);
  const [telNuevo, setTelNuevo] = useState("");
  const [ayudaErr, setAyudaErr] = useState("");
  const [now, setNow] = useState(() => Date.now());

  // Reloj para que el botón "Deshacer" desaparezca cuando vence la ventana.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const cerrarAyuda = () => {
    setAyuda(null);
    setCodigo(null);
    setTelNuevo("");
    setAyudaErr("");
  };

  const pedirCodigo = async () => {
    if (!selected) return;
    setAyudaErr("");
    const r = await deliverCode(selected.id);
    if (r.ok) setCodigo({ code: r.code, minutos: r.minutos });
    else setAyudaErr(r.reason);
  };

  const guardarTelefono = async () => {
    if (!selected) return;
    setAyudaErr("");
    const r = await changePhone(selected.id, telNuevo);
    if (r.ok) {
      cerrarAyuda();
      setFeedback({ kind: "ok", text: `Listo, el número de ${selected.name.split(" ")[0]} quedó actualizado.` });
    } else setAyudaErr(r.reason);
  };

  const staffOk = mode === "dueno" ? pin?.nombre ?? "" : b.staff.includes(staff) ? staff : b.staff[0] ?? "Personal";
  const selected = db.customers.find((c) => c.id === selectedId) ?? null;
  const stats = useMemo(() => (selected ? customerStats(db, selected) : null), [db, selected]);
  const isCash = L.mecanica === "cashback";
  const isDiscount = L.mecanica === "puntos" && L.canje === "descuento";
  // El premio del camino que ya se ganó y todavía no le entregan.
  const pendiente = selected ? premioPendiente(b, selected) : null;
  const amountRequired = needsAmount(b);

  const matches = useMemo(() => {
    const digits = q.replace(/\D/g, "");
    const text = q.trim().toLowerCase();
    if (!text) return [];
    return db.customers
      .filter(
        (c) =>
          (digits.length >= 3 && (c.code.includes(digits) || c.phone.endsWith(digits) || c.phone.includes(digits))) ||
          (digits.length === 0 && text.length >= 2 && c.name.toLowerCase().includes(text)),
      )
      .slice(0, 6);
  }, [q, db.customers]);

  // Vista previa de lo que ganará, con las reglas aplicadas.
  const preview = useMemo(() => {
    if (!selected) return null;
    const today = new Date().toDateString();
    const todayVisits = db.visits.filter(
      (v) => v.customerId === selected.id && !v.packageId && new Date(v.at).toDateString() === today,
    ).length;
    return checkVisit(b, { spent: parseMoney(spent), ticket }, { todayVisits, visits: db.visits });
  }, [selected, db.visits, b, spent, ticket]);

  const choose = (id: string) => {
    setSelectedId(id);
    setFeedback(null);
    setSpent("");
    setTicket("");
    setUseAmount(null);
    setQ("");
  };

  // El foco automático del buscador es para el mostrador con teclado: el
  // empleado abre el escáner y ya puede teclear el código. En un celular hace
  // lo contrario de lo que quiere: abre el teclado encima de todo —y dentro de
  // la app, además, su barra gris de "Done"— tapando justo el botón de la
  // cámara, que es lo primero que se busca ahí. Así que solo en pantalla ancha.
  const buscador = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) buscador.current?.focus();
  }, []);

  // Abrir la cámara. Dentro de la app se usa el lector del sistema —el mismo
  // de la cámara del teléfono—, que enfoca y lee mucho más rápido que leerlo
  // nosotros por software. En el navegador, y si el lector nativo no está o
  // el dueño le dijo que no a la cámara, se abre el de siempre.
  const abrirCamara = async () => {
    const r = await escanearNativo();
    if (r.disponible) {
      // Cerró sin leer nada: no se le insiste con otra cámara encima.
      if (r.valor) onScanned(r.valor);
      return;
    }
    setCamera(true);
  };

  // La lista de clientes es la de cuando se abrió el panel. Con la pantalla
  // abierta todo el día, quien se inscribe hoy en el stand no está en ella:
  // antes de decir que un código no existe, se le pregunta a la base.
  const [consultando, setConsultando] = useState(false);
  const onScanned = async (raw: string) => {
    const code = (raw.split(":").pop() ?? raw).trim();
    setCamera(false);
    setFeedback(null);
    let c = db.customers.find((x) => x.code === code);
    if (!c) {
      setConsultando(true);
      try {
        c = (await clientesAlDia()).find((x) => x.code === code);
      } catch {
        return setFeedback({ kind: "error", text: "No pudimos consultar. Revisa el internet y vuelve a escanear." });
      } finally {
        setConsultando(false);
      }
    }
    if (c) choose(c.id);
    else setFeedback({ kind: "error", text: `Esa tarjeta no es de un cliente de ${b.name}.` });
  };

  // Lo mismo al teclear: si nadie coincide, se busca en la base una vez.
  const sinNadie = q.trim().length >= 3 && matches.length === 0;
  const consultado = useRef("");
  useEffect(() => {
    if (!sinNadie || mode !== "dueno" || consultado.current === q) return;
    const t = setTimeout(() => {
      consultado.current = q;
      setConsultando(true);
      clientesAlDia().catch(() => {}).finally(() => setConsultando(false));
    }, 500);
    return () => clearTimeout(t);
  }, [sinNadie, q, mode, clientesAlDia]);

  // Al volver a la pantalla después de un rato, la lista se pone al día sola.
  useEffect(() => {
    if (mode !== "dueno") return;
    let ultima = Date.now();
    const alVolver = () => {
      if (document.visibilityState !== "visible" || Date.now() - ultima < 60_000) return;
      ultima = Date.now();
      clientesAlDia().catch(() => {});
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [mode, clientesAlDia]);

  const register = async () => {
    if (!selected) return;
    const r = await addVisit(selected.id, { spent: parseMoney(spent), ticket, staff: staffOk });
    if (!r.ok) return setFeedback({ kind: "error", text: r.reason });
    const what = isCash ? `${mxnC(r.earn)} de saldo` : earnLabel(L, r.earn);
    setFeedback({
      kind: r.canRedeem && !canRedeem(b, selected) ? "premio" : "ok",
      text:
        r.canRedeem && !canRedeem(b, selected)
          ? `+${what}. ¡${selected.name.split(" ")[0]} ya puede canjear!`
          : `+${what}${r.capped ? " (tope por visita)" : ""} · ahora tiene ${balanceText(b, r.balance)}`,
    });
    setSpent("");
    setTicket("");
  };

  const doRedeem = async () => {
    if (!selected) return;
    const r = await redeem(selected.id, { amount: useAmount ?? undefined, staff: staffOk });
    if (!r.ok) return setFeedback({ kind: "error", text: r.reason });
    setFeedback({ kind: "premio", text: `Listo: ${r.redemption.reward}` });
    setUseAmount(null);
  };

  // Un premio del camino ("a la tercera, un descuento"): se entrega y se marca,
  // pero no le quita sellos, así que su tarjeta sigue avanzando.
  const darPremio = async (en: number) => {
    if (!selected) return;
    const r = await redeem(selected.id, { premio: en, staff: staffOk });
    if (!r.ok) return setFeedback({ kind: "error", text: r.reason });
    setFeedback({ kind: "premio", text: `Listo: ${r.redemption.reward}. Sus ${unidadPlural(L.unidad)} se quedan.` });
  };

  const session = async (cpId: string, name: string) => {
    const r = await descontar(cpId, staffOk);
    if (!r.ok) setFeedback({ kind: "error", text: r.reason });
    else
      setFeedback({
        kind: "ok",
        text: `Sesión descontada de “${name}” · ${r.remaining === 0 ? "paquete terminado" : r.remaining === 1 ? "le queda 1" : `le quedan ${r.remaining}`}`,
      });
  };

  const sell = async (packageId: string) => {
    if (!selected) return;
    const cp = await sellPackage(selected.id, packageId);
    if (cp) setFeedback({ kind: "ok", text: `Paquete “${cp.name}” activado: ${cp.total} sesiones` });
    setSelling(false);
  };

  // Movimientos de hoy en este negocio (para deshacer errores): visitas y canjes
  // en una sola lista, porque en el mostrador son lo mismo, un movimiento.
  const recent = useMemo(() => {
    const hoy = new Date().toDateString();
    const visitas = db.allVisits
      .filter((v) => new Date(v.at).toDateString() === hoy)
      .map((v) => ({
        clase: "visita" as const, id: v.id, at: v.at, customerId: v.customerId, staff: v.staff,
        undoneAt: v.undoneAt, undoneBy: v.undoneBy,
        que: v.packageId ? "sesión de paquete" : isCash ? `+${mxnC(v.stamps)}` : `+${earnLabel(L, v.stamps)}`,
        detalle: [v.spent ? mxn(v.spent) : "", v.ticket ? `ticket ${v.ticket}` : ""].filter(Boolean).join(" · "),
      }));
    const canjes = db.redemptions
      .filter((r) => r.tipo !== "vencimiento" && new Date(r.at).toDateString() === hoy)
      .map((r) => ({
        clase: "canje" as const, id: r.id, at: r.at, customerId: r.customerId, staff: r.staff ?? "",
        undoneAt: r.undoneAt, undoneBy: r.undoneBy,
        que: `canjeó ${r.reward}`,
        detalle: "",
      }));
    return [...visitas, ...canjes]
      .sort((x, y) => y.at.localeCompare(x.at))
      .slice(0, 8)
      .map((m) => ({ m, c: db.customers.find((c) => c.id === m.customerId) }));
  }, [db.allVisits, db.redemptions, db.customers, isCash, L]);

  const actionLabel = isCash ? "Guardar cashback" : L.mecanica === "puntos" ? "Sumar puntos" : L.unidad === "sello" ? "Sumar sello" : `Sumar ${L.unidad}`;
  const maxUse = selected ? (isCash ? selected.saldoCentavos : selected.stamps) : 0;
  const minUse = isCash ? L.minSaldoUsoCentavos : L.minPuntosCanje;
  const use = Math.min(maxUse, Math.max(minUse, useAmount ?? maxUse));

  return (
    <div className="max-w-xl">
      <PageTitle title="Escáner" subtitle={`${earnRuleText(L).replace(/^./, (c) => c.toUpperCase())}.`} />

      {mode === "dueno" && <ShiftPicker />}
      {mode === "dueno" && !pin ? null : (
      <>
      {mode !== "dueno" && (
      <div className="flex items-center gap-2 mb-4 text-sm flex-wrap">
        <span className="text-tinta-2">Atiende:</span>
        {b.staff.map((s) => (
          <button
            key={s}
            onClick={() => setStaff(s)}
            aria-pressed={staffOk === s}
            className="pastilla h-9 px-3.5 text-sm"
          >
            {s}
          </button>
        ))}
      </div>
      )}

      {!selected && (
        <div className="space-y-3">
          <button
            onClick={abrirCamara}
            className="boton boton-principal w-full h-16 text-lg !rounded-[var(--r-tarjeta)]"
          >
            <IconScan /> Escanear con la cámara
          </button>

          {camera && <CameraScanner onResult={onScanned} onClose={() => setCamera(false)} />}

          <div className="text-center text-sm text-tinta-2 py-1">o búscalo</div>
          <label className="flex items-center gap-2 input bg-superficie">
            <IconSearch className="text-tinta-2" size={20} />
            <input
              ref={buscador}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Código, últimos 4 del celular o nombre"
              className="flex-1 bg-transparent outline-none"
              aria-label="Buscar cliente"
            />
          </label>
          {matches.length > 0 && (
            <ul className="tarjeta divide-y divide-borde overflow-hidden">
              {matches.map((c) => (
                <li key={c.id}>
                  <button onClick={() => choose(c.id)} className="w-full px-4 py-3 flex items-center gap-3 text-left min-h-[60px]">
                    <Avatar name={c.name} size={40} />
                    <span className="flex-1">
                      <span className="block font-semibold">{c.name}</span>
                      <span className="block text-sm text-tinta-2 tabular">
                        ···· {c.phone.slice(-4)} · {balanceText(b, c)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {consultando && <p className="text-tinta-2 text-center py-4" role="status">Buscando…</p>}
          {!consultando && q.trim().length >= 2 && matches.length === 0 && (
            <p className="text-tinta-2 text-center py-4">Sin coincidencias. Pídele que se inscriba tocando el stand.</p>
          )}
          {feedback?.kind === "error" && <p className="text-alerta text-center">{feedback.text}</p>}
        </div>
      )}

      {selected && stats && (
        <div className="tarjeta p-5 anim-sube">
          <div className="flex items-center gap-3">
            <Avatar name={selected.name} size={52} />
            <div className="flex-1 min-w-0">
              <div className="titulo-bloque truncate">{selected.name}</div>
              <div className="text-sm text-tinta-2">
                {stats.totalVisits} visitas · última {relDays(stats.lastVisit)}
              </div>
            </div>
            <SegmentBadge segment={stats.segment} />
          </div>

          {/* Saldo y barra que se llena */}
          <div className="mt-5">
            <div className="flex justify-between text-sm mb-1.5">
              <span className="font-semibold">
                {isCash ? "Saldo" : L.mecanica === "puntos" ? "Puntos" : unidadPlural(L.unidad).replace(/^./, (c) => c.toUpperCase())}
              </span>
              <span className="tabular font-semibold">{balanceText(b, selected)}</span>
            </div>
            {goalFor(L) > 0 && (
              <div className="h-3 rounded-full bg-superficie-2 overflow-hidden">
                <div className="h-full rounded-full bg-ambar transition-[width] duration-500" style={{ width: `${progressFor(b, selected) * 100}%` }} />
              </div>
            )}
            {stats.expiry && L.vence.activo && stats.expiry.inDays <= L.vence.avisoDias && (
              <p className="text-sm text-alerta font-semibold mt-2">
                Se le vencen {amountText(L, stats.expiry.amount)} {stats.expiry.inDays === 0 ? "hoy" : `en ${stats.expiry.inDays} días`}
                {L.vence.modo === "inactividad" ? "; esta visita los renueva." : ". Recuérdale usarlos."}
              </p>
            )}
            {(isCash || isDiscount) && goalFor(L) > 0 && !canRedeem(b, selected) && (
              <p className="text-xs text-tinta-2 mt-1">
                Se puede usar desde {isCash ? mxnC(L.minSaldoUsoCentavos) : `${L.minPuntosCanje} puntos`}.
              </p>
            )}
          </div>

          {stats.packages.length > 0 && (
            <div className="mt-5 space-y-2">
              {stats.packages.map((p) => (
                <div key={p.id} className="space-y-2">
                  <PackageCard pkg={p} accent={b.brand.primary} />
                  <button
                    onClick={() => session(p.id, p.name)}
                    className="boton boton-principal w-full h-14"
                  >
                    Descontar 1 sesión
                  </button>
                </div>
              ))}
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`mt-4 rounded-[var(--r-tarjeta)] p-4 font-semibold flex items-center gap-2 anim-sube ${
                feedback.kind === "premio" ? "bg-ambar text-noche" : feedback.kind === "ok" ? "bg-exito text-white" : "nota nota-alerta"
              }`}
            >
              {feedback.kind === "premio" ? <IconGift /> : feedback.kind === "ok" ? <IconCheck /> : null} {feedback.text}
            </div>
          )}

          {/* Premio del camino: va antes del canje porque es lo que se le debe
              en esta visita, aunque todavía no complete su tarjeta. */}
          {pendiente && (
            <div className="mt-5 rounded-2xl bg-ambar-soft p-4 space-y-3">
              <div className="font-semibold">
                Se ganó un premio en el camino: {pendiente.que}
              </div>
              <div className="text-[15px] text-tinta-2">
                Es por llegar a {pendiente.en} {pendiente.en === 1 ? L.unidad : unidadPlural(L.unidad)}. No gasta sus{" "}
                {unidadPlural(L.unidad)}: su tarjeta sigue igual.
              </div>
              <button
                onClick={() => darPremio(pendiente.en)}
                disabled={!staffOk}
                className="boton boton-principal w-full h-12 disabled:opacity-40"
              >
                Entregar {pendiente.que}
              </button>
            </div>
          )}

          {/* Canje */}
          {canRedeem(b, selected) && (
            <div className="mt-5 rounded-2xl bg-ambar-soft p-4 space-y-3">
              {isCash || isDiscount ? (
                <>
                  <div className="font-semibold">{isCash ? "Usar saldo en esta compra" : "Usar puntos como descuento"}</div>
                  <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                    {isCash ? (
                      <NumField
                        ariaLabel="Saldo a usar"
                        value={use / 100}
                        decimals
                        prefix="$"
                        onChange={(n) => setUseAmount(Math.round(n * 100))}
                      />
                    ) : (
                      <NumField ariaLabel="Puntos a usar" value={use} suffix="puntos" onChange={(n) => setUseAmount(Math.round(n))} />
                    )}
                    <button onClick={() => setUseAmount(null)} className="h-11 px-3 text-sm font-semibold underline">
                      Todo
                    </button>
                  </div>
                  <button onClick={doRedeem} className="boton boton-principal w-full h-14">
                    {isCash ? `Descontar ${mxnC(use)}` : `Aplicar ${mxnC(use * L.valorPuntoCentavos)} de descuento`}
                  </button>
                </>
              ) : (
                <button onClick={doRedeem} className="boton boton-ambar w-full h-14 text-lg anim-brillo">
                  <IconGift /> Entregar premio: {L.reward}
                </button>
              )}
            </div>
          )}

          {/* Registrar la visita o compra */}
          <div className="mt-5 space-y-3">
            {(amountRequired || L.mecanica === "sellos" || L.mecanica === "paquetes") && (
              <label className="block">
                <span className="text-sm font-semibold">
                  ¿Cuánto gastó?{" "}
                  <span className="text-tinta-2 font-normal">
                    {amountRequired ? (R.montoMinimo > 0 ? `(mínimo $${R.montoMinimo})` : "") : "(opcional)"}
                  </span>
                </span>
                <div className="mt-1.5 flex items-center input min-w-0">
                  <span className="text-tinta-2 mr-2">$</span>
                  <input
                    id="esc-spent"
                    value={spent}
                    onChange={(e) => setSpent(e.target.value)}
                    inputMode="decimal"
                    placeholder="0"
                    className="flex-1 bg-transparent outline-none tabular"
                  />
                  <span className="text-tinta-2">MXN</span>
                </div>
              </label>
            )}
            {R.ticket !== "no" && (
              <label className="block">
                <span className="text-sm font-semibold">
                  Número de ticket <span className="text-tinta-2 font-normal">{R.ticket === "obligatorio" ? "(obligatorio)" : "(opcional)"}</span>
                </span>
                <input id="esc-ticket" value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="Ej. 004512" className="input mt-1.5" />
              </label>
            )}
            {preview?.ok && (spent || !amountRequired) && (
              <p className="text-sm">
                Ganará <b>{isCash ? `${mxnC(preview.earn)} de saldo` : earnLabel(L, preview.earn)}</b>
                {preview.capped && <span className="text-tinta-2"> (tope por visita)</span>}
              </p>
            )}
            <button
              onClick={register}
              className={`boton w-full h-16 text-lg !font-bold ${
                stats.packages.length ? "border-2 border-tinta text-tinta" : "boton-principal"
              }`}
            >
              {actionLabel}
            </button>
          </div>

          {b.packages.length > 0 &&
            (selling ? (
              <div className="tarjeta-honda mt-4 p-3.5 space-y-2">
                <div className="text-sm font-semibold px-1">¿Qué paquete compró?</div>
                {b.packages.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => sell(p.id)}
                    className="w-full min-h-14 tarjeta px-4 py-2 flex items-center gap-3 text-left"
                  >
                    <span className="flex-1">
                      <span className="block font-semibold">{p.name}</span>
                      <span className="block text-sm text-tinta-2">Vigencia {p.validDays} días</span>
                    </span>
                    <span className="font-semibold tabular">{mxn(p.price)}</span>
                  </button>
                ))}
                <button onClick={() => setSelling(false)} className="w-full h-11 text-tinta-2 font-semibold">
                  Cancelar
                </button>
              </div>
            ) : (
              <button onClick={() => setSelling(true)} className="boton boton-suave mt-3 w-full h-12">
                Vender paquete
              </button>
            ))}

          {/* Ayudas del mostrador */}
          {ayuda === null ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {/* El camino normal: un QR que el cliente escanea. El código de
                  seis dígitos de al lado es el respaldo, para un teléfono que
                  no puede leerlo. */}
              <EntregarTarjeta clienteId={selected.id} nombre={selected.name.split(" ")[0]} />
              <button onClick={() => setAyuda("codigo")} className="boton boton-suave flex-1 min-w-[150px] h-12 text-[15px]">
                Dictarle un código
              </button>
              <button onClick={() => setAyuda("telefono")} className="boton boton-suave flex-1 min-w-[150px] h-12 text-[15px]">
                Cambió de número
              </button>
            </div>
          ) : (
            <div className="tarjeta-honda mt-3 p-4">
              {ayuda === "codigo" ? (
                codigo ? (
                  <>
                    <p className="text-sm text-tinta-2">Dile este código a {selected.name.split(" ")[0]}:</p>
                    <p className="text-[40px] font-bold tabular tracking-[.18em] text-center my-2">{codigo.code}</p>
                    <p className="text-sm text-tinta-2">
                      En su celular: abre la página del local, toca <b>¿Perdiste tu tarjeta?</b>, escribe su celular y
                      este código. Sirve {codigo.minutos} minutos.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">¿Su teléfono no pudo leer el código?</p>
                    <p className="text-sm text-tinta-2 mt-1">
                      Le damos un código de una sola vez. Sus sellos no se pierden: están aquí, no en su teléfono.
                    </p>
                    <button onClick={pedirCodigo} className="boton boton-principal mt-3 w-full h-12">
                      Darle un código
                    </button>
                  </>
                )
              ) : (
                <>
                  <p className="font-semibold">Su número nuevo</p>
                  <p className="text-sm text-tinta-2 mt-1">
                    Hoy termina en {selected.phone.slice(-4)}. Al cambiarlo, su sesión anterior deja de servir y queda
                    registrado que lo hiciste tú.
                  </p>
                  <input
                    value={telNuevo}
                    onChange={(e) => setTelNuevo(e.target.value)}
                    inputMode="numeric"
                    placeholder="662 123 4567"
                    className="input mt-3 tabular"
                    aria-label="Celular nuevo"
                  />
                  <button onClick={guardarTelefono} className="boton boton-principal mt-3 w-full h-12">
                    Guardar el número
                  </button>
                </>
              )}
              {ayudaErr && <p className="text-alerta text-sm mt-2">{ayudaErr}</p>}
              <button onClick={cerrarAyuda} className="mt-1 w-full h-11 text-tinta-2 font-semibold">
                {codigo ? "Listo" : "Cancelar"}
              </button>
            </div>
          )}

          <button
            onClick={() => {
              setSelectedId(null);
              setFeedback(null);
              setSelling(false);
              cerrarAyuda();
            }}
            className="mt-2 w-full h-12 text-tinta-2 font-semibold"
          >
            Siguiente cliente
          </button>
        </div>
      )}

      {/* Movimientos de hoy: deshacer dentro de la ventana permitida */}
      {recent.length > 0 && (
        <section className="mt-8">
          <h2 className="titulo-seccion mb-2">Movimientos de hoy</h2>
          <ul className="tarjeta divide-y divide-borde overflow-hidden">
            {recent.map(({ m, c }) => {
              const mins = (now - new Date(m.at).getTime()) / 60000;
              const canUndo = !m.undoneAt && mins <= R.deshacerMinutos;
              return (
                <li key={m.id} className={`px-4 py-3 flex items-center gap-3 ${m.undoneAt ? "opacity-50" : ""}`}>
                  <div className="flex-1 min-w-0 text-[15px]">
                    <div className="font-semibold truncate">
                      {c?.name ?? "Cliente"} <span className="font-normal text-tinta-2">· {m.que}</span>
                    </div>
                    <div className="text-sm text-tinta-2">
                      {new Date(m.at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                      {m.staff ? ` · ${m.staff}` : ""}
                      {m.detalle ? ` · ${m.detalle}` : ""}
                      {m.undoneAt && ` · deshecho por ${m.undoneBy}`}
                    </div>
                  </div>
                  {canUndo && (
                    <button
                      onClick={async () => {
                        const r = m.clase === "canje" ? await undoRedeem(m.id, staffOk) : await undoVisit(m.id, staffOk);
                        setFeedback(
                          r.ok
                            ? { kind: "ok", text: m.clase === "canje" ? "Canje deshecho, le devolvimos su saldo." : "Movimiento deshecho." }
                            : { kind: "error", text: r.reason },
                        );
                      }}
                      className="boton boton-suave h-10 px-3 text-sm shrink-0"
                    >
                      Deshacer
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-tinta-2 mt-2">Se puede deshacer en los primeros {R.deshacerMinutos} minutos. Todo queda registrado.</p>
        </section>
      )}
      </>
      )}
    </div>
  );
}
