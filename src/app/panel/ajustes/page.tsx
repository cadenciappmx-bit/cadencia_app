"use client";

// Ajustes del negocio: todo lo del alta se puede cambiar aquí, más las reglas
// contra trampas, los mensajes y el personal. Los cambios se guardan juntos.

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { GIRO_ORDER, GIROS } from "@/lib/giros";
import { allStats, mxn } from "@/lib/analytics";
import { balanceText, convertBalance, expiryInfo, MECANICA_LABEL, sameEarning } from "@/lib/loyalty";
import type { Business, Giro } from "@/lib/types";
import { PageTitle } from "@/components/panel/bits";
import {
  LoyaltyEditor, MessagesEditor, NumField, RulesEditor, StaffEditor, StepDatos, StepMarca, StepMenu, StepWifi,
} from "@/components/business/editors";
import { SucursalesEditor } from "@/components/business/SucursalesEditor";
import { AccesosEditor } from "@/components/business/AccesosEditor";
import { IconCheck } from "@/components/ui/icons";
import { RemoteStaffEditor } from "@/components/panel/RemoteStaffEditor";
import { StandQR } from "@/components/panel/StandQR";
import { TemaSwitch } from "@/components/panel/TemaSwitch";
import { BorrarCuenta } from "@/components/panel/BorrarCuenta";
import { FilaPestanas } from "@/components/ui/Pestanas";

