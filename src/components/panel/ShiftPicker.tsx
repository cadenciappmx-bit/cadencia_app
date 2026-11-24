"use client";

// Turno del personal en el escáner (modo real): elige su nombre y escribe su
// PIN de 4 dígitos una vez. El PIN se queda solo en memoria y el servidor lo
// valida en cada movimiento.

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";

export function ShiftPicker() {
  const { db, pin, startShift, endShift } = useStore();
  const staff = db.business.staffMembers ?? [];
  const [who, setWho] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (pin) {
    return (
      <div className="mb-4 flex items-center gap-3 tarjeta px-4 py-3 text-[15px]">
        <span className="size-2.5 rounded-full bg-exito" aria-hidden />
        <span className="flex-1">
          Atiende <b>{pin.nombre}</b>
        </span>
        <button onClick={endShift} className="h-10 px-3 text-sm font-semibold underline">
          Cambiar
        </button>
      </div>
    );
  }

  if (staff.length === 0) {
    return (
      <div className="tarjeta p-6 text-center">
        <h2 className="titulo-bloque">Agrega a tu personal</h2>
        <p className="text-tinta-2 mt-1">Cada quien tendrá un PIN de 4 dígitos para usar el escáner.</p>
        <Link href="/panel/ajustes?tab=personal" className="boton boton-principal mt-5 h-12 px-6">
          Agregar personal
        </Link>
      </div>
    );
  }

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!who || code.length !== 4) return;
    setBusy(true);
    const r = await startShift(who, code);
    setBusy(false);
    if (!r.ok) {
      setError(r.reason);
      setCode("");
    }
  };

  const name = staff.find((s) => s.id === who)?.name;

  return (
    <div className="tarjeta p-5">
      <h2 className="titulo-bloque">{who ? `Hola, ${name}` : "¿Quién atiende?"}</h2>
      {!who ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {staff.map((s) => (
            <button key={s.id} onClick={() => setWho(s.id)} className="h-14 rounded-2xl border border-borde font-semibold">
              {s.name}
            </button>
          ))}
        </div>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block">
            <span className="block text-sm font-semibold mb-1.5">Tu PIN</span>
            <input
              id="pin"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 4));
                setError("");
              }}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              placeholder="••••"
              className="input text-center text-2xl tracking-[.6em] font-bold"
            />
          </label>
          {error && (
            <p className="text-alerta text-sm anim-sacude" role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={code.length !== 4 || busy} className="boton boton-principal w-full h-14 disabled:opacity-40">
            {busy ? "Verificando…" : "Empezar turno"}
          </button>
          <button
            type="button"
            onClick={() => {
              setWho(null);
              setCode("");
              setError("");
            }}
            className="w-full h-11 text-tinta-2 font-semibold"
          >
            No soy {name}
          </button>
        </form>
      )}
    </div>
  );
}
