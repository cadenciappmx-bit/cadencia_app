"use client";

// Landing de cadencia. Diseñada primero para celular.

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Logo, LogoMark } from "@/components/brand/Logo";
import { CargaMarca, useCarga } from "@/components/brand/CargaMarca";
import { HeroPhone } from "@/components/landing/HeroPhone";
import { GIROS, unidadPlural } from "@/lib/giros";
import { supabaseConfigured } from "@/lib/supabase/client";
import { altaHref } from "@/lib/links";
import type { Giro } from "@/lib/types";
import {
  IconAlert, IconArrow, IconCard, IconChart, IconChat, IconCheck, IconClock, IconPin, IconScan, IconStar, IconWhats,
} from "@/components/ui/icons";

const PortadaV3 = dynamic(() => import("@/components/landing/v3/Portada"));

const NAV = [
  { href: "#experiencia", label: "La experiencia" },
  { href: "#como-funciona", label: "Cómo funciona" },
  { href: "#giros", label: "Giros" },
  { href: "#planes", label: "Planes" },
  { href: "#preguntas", label: "Preguntas" },
];

export default function Home() {
  const { session } = useStore();
  const [menu, setMenu] = useState(false);
  const cuentaHref = session ? "/panel" : "/cuenta";
  const cuentaLabel = session ? "Mi panel" : "Entrar";
  const registroHref = altaHref(session);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const entrando = useCarga(true, undefined, "portada");

  if (process.env.NEXT_PUBLIC_CADENCIA_PORTADA_V3 === "1") {
    return (
      <>
        {entrando && <CargaMarca listo />}
        <PortadaV3
          cuentaHref={supabaseConfigured ? cuentaHref : "/demo"}
          cuentaLabel={supabaseConfigured ? cuentaLabel : "Demo"}
          registroHref={registroHref}
        />
      </>
    );
  }

  return (
    // La portada es la cara pública de cadencia: no sigue el tema que el
    // dueño eligió para su panel, igual que un folleto impreso no cambia de
    // color porque quien lo lee tenga el teléfono en oscuro.
    <div className="siempre-claro flex-1 !bg-crema text-noche">
      {/* Lo primero que se ve al llegar: la marca armándose. La portada no
          tiene datos que esperar, así que aquí el tiempo lo pone la propia
          secuencia —entrar, no esperar—. Y solo en la primera carga: volver
          desde el panel no vuelve a pasar por la puerta. */}
      {entrando && <CargaMarca listo />}
      {/* ---------- Portada ---------- */}
      <header className="fondo-noche luz-hero grano relative overflow-hidden text-white">
        <div className="sobre-luz max-w-6xl mx-auto px-4 sm:px-8">
          <nav className="flex items-center justify-between gap-4 h-[72px] border-b border-white/10" aria-label="Principal">
            <Link href="/" aria-label="cadencia, inicio" className="inline-flex items-center h-11">
              <Logo size={30} />
            </Link>
            <div className="hidden lg:flex items-center gap-7 text-[15px] text-white/80">
              {NAV.map((n) => (
                <a key={n.href} href={n.href} className="inline-flex items-center h-11 px-1 transition-colors hover:text-white">
                  {n.label}
                </a>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {supabaseConfigured && (
                <Link href={cuentaHref} className="h-10 px-4 rounded-full bg-white text-noche text-sm font-semibold inline-flex items-center">
                  {cuentaLabel}
                </Link>
              )}
              <button
                onClick={() => setMenu(true)}
                className="lg:hidden size-10 grid place-items-center rounded-full border border-white/15"
                aria-label="Abrir menú"
                aria-expanded={menu}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
            </div>
          </nav>

          <div className="grid lg:grid-cols-[1.12fr_.88fr] gap-12 lg:gap-10 items-center py-12 sm:py-16 lg:py-14">
            <div>
              <p className="text-[12px] sm:text-[13px] font-semibold tracking-[.22em] text-white/70 uppercase">Más conexión en cada visita</p>
              <h1 className="mt-5 text-[clamp(2.75rem,7.2vw,4.75rem)] leading-[1.04] font-bold tracking-[-.04em] text-balance">
                Un toque y tus clientes <span className="text-ambar">regresan.</span>
              </h1>
              <p className="mt-6 text-[18px] sm:text-[20px] leading-relaxed text-white/85 max-w-xl text-pretty">
                Tu menú o servicios, Wi-Fi y tarjeta de lealtad en uno. Una experiencia conectada, desde el celular de tus clientes, con un
                panel que te dice a quién atender.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link href="/demo" className="cta cta-ambar h-14 px-7 font-bold text-[17px] inline-flex items-center gap-3">
                  Explorar la demo <IconArrow size={18} className="-rotate-45" />
                </Link>
                <a
                  href="#como-funciona"
                  className="h-14 inline-flex items-center gap-2 text-[17px] text-white/90 hover:text-white transition-colors duration-150"
                >
                  Cómo funciona <IconArrow size={16} className="rotate-90 text-ambar" />
                </a>
              </div>
              <p className="mt-6 flex items-center gap-2 text-[15px] text-white/75">
                <span className="size-1.5 rounded-full bg-ambar" aria-hidden /> En la mesa, el mostrador o la recepción.
              </p>
            </div>
            <HeroPhone />
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-6 border-t border-white/10">
            <p className="text-[15px] text-white/75">Para negocios que viven de volver a verte.</p>
            <ul className="flex gap-2 md:gap-6 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 text-[15px] text-white/90 [scrollbar-width:none]">
              {["Cafeterías", "Restaurantes", "Barberías", "Salones", "Clínicas", "Gimnasios", "Y tu negocio"].map((g) => (
                <li key={g} className="shrink-0 rounded-full border border-white/15 px-3 py-1.5 md:border-0 md:p-0">
                  {g}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </header>

      <main>
        {/* ---------- Tres experiencias ---------- */}
        <section id="experiencia" className="scroll-mt-6 max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <h2 className="text-[34px] sm:text-[44px] leading-[1.02] font-bold tracking-[-.035em] text-balance">
              Una visita.
              <br />
              Tres experiencias conectadas.
            </h2>
            <p className="text-pizarra text-[16px] md:text-right">
              Simple para tu cliente.
              <br />
              Útil para tu equipo y para ti.
            </p>
          </div>
          <div className="mt-12 grid md:grid-cols-3 gap-10 md:gap-8">
            <Experience
              n="01"
              who="Cliente"
              title="Todo empieza con un toque."
              body="Acerca su celular al stand o escanea el QR: ve tu menú o servicios, se conecta al Wi-Fi y se une a tu tarjeta en 3 toques. Sin descargar nada."
              icon={<IconCard size={20} />}
            />
            <Experience
              n="02"
              who="Personal"
              title="Cada visita cuenta."
              body="Tu equipo escanea la tarjeta y registra la visita, los puntos o la sesión con su PIN. Las reglas contra trampas las pone el sistema."
              icon={<IconScan size={20} />}
            />
            <Experience
              n="03"
              who="Dueño"
              title="Sabes a quién dar seguimiento."
              body="Cumpleaños, quién está por ganar su premio, quién dejó de venir y a quién se le vence el saldo. Le escribes por WhatsApp con un toque."
              icon={<IconChart size={20} />}
            />
          </div>
        </section>

        {/* ---------- Cómo funciona ---------- */}
        <section id="como-funciona" className="scroll-mt-6 bg-white border-y border-linea">
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
            <p className="text-[13px] font-semibold tracking-[.2em] text-pizarra uppercase">Cómo funciona</p>
            <h2 className="mt-3 text-[34px] sm:text-[44px] leading-[1.05] font-bold tracking-[-.035em] max-w-2xl text-balance">
              Te lo dejamos funcionando el mismo día.
            </h2>
            <ol className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                ["Lo configuramos contigo", "En una visita de 15 minutos: tu giro, tu marca, tu menú o servicios y tu premio. Dejamos los stands NFC + QR en mesas y mostrador."],
                ["Tus clientes se unen", "Nombre, celular y cumpleaños. En 3 toques tienen su tarjeta, también en Apple Wallet o Google Wallet."],
                ["Cada visita suma", "Sellos, puntos por gasto, cashback en pesos o paquetes de sesiones. Tú eliges y lo cambias cuando quieras."],
                ["Tú sabes qué hacer", "Tu vista Hoy te dice a quién escribir. Cada semana, un resumen en lenguaje simple con lo que pasó."],
              ].map(([t, d], i) => (
                <li key={t} className="tarjeta-crema p-6">
                  <span className="size-10 rounded-full bg-noche text-white grid place-items-center font-bold tabular">{i + 1}</span>
                  <h3 className="mt-5 text-[19px] font-bold tracking-tight">{t}</h3>
                  <p className="mt-2 text-pizarra text-[15px] leading-relaxed">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Diferenciadores ---------- */}
        <section className="max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
          <div className="grid lg:grid-cols-[.8fr_1.2fr] gap-10 lg:gap-16">
            <div>
              <p className="text-[13px] font-semibold tracking-[.2em] text-pizarra uppercase">Por qué cadencia</p>
              <h2 className="mt-3 text-[clamp(1.95rem,3.1vw,2.5rem)] leading-[1.08] font-bold tracking-[-.035em] text-balance">
                Hecho para negocios donde el cliente tiene nombre.
              </h2>
              <p className="mt-5 text-pizarra text-[17px] leading-relaxed">
                Juntamos lo que hoy vive en tres lados distintos: lo que ofreces, la tarjeta de tus clientes y saber a quién te conviene
                atender hoy.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-x-8 gap-y-8">
              <Feature icon={<IconCard />} title="Cualquier celular">
                iPhone, Android y quien no trae celular: lo encuentran por su número en caja o con una tarjeta física.
              </Feature>
              <Feature icon={<IconWhats />} title="Tu WhatsApp, uno a uno">
                Mensajes ya escritos para cumpleaños, quien no ha vuelto o saldo por vencer. Sin envíos masivos que bloqueen tu número.
              </Feature>
              <Feature icon={<IconAlert />} title="Reglas contra trampas">
                PIN por empleado, ticket único, montos mínimos, deshacer con registro y alertas si alguien registra de más.
              </Feature>
              <Feature icon={<IconStar />} title="Opiniones que te llegan a ti">
                Las buenas se invitan a Google. Las malas te llegan directo para que actúes antes de que se publiquen.
              </Feature>
              <Feature icon={<IconClock />} title="Saldos que vencen, a tu medida">
                Tú decides si vencen y cuándo. Te avisamos a quién se le va a vencer para que le escribas a tiempo.
              </Feature>
              <Feature icon={<IconPin />} title="Cerca de ti">
                Venta, instalación y soporte en persona. Precios en pesos.
              </Feature>
            </div>
          </div>
        </section>

        {/* ---------- Giros ---------- */}
        <section id="giros" className="scroll-mt-6 fondo-noche grano relative overflow-hidden text-white">
          <div className="sobre-luz max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
              <div>
                <p className="text-[13px] font-semibold tracking-[.2em] text-white/60 uppercase">Plantillas por giro</p>
                <h2 className="mt-3 text-[34px] sm:text-[44px] leading-[1.05] font-bold tracking-[-.035em] max-w-xl text-balance">
                  Empieza con lo que funciona en tu giro.
                </h2>
              </div>
              <p className="text-white/75 max-w-sm text-pretty">Cada plantilla trae su página, su premio y sus mensajes. Cambias lo que quieras en minutos.</p>
            </div>
            <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(["cafeteria", "barberia", "estetica", "restaurante", "gimnasio", "clinica"] as Giro[]).map((g) => (
                <GiroCard key={g} giro={g} />
              ))}
            </div>
            <p className="mt-6 text-white/70 text-[15px]">También panaderías, neverías, spas, autolavados, veterinarias y tiendas.</p>
          </div>
        </section>

        {/* ---------- Planes ---------- */}
        <section id="planes" className="scroll-mt-6 max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
          <p className="text-[13px] font-semibold tracking-[.2em] text-pizarra uppercase">Planes</p>
          <h2 className="mt-3 text-[34px] sm:text-[44px] leading-[1.05] font-bold tracking-[-.035em] max-w-2xl text-balance">
            Un plan por mes, sin letras chiquitas.
          </h2>
          <p className="mt-4 text-pizarra text-[17px] max-w-2xl">
            Te damos el precio en tu visita, en pesos.
          </p>
          <div className="mt-12 grid md:grid-cols-3 gap-4">
            <Plan
              name="Esencial"
              pitch="Para empezar a conocer a tus clientes."
              items={["Página del local con menú o servicios y Wi-Fi", "Tarjeta de lealtad y escáner", "Base de clientes y panel", "Opiniones privadas e invitación a Google"]}
            />
            <Plan
              featured
              name="Completo"
              pitch="Para que regresen más seguido."
              items={["Todo lo de Esencial", "Vista Hoy y mensajes por WhatsApp", "Avisos automáticos y vencimientos", "Resumen semanal y referidos"]}
            />
            <Plan
              name="Multi-sucursal"
              pitch="Para cadenas y franquicias locales."
              items={["Todo lo de Completo", "Varias sucursales en un panel", "Acceso de solo lectura para tu agencia", "Exportación de datos"]}
            />
          </div>
          <p className="mt-5 text-[15px] text-pizarra">
            Pago único de instalación: kit de stands NFC + QR, configuración y capacitación de tu equipo.
          </p>
        </section>

        {/* ---------- Preguntas ---------- */}
        <section id="preguntas" className="scroll-mt-6 bg-white border-y border-linea">
          <div className="max-w-3xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
            <p className="text-[13px] font-semibold tracking-[.2em] text-pizarra uppercase">Preguntas frecuentes</p>
            <h2 className="mt-3 text-[34px] sm:text-[44px] leading-[1.05] font-bold tracking-[-.035em]">Lo que siempre nos preguntan.</h2>
            <div className="mt-10 divide-y divide-linea border-y border-linea">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
                    {q}
                    <span className="faq-signo size-8 shrink-0 rounded-full border border-linea grid place-items-center" aria-hidden>
                      +
                    </span>
                  </summary>
                  <p className="faq-cuerpo mt-3 text-pizarra text-[16px] leading-relaxed text-pretty">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Cierre ---------- */}
        <section className="max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
          <div className="fondo-noche halo-cierre grano rounded-[var(--r-bloque)] text-white px-6 py-12 sm:px-12 sm:py-16 relative overflow-hidden">
            <div className="sobre-luz max-w-2xl">
              <LogoMark size={44} />
              <h2 className="mt-6 text-[34px] sm:text-[48px] leading-[1.02] font-bold tracking-[-.04em] text-balance">
                Que cada visita sea el motivo de la siguiente.
              </h2>
              <p className="mt-4 text-white/80 text-[17px] text-pretty">Pruébalo tú mismo en la demo con tres teléfonos, o crea tu cuenta y da de alta tu negocio.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/demo" className="cta cta-ambar h-14 px-7 font-bold text-[17px] inline-flex items-center gap-3">
                  Explorar la demo <IconArrow size={18} className="-rotate-45" />
                </Link>
                <Link href={registroHref} className="cta cta-contorno h-14 px-7 font-semibold text-[17px] inline-flex items-center">
                  {session ? "Dar de alta mi negocio" : "Crear mi cuenta"}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-linea">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <Logo size={24} className="text-noche" />
            <p className="mt-2 text-sm text-pizarra">Cada visita cuenta.</p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-0 text-[15px] [&>a]:inline-flex [&>a]:items-center [&>a]:h-11" aria-label="Pie de página">
            <Link href="/demo" className="hover:underline">
              Demo
            </Link>
            <a href="#como-funciona" className="hover:underline">
              Cómo funciona
            </a>
            <a href="#preguntas" className="hover:underline">
              Preguntas
            </a>
            <Link href="/soporte" className="hover:underline">
              Soporte
            </Link>
            <Link href="/privacidad" className="hover:underline">
              Privacidad
            </Link>
            {supabaseConfigured && (
              <Link href={cuentaHref} className="hover:underline">
                {cuentaLabel}
              </Link>
            )}
          </nav>
        </div>
      </footer>

      {/* ---------- Menú en celular ---------- */}
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button className="absolute inset-0 bg-noche/60" onClick={() => setMenu(false)} aria-label="Cerrar menú" />
          <div className="absolute inset-x-0 top-0 bg-noche text-white rounded-b-[28px] px-5 pb-8 pt-5 anim-sube">
            <div className="flex items-center justify-between">
              <Logo size={28} />
              <button onClick={() => setMenu(false)} className="size-10 grid place-items-center rounded-full border border-white/15" aria-label="Cerrar menú">
                ✕
              </button>
            </div>
            <nav className="mt-6 flex flex-col" aria-label="Secciones">
              {NAV.map((n) => (
                <a key={n.href} href={n.href} onClick={() => setMenu(false)} className="h-14 flex items-center text-[20px] font-semibold border-b border-white/10">
                  {n.label}
                </a>
              ))}
            </nav>
            <div className="mt-6 grid gap-3">
              <Link href="/demo" className="cta cta-ambar h-14 font-bold text-[17px] grid place-items-center">
                Explorar la demo
              </Link>
              {supabaseConfigured && (
                <Link href={cuentaHref} className="cta cta-contorno h-14 font-semibold text-[17px] grid place-items-center">
                  {cuentaLabel}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const FAQ: [string, string][] = [
  ["¿Mis clientes tienen que descargar una app?", "No. Acercan su celular al stand o escanean el QR y se abre la página de tu negocio. Su tarjeta queda guardada en su celular y, si quieren, en Apple Wallet o Google Wallet."],
  ["¿Funciona en Android y en iPhone?", "Sí, en los dos. Y quien no trae celular también suma: el personal lo busca por su número en caja o le da una tarjeta física con su código."],
  ["¿Cómo evitan que el personal o los clientes hagan trampa?", "Cada empleado usa su PIN, todo queda registrado a su nombre y el servidor aplica tus reglas: visitas por día, compra mínima, ticket único y tope por visita. Si alguien registra de más, te avisamos."],
  ["¿Ustedes mandan mensajes a mis clientes?", "No. Tú decides a quién escribir y lo haces desde tu propio WhatsApp con el mensaje ya escrito, uno por uno. Los avisos automáticos van a la tarjeta del celular, sin costo por mensaje."],
  ["¿Puedo cambiar de sellos a puntos o cashback después?", "Sí. Cambias la mecánica, los montos y el premio cuando quieras; lo que ya llevan tus clientes se convierte para que nadie pierda nada."],
  ["¿Qué pasa con las reseñas en Google?", "Las calificaciones altas se invitan a Google y las bajas te llegan solo a ti. Google pide no filtrar reseñas, así que puedes activar que se invite a todos si lo prefieres."],
  ["¿De quién son los datos de mis clientes?", "Tuyos. Cada negocio ve solo sus clientes, con aviso de privacidad incluido. Puedes exportarlos cuando quieras."],
];

function Experience({ n, who, title, body, icon }: { n: string; who: string; title: string; body: string; icon: React.ReactNode }) {
  return (
    <article className="border-t border-linea pt-6">
      <div className="flex items-center justify-between text-[14px] tracking-[.1em] text-pizarra uppercase">
        <span>
          {n} / {who}
        </span>
        <span className="text-noche">{icon}</span>
      </div>
      <h3 className="mt-5 text-[21px] font-bold tracking-tight">{title}</h3>
      <p className="mt-3 text-pizarra text-[16px] leading-relaxed">{body}</p>
    </article>
  );
}

function Feature({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="size-11 rounded-[var(--r-control)] bg-white border border-linea grid place-items-center text-noche shadow-[var(--sombra-tarjeta)]">
        {icon}
      </span>
      <h3 className="mt-4 text-[18px] font-bold tracking-tight">{title}</h3>
      <p className="mt-1.5 text-pizarra text-[15px] leading-relaxed">{children}</p>
    </div>
  );
}

function GiroCard({ giro }: { giro: Giro }) {
  const t = GIROS[giro];
  const premio =
    t.mecanica === "sellos"
      ? `${t.goal} ${unidadPlural(t.unidad)} = ${t.reward}`
      : t.mecanica === "puntos"
        ? `Puntos por gasto → ${t.reward}`
        : t.mecanica === "paquetes"
          ? `Paquetes de sesiones · ${t.reward}`
          : `Cashback en pesos`;
  return (
    <div className="tarjeta-oscura p-6 flex flex-col">
      <div className="flex items-center gap-1.5" aria-hidden>
        <span className="size-4 rounded-full" style={{ background: t.colors.primary, boxShadow: "0 0 0 2px rgba(255,255,255,.25)" }} />
        <span className="size-4 rounded-full" style={{ background: t.colors.accent }} />
      </div>
      <h3 className="mt-4 text-[20px] font-bold">{t.label}</h3>
      <p className="text-white/70 text-[14px]">{t.ejemplos}</p>
      <ul className="mt-5 space-y-2 text-[15px]">
        <li className="flex gap-2">
          <IconCheck size={18} className="text-ambar shrink-0 mt-0.5" /> {premio}
        </li>
        <li className="flex gap-2">
          <IconCheck size={18} className="text-ambar shrink-0 mt-0.5" /> Página: {t.standLabel.toLowerCase()}
        </li>
        <li className="flex gap-2">
          <IconChat size={18} className="text-ambar shrink-0 mt-0.5" /> “Te echamos de menos” a los {t.missLabel.toLowerCase()}
        </li>
      </ul>
    </div>
  );
}

function Plan({ name, pitch, items, featured }: { name: string; pitch: string; items: string[]; featured?: boolean }) {
  return (
    <div
      className={`p-7 flex flex-col rounded-[var(--r-tarjeta)] ${
        featured
          ? "fondo-noche text-white border border-ambar/70 shadow-[var(--sombra-alta)]"
          : "tarjeta"
      }`}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-[22px] font-bold">{name}</h3>
        {featured && <span className="text-xs font-bold bg-ambar text-noche rounded-full px-2.5 py-1">Recomendado</span>}
      </div>
      <p className={`mt-1 ${featured ? "text-white/75" : "text-pizarra"}`}>{pitch}</p>
      <ul className="mt-6 space-y-3 text-[15px] flex-1">
        {items.map((i) => (
          <li key={i} className="flex gap-2.5">
            <IconCheck size={18} className="text-ambar shrink-0 mt-0.5" />
            {i}
          </li>
        ))}
      </ul>
      <p className={`mt-7 text-sm font-semibold ${featured ? "text-ambar" : "text-noche"}`}>Precio en tu visita · MXN</p>
    </div>
  );
}