const TABS = [
  { id: "stand", label: "Tu stand" },
  { id: "programa", label: "Programa" },
  { id: "reglas", label: "Reglas" },
  { id: "negocio", label: "Negocio" },
  { id: "marca", label: "Marca" },
  { id: "pagina", label: "Página" },
  { id: "mensajes", label: "Mensajes" },
  { id: "personal", label: "Personal" },
  { id: "sucursales", label: "Sucursales" },
  { id: "accesos", label: "Accesos" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function AjustesPage() {
  const { db, updateBusiness, changeLoyalty, mode: appMode } = useStore();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const saved = db.business;
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "programa";
    const t = new URLSearchParams(location.search).get("tab");
    return (TABS.some((x) => x.id === t) ? t : "programa") as Tab;
  });
  const [draft, setDraft] = useState<Business>(saved);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [openedAt] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(false);
  const [mode, setMode] = useState<"convertir" | "reiniciar">("convertir");

  // Si cambian de negocio desde el selector, se reinicia el borrador.
  const [draftFor, setDraftFor] = useState(saved.id);
  if (draftFor !== saved.id) {
    setDraftFor(saved.id);
    setDraft(saved);
  }

  const up = (p: Partial<Business>) => setDraft((d) => ({ ...d, ...p }));
  // Las sucursales, el personal y el rol se guardan solos, en sus tablas: no
  // son parte del borrador y no pueden contar como "cambios sin guardar".
  const soloLoDelBorrador = (x: Business) => {
    const { sucursales, staffMembers, staff, rol, miSucursal, ...resto } = x;
    void sucursales; void staffMembers; void staff; void rol; void miSucursal;
    return resto;
  };
  const dirty = JSON.stringify(soloLoDelBorrador(draft)) !== JSON.stringify(soloLoDelBorrador(saved));
  const earningChanged = !sameEarning(saved.loyalty, draft.loyalty);

  const stats = useMemo(() => allStats(db), [db]);
  const avgTicket = useMemo(() => {
    const s = db.visits.filter((v) => v.spent);
    return s.length ? Math.round(s.reduce((a, v) => a + (v.spent ?? 0), 0) / s.length) : 150;
  }, [db.visits]);
  const [ticketRef, setTicketRef] = useState(avgTicket);
  const expiryImpact = useMemo(() => {
    if (!draft.loyalty.vence.activo || earningChanged) return 0;
    return db.customers.filter((c) => expiryInfo(draft, c, db.visits, openedAt).expired > 0).length;
  }, [draft, db.customers, db.visits, earningChanged, openedAt]);
  const withBalance = stats.filter((s) => s.customer.stamps > 0 || (s.customer.saldoCentavos ?? 0) > 0);

  const errors: Record<string, string> = {};
  if (draft.name.trim().length < 2) errors.name = "Escribe el nombre del negocio";
  if (draft.phoneWhatsApp && draft.phoneWhatsApp.length !== 10) errors.phone = "El WhatsApp debe tener 10 dígitos";
  if (draft.blocks.menu && draft.menu.kind === "link" && !/^https?:\/\/.+\..+/.test(draft.menu.url)) errors.menu = "Pega el link completo, empieza con https://";
  if ((draft.loyalty.mecanica === "sellos" || draft.loyalty.mecanica === "paquetes") && !draft.loyalty.unidad.trim())
    errors.unidad = "Escribe cómo se llama cada visita (ej. sello).";
  const hasErrors = Object.keys(errors).length > 0;

  const save = async () => {
    if (hasErrors || saving) return;
    if (earningChanged && withBalance.length > 0 && !confirming) return setConfirming(true);
    const { loyalty, ...rest } = draft;
    setSaving(true);
    setSaveError("");
    try {
      await updateBusiness({ ...rest, slug: saved.slug }); // la dirección de la página nunca cambia
      if (JSON.stringify(loyalty) !== JSON.stringify(saved.loyalty)) {
        await changeLoyalty(
          loyalty,
          earningChanged ? (mode === "reiniciar" ? { mode: "reiniciar" } : { mode: "convertir", ticketRef }) : { mode: "mantener" },
        );
      }
      setSavedAt(Date.now());
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "No se pudo guardar.");
    }
    setSaving(false);
    setConfirming(false);
  };

  return (
    <div className="pb-24">
      <PageTitle title="Ajustes" subtitle={`Todo lo de ${saved.name} se puede cambiar cuando quieras.`} />

      <FilaPestanas etiqueta="Secciones de ajustes" className="-mx-4 px-4 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className="pastilla h-11 px-4 text-[15px]"
          >
            {t.label}
          </button>
        ))}
      </FilaPestanas>

      <div className="mt-6 anim-funde" key={tab}>
        {tab === "stand" && <StandQR />}
        {tab === "programa" && (
          <>
            <p className="cuerpo text-tinta-2 mb-6 max-w-xl">
              Cómo gana y canjea el cliente. Si cambias de mecánica, al guardar te preguntamos qué hacer con lo que ya llevan tus clientes.
            </p>
            <LoyaltyEditor b={draft} up={up} errors={errors} suggested={GIROS[draft.giro].mecanica} expiryImpact={expiryImpact} />
          </>
        )}
        {tab === "reglas" && (
          <>
            <p className="cuerpo text-tinta-2 mb-6 max-w-xl">
              Reglas contra trampas. Se aplican en el escáner a todo el personal, y cada movimiento queda registrado con quién lo hizo.
            </p>
            <RulesEditor b={draft} up={up} />
          </>
        )}
        {tab === "negocio" && (
          <div className="space-y-5">
            <div className="max-w-xl">
              <label htmlFor="aj-giro" className="block font-semibold mb-1.5">
                Giro
              </label>
              <select
                id="aj-giro"
                value={draft.giro}
                onChange={(e) => up({ giro: e.target.value as Giro })}
                className="input"
              >
                {GIRO_ORDER.map((g) => (
                  <option key={g} value={g}>
                    {GIROS[g].label}
                  </option>
                ))}
              </select>
              <p className="text-sm text-tinta-2 mt-1.5">Cambia los textos de la página; tu programa y tus servicios se quedan como están.</p>
            </div>
            <StepDatos b={draft} up={up} errors={errors} />
            <p className="text-sm text-tinta-2 max-w-xl">
              La dirección de tu página no cambia aunque cambies el nombre: <b className="text-tinta">/l/{saved.slug}</b>. Así los stands impresos
              siguen funcionando.
            </p>
            <hr className="border-borde max-w-xl" />
            <TemaSwitch />
          </div>
        )}
        {tab === "marca" && <StepMarca b={draft} up={up} />}
        {tab === "pagina" && (
          <div className="space-y-10">
            <StepMenu b={draft} up={up} errors={errors} />
            <div>
              <h2 className="titulo-bloque mb-4">Wi-Fi</h2>
              <StepWifi b={draft} up={up} />
            </div>
          </div>
        )}
        {tab === "mensajes" && <MessagesEditor b={draft} up={up} />}
        {tab === "personal" && (appMode === "dueno" ? <RemoteStaffEditor /> : <StaffEditor b={draft} up={up} />)}
        {tab === "sucursales" && <SucursalesEditor b={draft} up={up} />}
        {tab === "accesos" && <AccesosEditor />}
      </div>

      {/* Confirmación al cambiar de mecánica */}
      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6" role="dialog" aria-modal="true" aria-label="Cambiar mecánica">
          <button className="velo" aria-label="Cerrar" onClick={() => setConfirming(false)} />
          <div className="hoja relative w-full max-w-lg p-6 max-h-[90dvh] overflow-y-auto">
            <div className="asa sm:hidden" />
            <h2 className="titulo-bloque">
              Cambiar de {MECANICA_LABEL[saved.loyalty.mecanica].toLowerCase()} a {MECANICA_LABEL[draft.loyalty.mecanica].toLowerCase()}
            </h2>
            <p className="text-tinta-2 mt-1">{withBalance.length} clientes tienen saldo. ¿Qué hacemos con lo que llevan?</p>

            <div className="mt-4 space-y-2">
              <ChoiceRow
                selected={mode === "convertir"}
                onClick={() => setMode("convertir")}
                title="Convertir lo que llevan (recomendado)"
                hint="Cada visita acumulada vale lo mismo en la nueva mecánica, según un ticket de referencia."
              />
              <ChoiceRow
                selected={mode === "reiniciar"}
                onClick={() => setMode("reiniciar")}
                title="Empezar todos desde cero"
                hint="Avísales antes: pierden lo que llevaban."
              />
            </div>

            {mode === "convertir" && (
              <div className="mt-4">
                <label htmlFor="aj-ref" className="block text-sm font-semibold mb-1.5">
                  Ticket de referencia <span className="font-normal text-tinta-2">(tu promedio es {mxn(avgTicket)})</span>
                </label>
                <NumField id="aj-ref" value={ticketRef} decimals prefix="$" min={1} onChange={setTicketRef} />
                <ul className="mt-3 tarjeta-honda divide-y divide-borde text-[15px] overflow-hidden">
                  {withBalance.slice(0, 4).map((s) => {
                    const after = convertBalance(saved.loyalty, draft.loyalty, s.customer, ticketRef);
                    return (
                      <li key={s.customer.id} className="px-4 py-2.5 flex flex-wrap gap-x-2">
                        <span className="font-semibold">{s.customer.name.split(" ")[0]}:</span>
                        <span className="text-tinta-2">{balanceText(saved, s.customer)}</span>
                        <span>→ {balanceText(draft, after)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="mt-6 flex gap-2">
              <button onClick={() => setConfirming(false)} className="boton boton-suave h-14 px-5">
                Cancelar
              </button>
              <button onClick={save} className="boton boton-principal flex-1 h-14">
                {mode === "convertir" ? "Convertir y guardar" : "Reiniciar y guardar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Borrar la cuenta. Va al final y fuera de las pestañas, a propósito:
          tiene que poder encontrarse sin saber en cuál sección buscar —Apple
          lo revisa— y al mismo tiempo no estorbar en el camino de nadie. El
          margen de abajo lo libra de la barra de guardar. */}
      <div className="mt-10 mb-28 lg:mb-20">
        <BorrarCuenta />
      </div>

      {/* Barra de guardar */}
      <div className={`${tab === "stand" ? "hidden" : ""} fixed bottom-[86px] lg:bottom-0 inset-x-0 lg:left-64 z-20 barra border-t border-borde`}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-3 flex items-center gap-3">
          <span className="flex-1 text-sm text-tinta-2">
            {saveError ? (
              <span className="text-alerta">No se guardó: {saveError}</span>
            ) : hasErrors ? (
              <span className="text-alerta">Revisa: {Object.values(errors)[0]}</span>
            ) : saving ? (
              "Guardando…"
            ) : dirty ? (
              "Tienes cambios sin guardar."
            ) : savedAt ? (
              <span key={savedAt} className="anim-asoma text-exito font-semibold inline-flex items-center gap-1.5">
                <span className="anim-palomita inline-flex size-5 rounded-full bg-exito text-white items-center justify-center">
                  <IconCheck size={13} />
                </span>
                Guardado
              </span>
            ) : (
              "Sin cambios."
            )}
          </span>
          {dirty && (
            <button onClick={() => setDraft(saved)} className="boton boton-suave h-11 px-4 text-sm">
              Descartar
            </button>
          )}
          <button
            onClick={save}
            disabled={!dirty || hasErrors || saving}
            aria-busy={saving}
            className="boton boton-principal h-11 px-6 text-sm"
          >
            {saving && <span className="rueda" aria-hidden />}
            {saving ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ChoiceRow({ selected, onClick, title, hint }: { selected: boolean; onClick: () => void; title: string; hint: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={`opcion w-full text-left p-4 flex gap-3 ${selected ? "elegida" : ""}`}
    >
      <span className={`size-6 rounded-full border-2 grid place-items-center shrink-0 mt-0.5 ${selected ? "border-noche bg-noche text-white" : "border-borde"}`}>
        {selected && <IconCheck size={14} />}
      </span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-tinta-2">{hint}</span>
      </span>
    </button>
  );
}
