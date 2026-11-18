"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { Logo, LogoMark } from "@/components/brand/Logo";
import { QR } from "@/components/ui/QR";
import { IconArrow, IconHome, IconPlus, IconScan } from "@/components/ui/icons";
import { BizLogo } from "@/components/local/LocalView";
import { GIRO_ORDER, GIROS } from "@/lib/giros";
import { supabaseConfigured } from "@/lib/supabase/client";
import { altaHref } from "@/lib/links";
import { useEffect, useState } from "react";

// Inicio del prototipo: acceso a las tres experiencias (cliente, personal, dueño).
export default function Home() {
  const { db, reset, businesses, session } = useStore();
  const [origin, setOrigin] = useState("");
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
  }, []);
  const localUrl = `/l/${db.business.slug}`;

  return (
    <div className="flex-1 bg-crema">
      <header className="bg-noche text-white">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 pt-8 pb-16">
          <div className="flex items-center justify-between">
            <Logo size={32} />
            <span className="flex items-center gap-2">
              <span className="hidden sm:inline text-xs font-semibold rounded-full bg-noche-2 px-3 py-1.5 text-white/80">Prototipo v1 · Piloto</span>
              {supabaseConfigured && (
                <Link href={session ? "/panel" : "/cuenta"} className="text-sm font-semibold rounded-full bg-white text-noche px-4 h-9 inline-flex items-center">
                  {session ? "Mi panel" : "Entrar"}
                </Link>
              )}
            </span>
          </div>
          <h1 className="mt-12 text-[34px] sm:text-5xl font-bold leading-[1.08] tracking-tight max-w-2xl">
            Un toque y tus clientes <span className="text-ambar">regresan</span>.
          </h1>
          <p className="mt-4 text-white/75 text-lg max-w-xl">
            En la mesa, el mostrador o la recepción: menú o servicios, Wi-Fi y tarjeta de lealtad en uno, en cualquier celular,
            con un reporte que te dice qué hacer.
          </p>
          <Link
            href="/demo"
            className="mt-7 inline-flex items-center gap-3 h-14 pl-5 pr-6 rounded-full bg-ambar text-noche font-bold text-lg"
          >
            <span className="flex -space-x-1.5" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className="block h-6 w-3.5 rounded-[5px] border-2 border-noche bg-ambar" />
              ))}
            </span>
            Ver la demo en 3 teléfonos
          </Link>
          <ul className="mt-6 flex flex-wrap gap-2 max-w-3xl" aria-label="Giros con plantilla">
            {GIRO_ORDER.map((g) => (
              <li key={g} className="text-sm rounded-full border border-white/15 px-3 py-1 text-white/80">
                {GIROS[g].label}
              </li>
            ))}
          </ul>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 sm:px-8 -mt-8 pb-16">
        <div className="grid md:grid-cols-3 gap-4">
          <Door
            href={localUrl}
            step="1"
            title="Cliente en el local"
            body="Lo que se abre al tocar el stand: menú o servicios, agendar, Wi-Fi, unirse a la tarjeta y opinar."
            cta={`Abrir página de ${db.business.name}`}
            icon={<LogoMark size={26} />}
          />
          <Door
            href="/panel/escaner"
            step="2"
            title="Personal en caja o recepción"
            body="Escanea la tarjeta del cliente para sumar su visita o sus puntos, o descontar una sesión de su paquete."
            cta="Abrir escáner"
            icon={<IconScan />}
          />
          <Door
            href="/panel"
            step="3"
            title="Dueño"
            body="Vista Hoy, base de clientes con botón de WhatsApp, opiniones y análisis."
            cta="Abrir panel"
            icon={<IconHome />}
          />
        </div>

        <section className="mt-6 grid md:grid-cols-[1.1fr_1fr] gap-4">
          <Link
            href={altaHref(session)}
            className="group rounded-3xl bg-ambar text-noche p-6 flex flex-col justify-between min-h-[180px]"
          >
            <span className="size-12 rounded-2xl bg-noche text-white grid place-items-center">
              <IconPlus />
            </span>
            <span>
              <span className="block text-xl font-bold mt-4">Dar de alta un negocio</span>
              <span className="block text-[15px] mt-1 text-noche/80">
                Giro con su plantilla, logo, colores, menú o servicios, Wi-Fi y tarjeta. En 15 minutos, frente al dueño.
              </span>
              <span className="mt-4 inline-flex items-center gap-2 font-semibold">
                Empezar <IconArrow size={18} className="transition-transform group-hover:translate-x-1" />
              </span>
            </span>
          </Link>
          <div className="rounded-3xl bg-white border border-linea p-6">
            <h2 className="font-bold">Negocios en este prototipo</h2>
            <ul className="mt-3 divide-y divide-linea">
              {businesses.map((b) => (
                <li key={b.id}>
                  <Link href={`/l/${b.slug}`} className="flex items-center gap-3 py-3">
                    <BizLogo b={b} size={40} radius={12} />
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold truncate">{b.name}</span>
                      <span className="block text-sm text-pizarra">{GIROS[b.giro].label}</span>
                    </span>
                    <IconArrow size={18} className="text-pizarra" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-6 grid md:grid-cols-[auto_1fr] gap-6 items-center rounded-3xl bg-white border border-linea p-6">
          <div className="justify-self-center rounded-3xl border border-linea p-4 text-center">
            {origin ? <QR value={`${origin}${localUrl}`} size={150} /> : <div className="skeleton size-[150px]" />}
            <div className="text-xs text-pizarra mt-2">Stand · {db.business.name}</div>
          </div>
          <div>
            <h2 className="text-xl font-bold">Prueba el recorrido completo</h2>
            <ol className="mt-3 space-y-2 text-[15px] text-pizarra list-decimal pl-5">
              <li>Abre la página del local (o escanea este QR desde tu celular si estás en la misma red) y únete a la tarjeta.</li>
              <li>En otra pestaña abre el escáner, busca tu nombre y suma un sello: tu tarjeta se actualiza sola.</li>
              <li>Deja una opinión de 1 a 3 estrellas y mírala llegar a “Quejas sin atender” en el panel.</li>
            </ol>
            {confirming ? (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="text-sm">Se borra lo que hayas probado.</span>
                <button
                  onClick={() => {
                    reset();
                    setConfirming(false);
                  }}
                  className="h-11 px-4 rounded-full bg-alerta text-white font-semibold text-sm"
                >
                  Sí, reiniciar
                </button>
                <button onClick={() => setConfirming(false)} className="h-11 px-4 rounded-full border border-linea font-semibold text-sm">
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirming(true)}
                className="mt-5 h-11 px-4 rounded-full border border-linea font-semibold text-sm"
              >
                Reiniciar datos de demostración
              </button>
            )}
          </div>
        </section>

        <p className="mt-6 text-sm text-pizarra">
          Los datos son de demostración y viven en este navegador. Aún sin Supabase, Wallet ni hosting.
        </p>
      </main>
    </div>
  );
}

function Door({ href, step, title, body, cta, icon }: { href: string; step: string; title: string; body: string; cta: string; icon: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group rounded-3xl bg-white border border-linea p-6 flex flex-col shadow-[0_18px_40px_-28px_rgba(22,35,58,.5)] hover:border-noche/30 transition-colors"
    >
      <div className="flex items-center justify-between">
        <span className="size-12 rounded-2xl bg-crema grid place-items-center text-noche">{icon}</span>
        <span className="text-sm font-semibold text-pizarra tabular">{step}</span>
      </div>
      <h2 className="mt-5 text-lg font-bold">{title}</h2>
      <p className="mt-1 text-[15px] text-pizarra flex-1">{body}</p>
      <span className="mt-5 inline-flex items-center gap-2 font-semibold">
        {cta} <IconArrow size={18} className="transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
