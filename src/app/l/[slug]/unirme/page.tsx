"use client";

// El registro: la primera pantalla que ve un cliente del local.
//
// Aquí no se navega a ningún lado. Quien llega viene del stand o de un enlace
// que le pasaron, con el teléfono en la mano y treinta segundos de paciencia:
// cualquier salida —volver al local, "¿ya tienes tarjeta?"— es una puerta para
// perderlo. Y la de entrar con su celular sobra, porque si ese número ya tiene
// tarjeta este mismo formulario se da cuenta y lo lleva por su código.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore, type CodeRequest } from "@/lib/store";
import { TelefonoInput } from "@/components/ui/TelefonoInput";
import { LADA_POR_OMISION, telCompleto } from "@/lib/telefono";
import { VerifyCode } from "@/components/local/VerifyCode";
import { expiryRuleText, programPromise } from "@/lib/loyalty";
import { PasePreview } from "@/components/loyalty/PasePreview";
import { LogoMark } from "@/components/brand/Logo";

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export default function UnirmePage() {
  const { db, join, requestCode } = useStore();
  const [existing, setExisting] = useState<Extract<CodeRequest, { ok: true }> | null>(null);
  const [codeError, setCodeError] = useState("");
  const router = useRouter();
  const b = db.business;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [lada, setLada] = useState(b.lada || LADA_POR_OMISION);
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [touched, setTouched] = useState(false);

  const digits = phone.replace(/\D/g, "");
  const completo = telCompleto(lada, digits);
  const errors = {
    name: name.trim().length < 2 ? "Escribe tu nombre" : "",
    phone: lada === "52" ? (digits.length !== 10 ? "Tu celular debe tener 10 dígitos" : "") : digits.length < 6 ? "Escribe tu número completo" : "",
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
    const r = await join({ name, phone: completo, birthday: `${month.padStart(2, "0")}-${day.padStart(2, "0")}` });
    setSending(false);
    if (r.ok) return router.push(`/l/${b.slug}/tarjeta?nuevo=1`);
    if (!("exists" in r)) return setCodeError(r.reason);
    // Ese número ya tiene tarjeta: se verifica con código en vez de crear otra.
    const c = await requestCode(digits);
    if (c.ok) setExisting(c);
    else setCodeError(c.reason);
  };

  return (
    <div className="px-4 pt-4 pb-6">
      <Portada />

      <div className="anim-aparece rounded-[28px] bg-white p-5 shadow-[0_24px_50px_-28px_rgba(0,0,0,.55)]">
        {existing ? (
          <>
            <h1 className="text-[26px] font-bold leading-tight">Ya tienes tarjeta, {existing.firstName}</h1>
            <p className="text-pizarra mt-1 mb-6">Ese número ya está registrado en {b.name}. Confirma que es tuyo para ver tus sellos.</p>
            <VerifyCode
              phone={completo}
              initial={existing}
              onVerified={() => router.push(`/l/${b.slug}/tarjeta`)}
              onChangePhone={() => setExisting(null)}
            />
          </>
        ) : (
          <>
            <h1 className="text-[26px] font-bold leading-tight">Tu tarjeta de {b.name}</h1>
            <p className="text-pizarra mt-1">
              {programPromise(b.loyalty)} {expiryRuleText(b.loyalty)}
            </p>
            {codeError && (
              <p className="text-alerta text-sm mt-2" role="alert">
                {codeError}
              </p>
            )}

            <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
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
                <TelefonoInput lada={lada} numero={phone} onLada={setLada} onNumero={setPhone} />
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
                disabled={sending}
                className="anim-destello relative overflow-hidden w-full h-14 rounded-full bg-noche text-white text-lg font-semibold active:scale-[.98] transition-transform disabled:opacity-60"
              >
                {sending ? "Un momento…" : "Obtener mi tarjeta"}
              </button>
            </form>
          </>
        )}
      </div>

      {!existing && <Muestra />}
    </div>
  );
}

/** La tarjeta que va a recibir, con el premio de este local y su diseño.
 *  Es la misma maqueta que ve el dueño al configurar: lo que se promete aquí
 *  es exactamente lo que va a aparecer en su cartera. */
function Muestra() {
  const { db } = useStore();
  const b = db.business;
  return (
    <section className="mt-7 text-center">
      <p className="text-white/70 text-sm">Así se va a ver en tu celular</p>
      <div className="anim-flota mt-3 flex justify-center">
        <div className="anim-destello relative overflow-hidden rounded-[18px]">
          <PasePreview b={b} titular="Tu nombre" />
        </div>
      </div>
      <p className="text-white font-semibold mt-4 text-[15px] px-4">{programPromise(b.loyalty)}</p>
    </section>
  );
}

/** La entrada: la marca un instante y, enseguida, el registro. Se va sola con
 *  la animación —sin estado ni temporizadores— para que no quede nunca
 *  tapando la pantalla si algo sale mal. */
function Portada() {
  return (
    <div
      aria-hidden
      className="anim-portada pointer-events-none fixed inset-0 z-50 grid place-items-center bg-noche"
    >
      <span className="anim-portada-marca flex flex-col items-center gap-3 text-white">
        <LogoMark size={64} />
        <span className="text-xl font-bold tracking-tight">cadencia</span>
      </span>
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
