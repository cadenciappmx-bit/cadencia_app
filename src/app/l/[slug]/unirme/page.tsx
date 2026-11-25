"use client";

// El registro: la primera pantalla que ve un cliente del local.
//
// Aquí no se navega a ningún lado. Quien llega viene del stand o de un enlace
// que le pasaron, con el teléfono en la mano y treinta segundos de paciencia:
// cualquier salida —volver al local, "¿ya tienes tarjeta?"— es una puerta para
// perderlo. Y la de entrar con su celular sobra, porque si ese número ya tiene
// tarjeta este mismo formulario se da cuenta y lo lleva por su código.
//
// El recuadro blanco guarda solo el formulario. El nombre del local y la
// promesa van afuera, sobre el color de cadencia, que es donde se leen.

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { TelefonoInput } from "@/components/ui/TelefonoInput";
import { LADA_POR_OMISION, telCompleto } from "@/lib/telefono";
import { expiryRuleText, programPromise } from "@/lib/loyalty";
import { PasePreview } from "@/components/loyalty/PasePreview";
import Link from "next/link";
import { LogoMark } from "@/components/brand/Logo";
import { IconBack } from "@/components/ui/icons";
import { textos, useIdioma } from "@/lib/idioma";

export default function UnirmePage() {
  const { db, join } = useStore();
  const [idioma, setIdioma] = useIdioma();
  const t = textos(idioma);
  // Ese número ya tiene tarjeta aquí. No se verifica desde la página: la
  // tarjeta se la devuelven en el mostrador. Antes esto pedía un código, y
  // como el código salía en pantalla, era la misma puerta abierta que
  // "¿Ya tienes tarjeta?".
  const [yaTiene, setYaTiene] = useState(false);
  const [codeError, setCodeError] = useState("");
  const router = useRouter();
  // De qué stand vino. Cada sucursal tiene el suyo, y así sabemos cuál trae
  // gente; sin esto, quien se inscribe y no vuelve se queda sin local para
  // siempre, que es justo el que querrías recuperar.
  const deStand = useSearchParams().get("s") ?? undefined;
  const b = db.business;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [lada, setLada] = useState(b.lada || LADA_POR_OMISION);
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [touched, setTouched] = useState(false);

  // El stand de este local, ¿abre su página o manda directo aquí?
  const hayPagina = (b.standAbre ?? "pagina") === "pagina";

  const digits = phone.replace(/\D/g, "");
  const completo = telCompleto(lada, digits);
  const errors = {
    name: name.trim().length < 2 ? t.errNombre : "",
    phone: lada === "52" ? (digits.length !== 10 ? t.errTel10 : "") : digits.length < 6 ? t.errTel : "",
    birthday: !day || !month ? t.errCumple : "",
    privacy: !privacy ? t.errAviso : "",
  };
  const valid = !Object.values(errors).some(Boolean);

  const [sending, setSending] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid || sending) return;
    setSending(true);
    const r = await join({
      name,
      phone: completo,
      birthday: `${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
      sucursal: deStand,
    });
    setSending(false);
    if (r.ok) return router.push(`/l/${b.slug}/tarjeta?nuevo=1`);
    if (!("exists" in r)) return setCodeError(r.reason);
    setYaTiene(true);
  };

  return (
    <div className="px-4 pt-4 pb-6 text-white">
      <div className="flex items-center justify-between gap-3">
        {/* Arriba a la izquierda va el camino de vuelta cuando lo hay. Si el
            stand manda directo aquí, no hay a dónde volver y en su lugar va
            la marca: una flecha a una página que el cliente nunca vio se lee
            como un botón de administrador. */}
        {hayPagina ? (
          <Link href={`/l/${b.slug}`} className="inline-flex items-center gap-2 h-11 -ml-1 px-1 min-w-0 text-white/85 font-semibold">
            <IconBack size={20} />
            <span className="truncate">{b.name}</span>
          </Link>
        ) : (
          <LogoMark size={26} />
        )}
        <div className="flex items-center rounded-full border border-white/25 p-0.5 text-sm font-semibold">
          {(["es", "en"] as const).map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => setIdioma(x)}
              aria-pressed={idioma === x}
              className={`h-10 px-3.5 rounded-full transition-colors ${idioma === x ? "bg-white text-noche" : "text-white/70 hover:text-white"}`}
            >
              {x === "es" ? "ES" : "EN"}
            </button>
          ))}
        </div>
      </div>

      <header className="anim-aparece mt-5 mb-4">
        {/* El nombre del local, salvo cuando ya va arriba en la vuelta: dos
            veces la misma palabra en cuatro centímetros no ayuda a nadie. */}
        {!hayPagina && <p className="text-[13px] uppercase tracking-[.16em] text-white/60">{b.name}</p>}
        <h1 className="text-[32px] font-bold leading-[1.1] mt-1">{t.obten}</h1>
        <p className="text-white/80 mt-2 text-[17px] leading-snug">
          {programPromise(b.loyalty, idioma)} {expiryRuleText(b.loyalty, idioma)}
        </p>
      </header>

      <div className="anim-aparece rounded-[var(--r-bloque)] bg-white text-noche p-5 shadow-[0_2px_6px_rgba(0,0,0,.14),0_28px_56px_-28px_rgba(0,0,0,.55)]">
        {yaTiene ? (
          <>
            <h2 className="text-[22px] font-bold leading-tight">Ya tienes tarjeta aquí</h2>
            <p className="text-tinta-2 mt-1">
              Ese número ya está registrado en {b.name}, con todos tus sellos. Para volver a tenerla en este
              teléfono, pídesela a quien te atienda: te enseña un código en su pantalla, lo escaneas y listo.
            </p>
            <button
              type="button"
              onClick={() => setYaTiene(false)}
              className="boton boton-suave h-12 w-full mt-6"
            >
              Usar otro número
            </button>
          </>
        ) : (
          <>
            <p className="text-tinta-2 text-[15px]">{t.llena}</p>
            {codeError && (
              <p className="text-alerta text-sm mt-2 anim-sacude" role="alert">
                {codeError}
              </p>
            )}

            <form onSubmit={submit} className="mt-4 space-y-5" noValidate>
              <Field label={t.nombre} error={touched ? errors.name : ""}>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="given-name"
                  placeholder={t.nombrePista}
                  className="input"
                />
              </Field>

              <Field label={t.celular} hint={t.celularPista} error={touched ? errors.phone : ""}>
                <TelefonoInput lada={lada} numero={phone} onLada={setLada} onNumero={setPhone} />
              </Field>

              <Field label={t.cumple} hint={t.cumplePista} error={touched ? errors.birthday : ""}>
                <div className="grid grid-cols-2 gap-3">
                  <select value={day} onChange={(e) => setDay(e.target.value)} className="input" aria-label={t.dia}>
                    <option value="">{t.dia}</option>
                    {Array.from({ length: 31 }, (_, i) => (
                      <option key={i} value={String(i + 1)}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                  <select value={month} onChange={(e) => setMonth(e.target.value)} className="input" aria-label={t.mes}>
                    <option value="">{t.mes}</option>
                    {t.meses.map((m, i) => (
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
                  className="mt-0.5 size-7 accent-[var(--noche)] shrink-0"
                />
                <span className="text-[15px] text-tinta-2 leading-snug">
                  {t.aceptoA}{" "}
                  <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="underline text-noche">
                    {t.aviso}
                  </a>{" "}
                  {t.aceptoB(b.name)}
                  {touched && errors.privacy && <span className="block text-alerta mt-1">{errors.privacy}</span>}
                </span>
              </label>

              <button
                type="submit"
                disabled={sending}
                className="boton boton-principal anim-destello relative overflow-hidden w-full h-14 text-lg disabled:opacity-60"
              >
                {sending ? t.botonEspera : t.boton}
              </button>
            </form>
          </>
        )}
      </div>

      {!yaTiene && (
        <section className="mt-7 text-center">
          <p className="text-white/70 text-sm">{t.asiSeVe}</p>
          <div className="anim-flota mt-3 flex justify-center">
            <div className="anim-destello relative overflow-hidden rounded-[18px]">
              <PasePreview b={b} titular={t.tuNombre} />
            </div>
          </div>
        </section>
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
        <p className="text-tinta-2 text-sm mt-1.5">{hint}</p>
      ) : null}
    </div>
  );
}
