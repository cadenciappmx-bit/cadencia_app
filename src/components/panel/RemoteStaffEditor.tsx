"use client";

// Personal en modo real: cada empleado tiene un PIN de 4 dígitos que se guarda
// cifrado en el servidor. Los cambios se aplican al momento (no esperan a "Guardar").

import { useState } from "react";
import { useStore } from "@/lib/store";
import { IconTrash } from "@/components/ui/icons";

export function RemoteStaffEditor() {
  const { db, addStaff, changeStaffPin, removeStaff } = useStore();
  const staff = db.business.staffMembers ?? [];
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [newPin, setNewPin] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const run = async (fn: () => Promise<{ ok: boolean; reason?: string }>, okText: string) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: (r as { reason: string }).reason });
    return r.ok;
  };

  return (
    <div className="space-y-4 max-w-xl">
      <p className="text-tinta-2 text-[15px]">
        Cada quien usa su PIN en el escáner al empezar su turno. Todo lo que registra queda a su nombre. Tras 5 intentos fallidos el PIN se
        bloquea 10 minutos.
      </p>

      {msg && (
        <p className={`anim-asoma rounded-[var(--r-tarjeta)] p-3.5 cuerpo font-semibold ${msg.ok ? "bg-exito/10 text-exito" : "nota nota-alerta"}`} role="status">
          {msg.text}
        </p>
      )}

      {staff.length > 0 && (
        <ul className="tarjeta divide-y divide-borde">
          {staff.map((s) => (
            <li key={s.id} className="px-4 py-3">
              <div className="flex items-center gap-3 min-h-11">
                <span className="flex-1 font-semibold">{s.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(editing === s.id ? null : s.id);
                    setNewPin("");
                  }}
                  className="boton boton-suave h-10 px-3 text-sm"
                >
                  Cambiar PIN
                </button>
                {confirmRemove === s.id ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await run(() => removeStaff(s.id), `${s.name} ya no puede usar el escáner.`);
                      setConfirmRemove(null);
                    }}
                    className="h-10 px-3 rounded-full bg-alerta text-white text-sm font-semibold"
                  >
                    Sí, dar de baja
                  </button>
                ) : (
                  <button type="button" onClick={() => setConfirmRemove(s.id)} className="size-10 grid place-items-center text-tinta-2" aria-label={`Dar de baja a ${s.name}`}>
                    <IconTrash size={20} />
                  </button>
                )}
              </div>
              {editing === s.id && (
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await run(() => changeStaffPin(s.id, s.name, newPin), `PIN de ${s.name} actualizado.`)) setEditing(null);
                  }}
                >
                  <input
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    inputMode="numeric"
                    type="password"
                    autoComplete="new-password"
                    placeholder="PIN nuevo"
                    aria-label={`PIN nuevo de ${s.name}`}
                    className="input"
                  />
                  <button type="submit" disabled={newPin.length !== 4 || busy} className="boton boton-principal h-14 px-5 shrink-0">
                    Guardar
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => addStaff(name.trim(), pin), `${name.trim()} ya puede usar el escáner con su PIN.`)) {
            setName("");
            setPin("");
          }
        }}
        className="tarjeta p-4 space-y-3"
      >
        <div className="font-semibold">Agregar empleado</div>
        <div className="grid grid-cols-[1fr_120px] gap-2">
          <input id="st-nombre" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" aria-label="Nombre" className="input" />
          <input
            id="st-pin"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            type="password"
            autoComplete="new-password"
            placeholder="PIN"
            aria-label="PIN de 4 dígitos"
            className="input text-center tracking-[.4em]"
          />
        </div>
        <button type="submit" disabled={!name.trim() || pin.length !== 4 || busy} className="boton boton-principal w-full h-12 disabled:opacity-40">
          Agregar
        </button>
      </form>
    </div>
  );
}
