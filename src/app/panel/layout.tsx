"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { Logo } from "@/components/brand/Logo";
import { IconChart, IconChat, IconHome, IconPlus, IconScan, IconSettings, IconUsers } from "@/components/ui/icons";
import { BizLogo } from "@/components/local/LocalView";
import { GIROS } from "@/lib/giros";

const NAV = [
  { href: "/panel", label: "Hoy", icon: IconHome },
  { href: "/panel/clientes", label: "Clientes", icon: IconUsers },
  { href: "/panel/escaner", label: "Escáner", icon: IconScan },
  { href: "/panel/opiniones", label: "Opiniones", icon: IconChat },
  { href: "/panel/analisis", label: "Análisis", icon: IconChart },
];

export default function PanelLayout({ children }: LayoutProps<"/panel">) {
  const path = usePathname();
  const { ready, db, businesses, setActiveBusiness, runExpirations } = useStore();
  useEffect(() => {
    if (!ready) return;
    runExpirations();
    const t = setInterval(runExpirations, 5 * 60_000);
    return () => clearInterval(t);
  }, [ready, runExpirations]);
  const open = db.reviews.filter((r) => r.rating < db.business.reviews.threshold && !r.resolvedAt).length;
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
            <BizLogo b={db.business} size={40} radius={12} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold truncate">{db.business.name}</div>
              <div className="text-xs text-white/60">{GIROS[db.business.giro].label}</div>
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
        <Link
          href="/alta"
          className="mt-3 flex items-center gap-2 h-11 px-3 rounded-xl border border-dashed border-white/25 text-white/85 hover:bg-noche-2 text-sm font-semibold"
        >
          <IconPlus size={18} /> Dar de alta un negocio
        </Link>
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
        <Link
          href="/panel/ajustes"
          className={`mt-1 flex items-center gap-3 h-12 px-3 rounded-xl transition-colors ${
            active("/panel/ajustes") ? "bg-white text-noche font-semibold" : "text-white/80 hover:bg-noche-2"
          }`}
        >
          <IconSettings size={20} />
          <span className="flex-1">Ajustes</span>
        </Link>
        <div className="mt-auto space-y-1">
          <Link
            href={`/l/${db.business.slug}`}
            target="_blank"
            className="flex items-center gap-3 h-11 px-3 rounded-xl text-white/70 hover:bg-noche-2 text-sm"
          >
            Ver mi página del local ↗
          </Link>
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
            <span className="text-sm text-white/75 truncate">{db.business.name}</span>
          )}
          <Link
            href="/panel/ajustes"
            aria-label="Ajustes"
            className={`size-10 grid place-items-center rounded-full shrink-0 ${active("/panel/ajustes") ? "bg-white text-noche" : "text-white"}`}
          >
            <IconSettings size={20} />
          </Link>
          </span>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-6 pb-28 lg:pb-10">
          {ready ? (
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
