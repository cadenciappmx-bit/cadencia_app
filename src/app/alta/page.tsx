"use client";

// Asistente de alta: se configura un negocio en 15 minutos frente al dueño.
// Cada paso actualiza la vista previa de su página en vivo.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { codigoGuardado, guardarCodigo, olvidarCodigo } from "@/lib/codigo-alta";
import { businessFromTemplate, GIRO_ORDER, GIROS, messagesFor, slugify, unidadPlural } from "@/lib/giros";
import { mxn } from "@/lib/analytics";
import { earnRuleText, MECANICA_LABEL } from "@/lib/loyalty";
import type { Business, Giro } from "@/lib/types";
import { Logo } from "@/components/brand/Logo";
import { LocalView } from "@/components/local/LocalView";
import { QR } from "@/components/ui/QR";
import { IconArrow, IconBack, IconCheck, IconKey, IconList } from "@/components/ui/icons";
import { AdornoPie, Cabecera } from "@/components/ui/Cabecera";
import { supabaseConfigured } from "@/lib/supabase/client";
import { ALTA_SIN_CUENTA } from "@/lib/links";
import { LoyaltyEditor, StepDatos, StepMarca, StepMenu, StepWifi } from "@/components/business/editors";

const STEPS = [
  { id: "giro", title: "¿Qué tipo de negocio es?", min: 1 },
  { id: "datos", title: "Datos del negocio", min: 3 },
  { id: "marca", title: "Su marca", min: 2 },
  { id: "menu", title: "Menú y servicios", min: 3 },
  { id: "wifi", title: "Wi-Fi", min: 1 },
  { id: "tarjeta", title: "Tarjeta de lealtad", min: 4 },
  { id: "listo", title: "¡Listo!", min: 1 },
] as const;

/** En qué hora vive el navegador del dueño. Está dando de alta su negocio
 *  desde el local, así que casi siempre es la hora del local. La base la
 *  valida y, si no la reconoce, se queda con la hora del centro. */
function zonaDeAqui(): string | undefined {
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return z && z !== "UTC" ? z : undefined;
  } catch {
    return undefined;
  }
}

