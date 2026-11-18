"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore, type CodeRequest } from "@/lib/store";
import { VerifyCode } from "@/components/local/VerifyCode";
import { expiryRuleText, programPromise } from "@/lib/loyalty";
import { IconBack } from "@/components/ui/icons";

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export default function UnirmePage() {
  const { db, join, requestCode } = useStore();
  const [existing, setExisting] = useState<Extract<CodeRequest, { ok: true }> | null>(null);
  const [codeError, setCodeError] = useState("");
  const router = useRouter();
  const b = db.business;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [touched, setTouched] = useState(false);

  const digits = phone.replace(/\D/g, "");
  const errors = {
    name: name.trim().length < 2 ? "Escribe tu nombre" : "",
    phone: digits.length !== 10 ? "Tu celular debe tener 10 dígitos" : "",
    birthday: !day || !month ? "Elige día y mes" : "",
    privacy: !privacy ? "Necesitamos tu permiso para guardar tu tarjeta" : "",
  };
  const valid = !Object.values(errors).some(Boolean);

  const [sending, setSending] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid || sending) return;
    setSending(true);
    const r = await join({ name, phone: digits, birthday: `${month.padStart(2, "0")}-${day.padStart(2, "0")}` });
    setSending(false);
    if (r.ok) return router.push(`/l/${b.slug}/tarjeta?nuevo=1`);
    if (!("exists" in r)) return setCodeError(r.reason);
    // Ese número ya tiene tarjeta: se verifica con código en vez de crear otra.
    const c = await requestCode(digits);
    if (c.ok) setExisting(c);
    else setCodeError(c.reason);
  };

  const fmtPhone = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 10);
    return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(" ");
  };

  return (
    <div className="px-5 pt-5 pb-4">
      <Link href={`/l/${b.slug}`} className="inline-flex items-center gap-2 text-pizarra h-11 -ml-1 px-1">
        <IconBack size={20} /> {b.name}
      </Link>

      {existing ? (
        <>
          <h1 className="text-[26px] font-bold leading-tight mt-3">Ya tienes tarjeta, {existing.firstName}</h1>
          <p className="text-pizarra mt-1 mb-6">Ese número ya está registrado en {b.name}. Confirma que es tuyo para ver tus sellos.</p>
          <VerifyCode
            phone={digits}
            initial={existing}
            onVerified={() => router.push(`/l/${b.slug}/tarjeta`)}
            onChangePhone={() => setExisting(null)}
          />
        </>
      ) : (
      <>
      <h1 className="text-[26px] font-bold leading-tight mt-3">Tu tarjeta de {b.name}</h1>
      <p className="text-pizarra mt-1">
        {programPromise(b.loyalty)} {expiryRuleText(b.loyalty)}
      </p>
      <Link href={`/l/${b.slug}/entrar`} className="mt-3 inline-flex items-center h-11 font-semibold underline underline-offset-2">
        ¿Ya tienes tarjeta? Entra con tu celular
      </Link>
      {codeError && <p className="text-alerta text-sm mt-2" role="alert">{codeError}</p>}

      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        <Field label="¿Cómo te llamas?" error={touched ? errors.name : ""}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
            placeholder="Tu nombre"
            className="input"
          />
        </Field>

        <Field label="Tu celular" hint="Para encontrar tu tarjeta si cambias de teléfono" error={touched ? errors.phone : ""}>
          <div className="flex items-center input focus-within:outline focus-within:outline-3 focus-within:outline-ambar">
            <span className="text-pizarra pr-2 border-r border-linea mr-3">+52</span>
            <input
              value={fmtPhone(phone)}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="662 123 4567"
              className="flex-1 bg-transparent outline-none tabular"
            />
          </div>
        </Field>

        <Field label="Tu cumpleaños" hint="Te tenemos un regalo ese día" error={touched ? errors.birthday : ""}>
          <div className="grid grid-cols-2 gap-3">
            <select value={day} onChange={(e) => setDay(e.target.value)} className="input" aria-label="Día">
              <option value="">Día</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i} value={String(i + 1)}>
                  {i + 1}
                </option>
              ))}
            </select>
            <select value={month} onChange={(e) => setMonth(e.target.value)} className="input" aria-label="Mes">
              <option value="">Mes</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1)}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </Field>

        <label className="flex gap-3 items-start cursor-pointer select-none">
          <input
            type="checkbox"
            checked={privacy}
            onChange={(e) => setPrivacy(e.target.checked)}
            className="mt-0.5 size-6 accent-[var(--noche)] shrink-0"
          />
          <span className="text-[15px] text-pizarra leading-snug">
            Acepto el{" "}
            <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="underline text-noche">
              aviso de privacidad
            </a>{" "}
            de {b.name} y que me escriban por WhatsApp sobre mi tarjeta.
            {touched && errors.privacy && <span className="block text-alerta mt-1">{errors.privacy}</span>}
          </span>
        </label>

        <button
          type="submit"
          className="w-full h-14 rounded-full bg-noche text-white text-lg font-semibold active:scale-[.98] transition-transform"
        >
          Crear mi tarjeta
        </button>
      </form>
      </>
      )}

    </div>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block font-semibold mb-1.5">{label}</label>
      {children}
      {error ? (
        <p className="text-alerta text-sm mt-1.5">{error}</p>
      ) : hint ? (
        <p className="text-pizarra text-sm mt-1.5">{hint}</p>
      ) : null}
    </div>
  );
}
