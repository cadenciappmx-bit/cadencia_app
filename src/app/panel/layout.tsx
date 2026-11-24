"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { inIframe, useStore } from "@/lib/store";
import { Logo } from "@/components/brand/Logo";
import { IconChart, IconChat, IconHome, IconPlus, IconScan, IconSettings, IconUsers } from "@/components/ui/icons";
import { BizLogo } from "@/components/local/LocalView";
import { GIROS } from "@/lib/giros";
import { supabaseConfigured } from "@/lib/supabase/client";
import { altaHref } from "@/lib/links";

const NAV = [
  { href: "/panel", label: "Hoy", icon: IconHome },
  { href: "/panel/clientes", label: "Clientes", icon: IconUsers },
  { href: "/panel/escaner", label: "Escáner", icon: IconScan },
  { href: "/panel/opiniones", label: "Opiniones", icon: IconChat },
  { href: "/panel/analisis", label: "Análisis", icon: IconChart },
];

export default function PanelLayout({ children }: LayoutProps<"/panel">) {
  const path = usePathname();
  const {
    ready, db, businesses, setActiveBusiness, runExpirations, mode, session, authChecked, ensureOwner, enterDemo, loading,
    loadError, signOut, exitDemo, esAdmin,
  } = useStore();
  // El tablero de la plataforma solo existe para quien es de cadencia.
  const [esDeCadencia, setEsDeCadencia] = useState<string | null>(null);
  useEffect(() => {
    if (mode !== "dueno") return;
    let vivo = true;
    esAdmin().then((si) => {
      if (vivo) setEsDeCadencia(si ? "si" : "no");
    });
    return () => {
      vivo = false;
    };
  }, [mode, esAdmin]);
  const admin = mode === "dueno" && esDeCadencia === "si";
  // Un encargado entra al mismo panel, pero Ajustes no es suyo: la base no le
  // dejaría cambiar nada de ahí. Enseñarle la puerta solo sería prometerle
  // algo que al empujarla no se abre.
  const esDueno = (db.business.rol ?? "dueno") === "dueno";
  // Con sesión: el negocio real. Sin sesión: la demo con datos de prueba.
  useEffect(() => {
    if (!authChecked) return;
    if (session) ensureOwner();
    else enterDemo();
  }, [authChecked, session, ensureOwner, enterDemo]);
  const sinNegocio = mode === "dueno" && !loading && !loadError && businesses.length === 0;
  // La cuenta de la plataforma no administra ningún local: su casa es el
  // tablero, no este panel.
  const router = useRouter();
  useEffect(() => {
    if (admin && sinNegocio) router.replace("/plataforma");
  }, [admin, sinNegocio, router]);
  useEffect(() => {
    if (!ready) return;
    runExpirations();
    const t = setInterval(runExpirations, 5 * 60_000);
    return () => clearInterval(t);
  }, [ready, runExpirations]);
  // Con sesión de dueño, mientras no haya datos propios no se enseñan los de la
  // demo: se veía "Café Nogal" en la barra como si fuera su negocio.
  const suyo = mode !== "dueno" || (!loading && !loadError && businesses.length > 0);
  const titulo = suyo ? db.business.name : loadError ? "No se pudo cargar" : loading ? "Cargando…" : "Aún sin negocio";
  const open = suyo ? db.reviews.filter((r) => r.rating < db.business.reviews.threshold && !r.resolvedAt).length : 0;
  const active = (href: string) => (href === "/panel" ? path === "/panel" : path.startsWith(href));

  return (
    <div className="flex-1 flex bg-crema">
      {/* Barra lateral en escritorio */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-noche text-white p-5 sticky top-0 h-dvh">
        <Link href="/" className="text-white">
          <Logo size={30} />
        </Link>
        <div className="mt-8 rounded-2xl bg-noche-2 p-3">
          <div className="flex items-center gap-3">
            {suyo ? <BizLogo b={db.business} size={40} radius={12} fondo="#16233A" /> : <div className="size-10 rounded-xl bg-noche border border-white/15" aria-hidden />}
            <div className="min-w-0 flex-1">
              <div className="font-semibold truncate">{titulo}</div>
              {suyo && <div className="text-xs text-white/60">{GIROS[db.business.giro].label}</div>}
            </div>
          </div>
          {businesses.length > 1 && (
            <select
              aria-label="Cambiar de negocio"
              value={db.business.id}
              onChange={(e) => setActiveBusiness(e.target.value)}
              className="mt-3 w-full h-10 rounded-xl bg-noche text-white border border-white/15 px-2 text-sm"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>
        {esDueno && (
          <Link
            href={altaHref(session)}
            className="mt-3 flex items-center gap-2 h-11 px-3 rounded-xl border border-dashed border-white/25 text-white/85 hover:bg-noche-2 text-sm font-semibold"
            title="Abrir otro negocio pide un código de cadencia. Si es otra sucursal del mismo, va en Ajustes → Sucursales."
          >
            <IconPlus size={18} /> Dar de alta un negocio
          </Link>
        )}
        <nav className="mt-6 space-y-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`flex items-center gap-3 h-12 px-3 rounded-xl transition-colors ${
                active(n.href) ? "bg-white text-noche font-semibold" : "text-white/80 hover:bg-noche-2"
              }`}
            >
              <n.icon size={20} />
              <span className="flex-1">{n.label}</span>
              {n.href === "/panel/opiniones" && open > 0 && (
                <span className="text-xs font-bold bg-ambar text-noche rounded-full px-2 py-0.5">{open}</span>
              )}
            </Link>
          ))}
        </nav>
        {esDueno && (
          <Link
            href="/panel/ajustes"
            className={`mt-1 flex items-center gap-3 h-12 px-3 rounded-xl transition-colors ${
              active("/panel/ajustes") ? "bg-white text-noche font-semibold" : "text-white/80 hover:bg-noche-2"
            }`}
          >
            <IconSettings size={20} />
            <span className="flex-1">Ajustes</span>
          </Link>
        )}
        {/* Solo para la plataforma: el tablero de todos los negocios. */}
        {admin && (
          <Link
            href="/plataforma"
            className={`mt-1 flex items-center gap-3 h-12 px-3 rounded-xl transition-colors ${
              active("/plataforma") ? "bg-white text-noche font-semibold" : "text-white/80 hover:bg-noche-2"
            }`}
          >
            <IconChart size={20} />
            <span className="flex-1">cadencia</span>
          </Link>
        )}
        <div className="mt-auto space-y-1">
          {session ? (
            <div className="px-3 pb-2 text-sm">
              <div className="text-white/60 truncate" title={session.email}>
                {session.email}
              </div>
              <button onClick={() => signOut()} className="mt-1 underline text-white/80">
                Cerrar sesión
              </button>
            </div>
          ) : (
            supabaseConfigured && (
              <Link href="/cuenta" className="flex items-center gap-3 h-11 px-3 rounded-xl bg-ambar text-noche font-semibold text-sm">
                Entrar a mi negocio
              </Link>
            )
          )}
          {suyo && esDueno && (
            <>
              <Link
                href="/panel/ajustes?tab=stand"
                className="flex items-center gap-3 h-11 px-3 rounded-xl text-white/70 hover:bg-noche-2 text-sm"
              >
                Mi QR y mi stand
              </Link>
              <Link
                href={`/l/${db.business.slug}`}
                target="_blank"
                className="flex items-center gap-3 h-11 px-3 rounded-xl text-white/70 hover:bg-noche-2 text-sm"
              >
                Ver mi página del local ↗
              </Link>
            </>
          )}
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Encabezado móvil */}
        <header className="lg:hidden sticky top-0 z-30 bg-noche text-white px-4 h-14 flex items-center justify-between">
          <Link href="/" className="text-white">
            <Logo size={24} />
          </Link>
          <span className="flex items-center gap-2 min-w-0 ml-3">
          {businesses.length > 1 ? (
            <select
              aria-label="Cambiar de negocio"
              value={db.business.id}
              onChange={(e) => setActiveBusiness(e.target.value)}
              className="max-w-[48vw] h-9 rounded-full bg-noche-2 text-white border border-white/15 px-3 text-sm"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-sm text-white/75 truncate">{titulo}</span>
          )}
          {esDueno && (
            <Link
              href="/panel/ajustes"
              aria-label="Ajustes"
              className={`size-10 grid place-items-center rounded-full shrink-0 ${active("/panel/ajustes") ? "bg-white text-noche" : "text-white"}`}
            >
              <IconSettings size={20} />
            </Link>
          )}
          </span>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-6 pb-28 lg:pb-10">
          {mode === "demo" && supabaseConfigured && authChecked && !inIframe() && (
            <div className="mb-5 rounded-2xl bg-ambar-soft p-3 sm:p-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px]">
              <span className="flex-1 min-w-[200px]">
                <b>Estás viendo la demo</b> con datos de prueba.
              </span>
              {session ? (
                <button onClick={exitDemo} className="h-10 px-4 rounded-full bg-noche text-white font-semibold inline-flex items-center text-sm">
                  Salir de la demo
                </button>
              ) : (
                <Link href="/cuenta" className="h-10 px-4 rounded-full bg-noche text-white font-semibold inline-flex items-center text-sm">
                  Entrar a mi negocio
                </Link>
              )}
            </div>
          )}
          {loadError ? (
            <div className="rounded-3xl bg-white border border-linea p-8 text-center">
              <h1 className="text-xl font-bold">No pudimos cargar tu negocio</h1>
              <p className="text-pizarra mt-1">{loadError}</p>
              <button onClick={() => location.reload()} className="mt-5 h-12 px-6 rounded-full bg-noche text-white font-semibold">
                Reintentar
              </button>
            </div>
          ) : sinNegocio ? (
            <div className="rounded-3xl bg-white border border-linea p-8 text-center max-w-lg mx-auto">
              {/* La cuenta de la plataforma no tiene negocio ni lo necesita:
                  lo suyo es el tablero, y en celular no hay barra lateral. */}
              <h1 className="text-2xl font-bold">Bienvenido a cadencia</h1>
              <p className="text-pizarra mt-2">Tu cuenta está lista. Ahora da de alta tu negocio: giro, marca, menú y tarjeta, en unos 15 minutos.</p>
              <Link href="/alta" className="mt-6 inline-flex h-14 px-8 items-center rounded-full bg-noche text-white font-semibold">
                Dar de alta mi negocio
              </Link>
              {/* Aquí cae también quien fue invitado a trabajar en el negocio
                  de alguien más: acaba de crear su cuenta y lo que trae en la
                  mano no es un negocio, es un código. */}
              <p className="text-[15px] text-pizarra mt-5">
                ¿Te invitaron a un negocio?{" "}
                <Link href="/invitacion" className="underline font-semibold text-noche">
                  Escribe tu código
                </Link>
              </p>
              <p className="text-sm text-pizarra mt-4">Sesión: {session?.email}</p>
            </div>
          ) : ready ? (
            children
          ) : (
            <div className="space-y-4" aria-busy="true">
              <div className="skeleton h-10 w-48" />
              <div className="skeleton h-32" />
              <div className="skeleton h-32" />
            </div>
          )}
        </main>

        {/* Navegación inferior en celular */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-linea grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] ${
                active(n.href) ? "text-noche font-semibold" : "text-pizarra"
              }`}
            >
              {n.href === "/panel/escaner" ? (
                <span className="size-11 -mt-5 rounded-full bg-ambar text-noche grid place-items-center shadow-lg">
                  <n.icon size={22} />
                </span>
              ) : (
                <n.icon size={22} />
              )}
              {n.label}
              {n.href === "/panel/opiniones" && open > 0 && (
                <span className="absolute top-2 right-[22%] size-2.5 rounded-full bg-ambar" />
              )}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
