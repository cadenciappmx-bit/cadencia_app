"use client";

import { useEffect, useState } from "react";
import { useStore, type CodeRequest } from "@/lib/store";
import type { Customer } from "@/lib/types";

// Paso de verificación: el cliente escribe el código que le llegó a su celular.
// En el prototipo el código se muestra en pantalla como "código de prueba".
export function VerifyCode({
  phone,
  initial,
  onVerified,
  onChangePhone,
}: {
  phone: string;
  initial: Extract<CodeRequest, { ok: true }>;
  onVerified: (c: Customer) => void;
  onChangePhone: () => void;
}) {
  const { verifyCode, requestCode } = useStore();
  const [req, setReq] = useState(initial);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [wait, setWait] = useState(30);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (code.length !== 6) return setError("El código tiene 6 dígitos.");
    const r = await verifyCode(phone, code);
    if (!r.ok) {
      setError(r.reason);
      setCode("");
      return;
    }
    onVerified(r.customer);
  };

  const resend = async () => {
    const r = await requestCode(phone);
    if (!r.ok) return setError(r.reason);
    setReq(r);
    setError("");
    setCode("");
    setWait(30);
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-[17px]">
        Te enviamos un código de 6 dígitos a <b className="tabular whitespace-nowrap">{req.masked}</b>.
      </p>

      {req.demoCode && (
        <div className="rounded-2xl border-2 border-dashed border-ambar bg-ambar-soft p-3 text-[15px]" role="note">
          <b>Código de prueba: <span className="tabular tracking-[.2em]">{req.demoCode}</span></b>
          <span className="block text-sm text-pizarra mt-0.5">En la versión real llega por SMS o WhatsApp y no se muestra aquí.</span>
        </div>
      )}

      <label className="block">
        <span className="block font-semibold mb-1.5">Código</span>
        <input
          id="otp"
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            setError("");
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          placeholder="••••••"
          aria-invalid={!!error}
          className="input text-center text-2xl tracking-[.5em] font-bold tabular"
        />
        {error && <p className="text-alerta text-sm mt-1.5" role="alert">{error}</p>}
      </label>

      <button type="submit" className="w-full h-14 rounded-full bg-noche text-white text-lg font-semibold">
        Entrar a mi tarjeta
      </button>

      <div className="flex justify-between text-sm">
        <button type="button" onClick={onChangePhone} className="underline text-pizarra h-11">
          Cambiar número
        </button>
        <button type="button" onClick={resend} disabled={wait > 0} className="underline h-11 disabled:no-underline disabled:text-pizarra">
          {wait > 0 ? `Reenviar en ${wait} s` : "Reenviar código"}
        </button>
      </div>
      <p className="text-xs text-pizarra">Por seguridad, el código vence en 10 minutos y se bloquea tras 5 intentos.</p>
    </form>
  );
}