export default function AltaPage() {
  const { hydrated, createBusiness, reclamarCodigo, session, authChecked } = useStore();
  const [step, setStep] = useState(0);
  const [b, setB] = useState<Business | null>(null);
  const [created, setCreated] = useState<Business | null>(null);
  const [preview, setPreview] = useState(false);
  const [touched, setTouched] = useState(false);
  const [startedAt] = useState(() => Date.now());
  // La puerta: sin un código de cadencia no se empieza. Los 15 minutos son
  // para escribirlo; una vez escrito, hay tiempo de sobra para terminar.
  // Si ya apartó su código (aquí o al crear su cuenta), no se le vuelve a pedir.
  const [codigo, setCodigo] = useState(() => (typeof window === "undefined" ? "" : codigoGuardado()));
  const [codigoOk, setCodigoOk] = useState(() => !supabaseConfigured || (typeof window !== "undefined" && Boolean(codigoGuardado())));
  const [codigoError, setCodigoError] = useState("");
  const [revisando, setRevisando] = useState(false);
  const [minutes, setMinutes] = useState(1);

  const up = (patch: Partial<Business>) => setB((x) => (x ? { ...x, ...patch } : x));

  const chooseGiro = (g: Giro) => {
    setB((prev) => {
      const base = businessFromTemplate(g, { name: prev?.name || "" });
      if (!prev) return base;
      // Cambiar de giro reaplica la plantilla pero conserva datos y marca.
      return {
        ...base,
        id: prev.id,
        name: prev.name,
        slug: prev.slug,
        tagline: prev.tagline && prev.tagline !== GIROS[prev.giro].tagline ? prev.tagline : base.tagline,
        address: prev.address,
        hours: prev.hours,
        phoneWhatsApp: prev.phoneWhatsApp,
        instagram: prev.instagram,
        wifi: prev.wifi,
        brand: prev.brand.logoDataUrl ? prev.brand : base.brand,
        tono: prev.tono,
        messages: messagesFor(GIROS[g], prev.tono),
      };
    });
    setStep(1);
  };

  const errors = useMemo(() => {
    if (!b) return {} as Record<string, string>;
    const e: Record<string, string> = {};
    if (step === 1) {
      if (b.name.trim().length < 2) e.name = "Escribe el nombre del negocio";
      if (b.phoneWhatsApp && b.phoneWhatsApp.length !== 10) e.phone = "El WhatsApp debe tener 10 dígitos";
    }
    if (step === 3 && b.blocks.menu && b.menu.kind === "link" && !/^https?:\/\/.+\..+/.test(b.menu.url))
      e.menu = "Pega el link completo, empieza con https://";
    if (step === 5) {
      const L = b.loyalty;
      const usesReward = L.mecanica === "sellos" || L.mecanica === "paquetes" || (L.mecanica === "puntos" && L.canje === "premio");
      if (usesReward && !L.reward.trim()) e.reward = "Escribe el premio";
      if (usesReward && L.goal < 2) e.goal = "La meta debe ser de al menos 2";
      if ((L.mecanica === "sellos" || L.mecanica === "paquetes") && !L.unidad.trim()) e.unidad = "Escribe cómo se llama cada visita (ej. sello).";
    }
    return e;
  }, [b, step]);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const next = async () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    setTouched(false);
    if (step === 5 && b) {
      setSaving(true);
      setSaveError("");
      let done: Business;
      try {
        done = await createBusiness(
          { ...b, slug: slugify(b.name), zona: b.zona ?? zonaDeAqui(), createdAt: new Date().toISOString() },
          codigo,
        );
      } catch (e) {
        setSaving(false);
        setSaveError(e instanceof Error ? e.message : "No se pudo crear el negocio.");
        return;
      }
      setSaving(false);
      setCreated(done);
      olvidarCodigo();
      setMinutes(Math.max(1, Math.round((Date.now() - startedAt) / 60000)));
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo(0, 0);
  };
  const back = () => setStep((s) => Math.max(s - 1, 0));

  const remaining = STEPS.slice(step).reduce((n, s) => n + s.min, 0);
  const current = STEPS[step];

  // Antes esperaba a `ready`, y `ready` pide un negocio ya cargado. Quien
  // acaba de registrarse no tiene ninguno: al llegar aquí desde el panel se
  // encontraba la pantalla en blanco, y solo recargando se arreglaba —porque
  // al recargar el store todavía no sabía que era dueño—. Esta pantalla no
  // pinta datos de ningún negocio: construye uno nuevo. Con que el navegador
  // haya arrancado y se sepa si hay sesión, basta.
  if (!hydrated || (supabaseConfigured && !authChecked)) return <div className="flex-1" aria-busy="true" />;

  if (!codigoOk) {
    const revisar = async () => {
      setRevisando(true);
      setCodigoError("");
      const r = await reclamarCodigo(codigo);
      setRevisando(false);
      if (r.ok) {
        guardarCodigo(codigo);
        setCodigoOk(true);
      }
      else setCodigoError(r.reason);
    };
    return (
      <Puerta>
        <div className="bloque p-7 sm:p-8">
          <span className="icono-caja icono-caja-ambar size-12 mx-auto mb-5"><IconKey size={22} /></span>
          <h1 className="text-[26px] font-bold text-center leading-tight">Tu código de cadencia</h1>
          <p className="text-tinta-2 mt-2 text-center">
            Te lo damos nosotros cuando damos de alta tu negocio. Dura 15 minutos.
          </p>
          <input
            value={codigo}
            onChange={(e) => {
              setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6));
              setCodigoError("");
            }}
            inputMode="numeric"
            autoFocus
            aria-label="Código de cadencia"
            placeholder="000000"
            className="input mt-6 text-center text-3xl tracking-[.4em] font-bold tabular !h-[68px]"
          />
          {codigoError && (
            <p className="text-alerta text-sm mt-2 text-center anim-sacude" role="alert">
              {codigoError}
            </p>
          )}
          <button
            onClick={revisar}
            disabled={codigo.length !== 6 || revisando}
            aria-busy={revisando}
            className="boton boton-principal mt-5 w-full !h-[60px] text-lg"
          >
            {revisando && <span className="rueda" aria-hidden />}
            {revisando ? "Revisando…" : "Empezar"}
          </button>
          <p className="text-sm text-tinta-2 mt-4 text-center">
            ¿No tienes uno? Escríbenos y lo agendamos: el alta se hace contigo, en una visita de 15 minutos.
          </p>
          <Link href="/demo" className="mt-3 flex h-11 items-center justify-center text-tinta-2 text-sm underline">
            Solo quiero ver la demo
          </Link>
        </div>
      </Puerta>
    );
  }

  if (supabaseConfigured && !session) {
    return (
      <Puerta>
        <div className="bloque p-7 sm:p-8 text-center">
          <Logo size={28} className="text-tinta justify-center" />
          <h1 className="text-[26px] font-bold mt-6 leading-tight">Primero crea tu cuenta</h1>
          <p className="text-tinta-2 mt-2">Así tu negocio queda guardado y solo tú (y quien autorices) puede administrarlo.</p>
          <Link href={ALTA_SIN_CUENTA} className="boton boton-principal mt-6 h-14">
            Crear mi cuenta
          </Link>
          <Link href="/cuenta?siguiente=/alta" className="mt-2 flex h-12 items-center justify-center font-semibold underline">
            Ya tengo cuenta, entrar
          </Link>
          <Link href="/demo" className="mt-1 flex h-11 items-center justify-center text-tinta-2 text-sm underline">
            Solo quiero ver la demo
          </Link>
        </div>
      </Puerta>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-fondo">
      <header>
        <Cabecera orbe={false} alto="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-12">
          <div className="flex items-center justify-between gap-3">
            <Link href="/panel" className="inline-flex items-center h-11 text-white" aria-label="Volver al panel">
              <Logo size={24} />
            </Link>
            <span className="text-sm text-white/75 tabular">
              {step < 6 ? `Paso ${step + 1} de 6 · faltan ~${remaining} min` : "Alta completa"}
            </span>
          </div>
          {/* Cuánto falta, en una barra: seis pasos se llevan mejor cuando se
              ve que avanzan. */}
          <div className="mt-3 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full rounded-full bg-ambar transition-[width] duration-500" style={{ width: `${(step / 6) * 100}%` }} />
          </div>
        </Cabecera>
      </header>

      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 lg:py-10 grid lg:grid-cols-[minmax(0,1fr)_380px] gap-10">
        <main className="min-w-0 pb-28 lg:pb-0">
          {step > 0 && step < 6 && (
            <button onClick={back} className="inline-flex items-center gap-2 text-tinta-2 h-11 -ml-1 px-1 mb-1">
              <IconBack size={20} /> Atrás
            </button>
          )}
          {step === 0 && supabaseConfigured && authChecked && (
            <p className={`nota mb-5 p-4 text-[15px] ${session ? "!bg-exito/10 !border-exito/25 text-exito font-semibold" : "nota-ambar"}`}>
              {session ? (
                <>Se guardará en tu cuenta ({session.email}).</>
              ) : (
                <>
                  Modo demo: el negocio se guarda solo en este navegador.{" "}
                  <Link href="/cuenta" className="font-semibold underline">
                    Entra a tu cuenta
                  </Link>{" "}
                  para crearlo de verdad.
                </>
              )}
            </p>
          )}
          <h1 className="text-[28px] sm:text-[32px] font-bold leading-tight tracking-tight">{current.title}</h1>

          <div className="mt-6 anim-sube" key={current.id}>
            {current.id === "giro" && <StepGiro value={b?.giro} onChoose={chooseGiro} />}
            {b && current.id === "datos" && <StepDatos b={b} up={up} errors={touched ? errors : {}} />}
            {b && current.id === "marca" && <StepMarca b={b} up={up} />}
            {b && current.id === "menu" && <StepMenu b={b} up={up} errors={touched ? errors : {}} />}
            {b && current.id === "wifi" && <StepWifi b={b} up={up} />}
            {b && current.id === "tarjeta" && <LoyaltyEditor b={b} up={up} errors={touched ? errors : {}} suggested={GIROS[b.giro].mecanica} />}
            {current.id === "listo" && created && <StepListo b={created} minutes={minutes} />}
          </div>

          {step > 0 && step < 6 && (
            <div className="fixed lg:static bottom-0 inset-x-0 z-20 barra lg:!bg-transparent lg:!shadow-none border-t border-borde lg:border-0 p-4 pb-[max(16px,env(safe-area-inset-bottom))] lg:p-0 lg:mt-8 flex gap-3">
              <button
                onClick={() => setPreview(true)}
                className="boton boton-suave lg:hidden h-14 px-5"
              >
                Vista previa
              </button>
              <button
                onClick={next}
                disabled={saving}
                aria-busy={saving}
                className="boton boton-principal flex-1 lg:flex-none lg:min-w-64 h-14 px-8 text-lg"
              >
                {saving && <span className="rueda" aria-hidden />}
                {saving ? "Creando…" : step === 5 ? "Crear negocio" : "Continuar"} {!saving && <IconArrow size={20} />}
              </button>
            </div>
          )}
          {saveError && (
            <p className="mt-3 text-alerta font-semibold anim-sacude" role="alert">
              No se pudo crear el negocio: {saveError}
            </p>
          )}
        </main>

        {/* Vista previa en vivo, en un marco de celular */}
        {b && step < 6 && (
          <aside className="hidden lg:block">
            <div className="sticky top-6">
              <div className="text-sm text-tinta-2 font-semibold mb-2 text-center">Así lo verán sus clientes</div>
              <PhoneFrame>
                <LocalView b={b} preview />
              </PhoneFrame>
            </div>
          </aside>
        )}
      </div>

      {preview && b && (
        <div className="fixed inset-0 z-50 flex flex-col" role="dialog" aria-modal="true" aria-label="Vista previa">
          <span className="velo" aria-hidden />
          <div className="relative flex-1 overflow-auto">
            <div className="max-w-md mx-auto bg-superficie min-h-full">
              <LocalView b={b} preview />
            </div>
          </div>
          <button onClick={() => setPreview(false)} className="relative h-16 bg-noche text-white font-semibold">
            Cerrar vista previa
          </button>
        </div>
      )}
    </div>
  );
}

function PhoneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-[340px] rounded-[44px] bg-noche p-3 shadow-[0_2px_8px_rgba(22,35,58,.18),0_30px_60px_-28px_rgba(22,35,58,.65),inset_0_1px_0_0_rgba(255,255,255,.14)]">
      <div className="rounded-[34px] overflow-hidden bg-white h-[640px] overflow-y-auto relative">
        <div className="text-[13px]">{children}</div>
      </div>
    </div>
  );
}

// ---------- Pasos ----------

function StepGiro({ value, onChoose }: { value?: Giro; onChoose: (g: Giro) => void }) {
  return (
    <div>
      <p className="text-tinta-2 mb-5">Cada giro trae su página, mecánica, premio y mensajes listos. Todo se puede cambiar.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {GIRO_ORDER.map((g) => {
          const t = GIROS[g];
          const sel = value === g;
          return (
            <button
              key={g}
              onClick={() => onChoose(g)}
              className={`text-left rounded-3xl border-2 p-4 min-h-[124px] flex flex-col transition-colors ${
                sel ? "border-noche bg-superficie" : "border-transparent bg-superficie hover:border-borde"
              }`}
            >
              <span className="flex gap-1 mb-3" aria-hidden>
                <span className="size-5 rounded-full" style={{ background: t.colors.primary }} />
                <span className="size-5 rounded-full" style={{ background: t.colors.accent }} />
              </span>
              <span className="font-bold leading-tight">{t.label}</span>
              <span className="text-sm text-tinta-2 mt-0.5">{t.ejemplos}</span>
              <span className="text-xs text-tinta-2 mt-auto pt-2">
                {t.mecanica === "sellos" ? `${t.goal} ${unidadPlural(t.unidad)} · ${t.reward}` : MECANICA_LABEL[t.mecanica]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StepListo({ b, minutes }: { b: Business; minutes: number }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
  }, []);
  const url = `${origin}/l/${b.slug}`;
  const L = b.loyalty;
  return (
    <div className="max-w-2xl">
      <p className="text-lg text-tinta-2">
        <b className="text-tinta">{b.name}</b> quedó configurado en {minutes} {minutes === 1 ? "minuto" : "minutos"}. Ya puede recibir clientes.
      </p>

      <div className="mt-6 grid sm:grid-cols-[auto_1fr] gap-6 items-center tarjeta p-6">
        <div className="justify-self-center text-center">
          {origin ? <QR value={url} size={160} /> : <div className="skeleton size-40" />}
          <div className="text-xs text-tinta-2 mt-2">QR del stand</div>
        </div>
        <ul className="space-y-2 text-[15px]">
          <Li>Giro: {GIROS[b.giro].label}</Li>
          <Li>
            Tarjeta: {MECANICA_LABEL[L.mecanica]} · {earnRuleText(L)}
            {L.mecanica === "sellos" || L.mecanica === "paquetes" || (L.mecanica === "puntos" && L.canje === "premio") ? ` → ${L.reward}` : ""}
          </Li>
          {b.packages.length > 0 && <Li>Paquetes: {b.packages.map((p) => `${p.name} (${mxn(p.price)})`).join(", ")}</Li>}
          {b.services.length > 0 && <Li>{b.services.length} servicios o productos con precio</Li>}
          {b.blocks.wifi && b.wifi?.ssid && <Li>Wi-Fi: {b.wifi.ssid}</Li>}
          <Li>“Te echamos de menos” a los {b.missDays} días</Li>
        </ul>
      </div>

      <h2 className="font-semibold mt-8 mb-3">Siguientes pasos en la visita</h2>
      <ol className="space-y-2 text-[15px] list-decimal pl-5 text-tinta-2">
        <li>Colocar los stands NFC + QR donde los vea el cliente: mesas, mostrador o recepción.</li>
        <li>Capacitar 5 minutos al personal con el escáner.</li>
        <li>Agendar seguimiento a los 7 y 30 días.</li>
      </ol>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href={`/l/${b.slug}`} className="boton boton-principal h-14 px-6">
          Ver su página <IconArrow size={18} />
        </Link>
        <Link href="/panel/escaner" className="boton boton-suave h-14 px-6">
          Abrir escáner
        </Link>
        <Link href="/panel" className="boton boton-suave h-14 px-6">
          <IconList size={18} /> Ir al panel
        </Link>
      </div>
    </div>
  );
}

function Li({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <IconCheck size={18} className="text-exito shrink-0 mt-0.5" />
      <span>{children}</span>
    </li>
  );
}

/** El marco de las dos puertas del alta: el código y la cuenta. */
function Puerta({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 bg-fondo relative overflow-hidden grid place-items-center p-5">
      <span className="arco hidden sm:block" style={{ width: 520, height: 520, left: -200, top: -180 }} aria-hidden />
      <span className="orbe" style={{ width: 54, height: 54, right: "12%", top: "16%" }} aria-hidden />
      <div className="max-w-md w-full relative z-10">{children}</div>
      <AdornoPie />
    </div>
  );
}
