"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { inIframe, entrarYVolver, useStore } from "@/lib/store";
import { Logo } from "@/components/brand/Logo";
import { IconChart, IconChat, IconHome, IconList, IconPlus, IconScan, IconSettings, IconUsers } from "@/components/ui/icons";
import { useNativo } from "@/lib/nativo";
import { BizLogo } from "@/components/local/LocalView";
import { GIROS } from "@/lib/giros";
import { supabaseConfigured } from "@/lib/supabase/client";
import { altaHref } from "@/lib/links";
import { Cabecera } from "@/components/ui/Cabecera";
import { Sheet } from "@/components/ui/Sheet";
import { CargaMarca, useCarga } from "@/components/brand/CargaMarca";
import { TemaBoton } from "@/components/panel/TemaSwitch";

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
    loadError, signOut, exitDemo, esAdmin, demoPedida,
    lotesDisponible,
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
  // Sellar en grupo viene apagado para todos; solo aparece en el menú de
  // quien lo tenga encendido. Se pregunta una vez por negocio.
  const [tieneLotes, setTieneLotes] = useState(false);
  useEffect(() => {
    if (mode !== "dueno") return;
    let vivo = true;
    Promise.resolve(lotesDisponible()).then((r) => {
      if (vivo) setTieneLotes(Boolean(r?.ok));
    });
    return () => {
      vivo = false;
    };
  }, [mode, db.business.id, lotesDisponible]);
  const conLotes = mode === "dueno" && tieneLotes;
  // En la barra lateral hay un "Cerrar sesión", pero esa barra no existe en
  // celular: hasta hoy, quien entraba desde el teléfono no tenía por dónde
  // salir. Esta hoja es esa puerta, y vive en el encabezado para que se
  // alcance desde cualquier pantalla, también siendo encargado (que no ve
  // Ajustes).
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const nativo = useNativo();
  // Un encargado entra al mismo panel, pero Ajustes no es suyo: la base no le
  // dejaría cambiar nada de ahí. Enseñarle la puerta solo sería prometerle
  // algo que al empujarla no se abre.
  const esDueno = (db.business.rol ?? "dueno") === "dueno";
  // Con sesión: el negocio real. La demo, solo si esta pestaña la pidió.
  //
  // Antes, no tener sesión bastaba para enseñarla. A una cafetería se le cerró
  // la sesión, su escáner se volvió el de "Café Nogal" sin que se notara, y
  // tres días contestó "no reconocimos ese código" a clientes de verdad.
  const router = useRouter();
  const sinSesion = !demoPedida && !session;
  useEffect(() => {
    if (demoPedida) enterDemo();
    else if (!authChecked) return;
    else if (session) ensureOwner();
    else router.replace(entrarYVolver(path));
  }, [demoPedida, authChecked, session, ensureOwner, enterDemo, router, path]);
  const sinNegocio = mode === "dueno" && !loading && !loadError && businesses.length === 0;
  // La cuenta de la plataforma no administra ningún local: su casa es el
  // tablero, no este panel.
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
  const suyo = !sinSesion && (mode !== "dueno" || (!loading && !loadError && businesses.length > 0));
  const titulo = suyo ? db.business.name : loadError ? "No se pudo cargar" : loading ? "Cargando…" : "Aún sin negocio";
  const open = suyo ? db.reviews.filter((r) => r.rating < db.business.reviews.threshold && !r.resolvedAt).length : 0;
  const active = (href: string) => (href === "/panel" ? path === "/panel" : path.startsWith(href));

  // La puerta de entrada: la marca armándose mientras llegan los datos. No
  // hay esqueleto antes —el esqueleto sirve para una pantalla que ya
  // conoces— y no se vuelve a ver al moverse entre secciones, porque este
  // armazón se monta una vez por carga de página.
  const asentado = !sinSesion && (ready || Boolean(loadError) || sinNegocio);
  const cargando = useCarga(asentado);

  return (
    <div className="flex-1 flex bg-fondo">
      {/* Barra lateral en escritorio */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col fondo-noche luz-cabecera grano text-white p-5 sticky top-0 h-dvh">
        <div className="sobre-luz flex flex-col h-full">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="inline-flex items-center h-11 text-white" aria-label="Inicio">
              <Logo size={30} />
            </Link>
            <TemaBoton sobreAzul />
          </div>
          <div className="mt-8 tarjeta-oscura p-3">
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
              className="lado-item mt-3 flex items-center gap-2 h-11 px-3 rounded-2xl border border-dashed border-white/25 text-white/85 hover:bg-white/10 text-sm font-semibold"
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
                aria-current={active(n.href) ? "page" : undefined}
                className={`lado-item relative flex items-center gap-3 h-12 px-3 rounded-2xl ${
                  active(n.href) ? "bg-white text-noche font-semibold shadow-[var(--sombra-2)]" : "text-white/80 hover:bg-white/10"
                }`}
              >
                {active(n.href) && <span className="absolute -left-5 top-1/2 -translate-y-1/2 h-6 w-1 rounded-full bg-ambar" aria-hidden />}
                <n.icon size={20} />
                <span className="flex-1">{n.label}</span>
                {n.href === "/panel/opiniones" && open > 0 && (
                  <span className="boton boton-ambar text-xs px-2 py-0.5">{open}</span>
                )}
              </Link>
            ))}
          </nav>
          {conLotes && (
            <Link
              href="/panel/lotes"
              aria-current={active("/panel/lotes") ? "page" : undefined}
              className={`lado-item relative mt-1 flex items-center gap-3 h-12 px-3 rounded-2xl ${
                active("/panel/lotes") ? "bg-white text-noche font-semibold shadow-[var(--sombra-2)]" : "text-white/80 hover:bg-white/10"
              }`}
            >
              {active("/panel/lotes") && <span className="absolute -left-5 top-1/2 -translate-y-1/2 h-6 w-1 rounded-full bg-ambar" aria-hidden />}
              <IconList size={20} />
              <span className="flex-1">Sellar en grupo</span>
            </Link>
          )}
          {esDueno && (
            <Link
              href="/panel/ajustes"
              aria-current={active("/panel/ajustes") ? "page" : undefined}
              className={`lado-item relative mt-1 flex items-center gap-3 h-12 px-3 rounded-2xl ${
                active("/panel/ajustes") ? "bg-white text-noche font-semibold shadow-[var(--sombra-2)]" : "text-white/80 hover:bg-white/10"
              }`}
            >
              {active("/panel/ajustes") && <span className="absolute -left-5 top-1/2 -translate-y-1/2 h-6 w-1 rounded-full bg-ambar" aria-hidden />}
              <IconSettings size={20} />
              <span className="flex-1">Ajustes</span>
            </Link>
          )}
          {/* Solo para la plataforma: el tablero de todos los negocios. */}
          {admin && (
            <Link
              href="/plataforma"
              className={`lado-item mt-1 flex items-center gap-3 h-12 px-3 rounded-2xl ${
                active("/plataforma") ? "bg-white text-noche font-semibold shadow-[var(--sombra-2)]" : "text-white/80 hover:bg-white/10"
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
                <Link href="/cuenta" className="boton boton-ambar h-11 px-4 text-sm w-full">
                  Entrar a mi negocio
                </Link>
              )
            )}
            {suyo && esDueno && (
              <>
                <Link href="/panel/ajustes?tab=stand" className="lado-item flex items-center gap-3 h-11 px-3 rounded-2xl text-white/70 hover:bg-white/10 text-sm">
                  Mi QR y mi stand
                </Link>
                <Link href={`/l/${db.business.slug}`} target="_blank" className="lado-item flex items-center gap-3 h-11 px-3 rounded-2xl text-white/70 hover:bg-white/10 text-sm">
                  Ver mi página del local ↗
                </Link>
              </>
            )}
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Encabezado móvil: el azul de la marca, cerrado con su onda. */}
        <header className="lg:hidden">
          <Cabecera alto="px-4 pt-[max(12px,env(safe-area-inset-top))] pb-11 flex items-center justify-between gap-3">
            {/* En la web el logo lleva a la portada. Dentro de la app no
                lleva a ningún lado: ahí no hay portada a la que ir. */}
            {nativo ? (
              <span className="inline-flex items-center h-11 shrink-0 text-white">
                <Logo size={24} />
              </span>
            ) : (
              <Link href="/" className="inline-flex items-center h-11 shrink-0 text-white" aria-label="Inicio">
                <Logo size={24} />
              </Link>
            )}
            {/* Un solo botón, como en cualquier app del teléfono.
                Antes aquí venían cuatro: tema, selector de negocio, cuenta y
                ajustes. En una pantalla de teléfono no caben —el nombre del
                negocio salía cortado a media palabra— y ninguno es de los que
                se tocan a cada rato. Todos viven ahora en la hoja. */}
            <button
              type="button"
              onClick={() => setCuentaAbierta(true)}
              aria-label="Mi cuenta y ajustes"
              className="shrink-0 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 transition-colors p-0.5"
            >
              <BizLogo b={db.business} size={36} radius={999} fondo="#16233A" />
            </button>
          </Cabecera>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 pt-5 lg:pt-8 pb-[calc(104px+env(safe-area-inset-bottom))] lg:pb-12">
          {mode === "demo" && !sinSesion && supabaseConfigured && authChecked && !inIframe() && (
            <div className="nota nota-ambar mb-5 px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 cuerpo">
              <span className="flex-1 min-w-[180px]">
                <b>Estás viendo la demo</b> con datos de prueba.
              </span>
              {session ? (
                <button onClick={exitDemo} className="boton boton-principal h-9 px-4 text-sm">
                  Salir de la demo
                </button>
              ) : (
                <Link href="/cuenta" className="boton boton-principal h-9 px-4 text-sm">
                  Entrar a mi negocio
                </Link>
              )}
            </div>
          )}
          {sinSesion ? null : loadError ? (
            <div className="bloque p-8 text-center">
              <h1 className="titulo-bloque">No pudimos cargar tu negocio</h1>
              <p className="text-tinta-2 mt-1">{loadError}</p>
              <button onClick={() => location.reload()} className="boton boton-principal mt-5 h-12 px-6">
                Reintentar
              </button>
            </div>
          ) : sinNegocio ? (
            <div className="bloque p-8 text-center max-w-lg mx-auto">
              {/* La cuenta de la plataforma no tiene negocio ni lo necesita:
                  lo suyo es el tablero, y en celular no hay barra lateral. */}
              <h1 className="text-2xl font-bold">Bienvenido a cadencia</h1>
              <p className="text-tinta-2 mt-2">Tu cuenta está lista. Ahora da de alta tu negocio: giro, marca, menú y tarjeta, en unos 15 minutos.</p>
              <Link href="/alta" className="boton boton-principal mt-6 h-14 px-8">
                Dar de alta mi negocio
              </Link>
              {/* Aquí cae también quien fue invitado a trabajar en el negocio
                  de alguien más: acaba de crear su cuenta y lo que trae en la
                  mano no es un negocio, es un código. */}
              <p className="text-[15px] text-tinta-2 mt-5">
                ¿Te invitaron a un negocio?{" "}
                <Link href="/invitacion" className="underline font-semibold text-tinta">
                  Escribe tu código
                </Link>
              </p>
              <p className="text-sm text-tinta-2 mt-4">Sesión: {session?.email}</p>
            </div>
          ) : ready ? (
            <div className="anim-funde" key={path}>
              {/* La cuenta en pausa se avisa en todas las pantallas, no solo
                  cuando falla un sello. Enterarse por un error parece que el
                  sistema se descompuso; esto dice qué pasa y qué hacer. */}
              {suyo && db.business.activo === false && (
                <div className="nota nota-alerta p-4 mb-5" role="status">
                  <p className="font-semibold">Tu cuenta está en pausa</p>
                  <p className="text-sm mt-1">
                    Puedes ver tus clientes, tus números y todo tu historial, pero no se puede sellar, canjear ni
                    inscribir gente nueva, y tu página del local no abre. <b>No se ha borrado nada</b> y al
                    reactivarla todo sigue donde estaba. Escríbenos para reactivarla.
                  </p>
                </div>
              )}
              {children}
            </div>
          ) : null}
        </main>

        {/* Navegación inferior en celular: flota, no toca los bordes. */}
        <Sheet open={cuentaAbierta} onClose={() => setCuentaAbierta(false)} title="Mi cuenta">
          <div className="flex items-center gap-3">
            <BizLogo b={db.business} size={48} radius={999} />
            <div className="min-w-0">
              <p className="font-semibold truncate">{db.business.name}</p>
              <p className="text-tinta-2 text-sm break-all">{session?.email ?? "Estás viendo la demo"}</p>
            </div>
          </div>

          {/* Con varios negocios, cambiar de uno a otro es lo primero que se
              viene a buscar aquí. Con uno solo no se enseña: no hay a dónde ir. */}
          {businesses.length > 1 && (
            <label className="block mt-5">
              <span className="block text-sm font-semibold mb-1">Negocio</span>
              <select
                value={db.business.id}
                onChange={(e) => {
                  setActiveBusiness(e.target.value);
                  setCuentaAbierta(false);
                }}
                className="input"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="mt-5 flex items-center justify-between gap-3">
            <span className="font-semibold">Tema</span>
            <TemaBoton />
          </div>

          {esDueno && (
            <Link
              href="/panel/ajustes"
              onClick={() => setCuentaAbierta(false)}
              className="boton boton-suave mt-5 h-12 px-5 w-full"
            >
              <IconSettings size={20} /> Ajustes del negocio
            </Link>
          )}

          {session ? (
            <button
              onClick={() => {
                setCuentaAbierta(false);
                signOut();
              }}
              className="mt-2 h-12 px-5 w-full rounded-full font-semibold border border-borde text-tinta-2 hover:bg-superficie-2"
            >
              Cerrar sesión
            </button>
          ) : (
            <Link
              href="/cuenta"
              onClick={() => setCuentaAbierta(false)}
              className="boton boton-principal mt-2 h-12 px-5 w-full"
            >
              Entrar a mi negocio
            </Link>
          )}
        </Sheet>

        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pointer-events-none">
          <div className="nav-flota pointer-events-auto grid grid-cols-5 max-w-md mx-auto">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                data-puesta={active(n.href) ? "si" : "no"}
                aria-current={active(n.href) ? "page" : undefined}
                className="nav-item flex flex-col items-center justify-center gap-1 h-[66px] text-[11px]"
              >
                {n.href === "/panel/escaner" ? (
                  <span className="nav-escaner size-12 -mt-7 rounded-full grid place-items-center">
                    <n.icon size={23} />
                  </span>
                ) : (
                  <n.icon size={22} />
                )}
                <span className={n.href === "/panel/escaner" ? "-mt-0.5" : ""}>{n.label}</span>
                {n.href === "/panel/opiniones" && open > 0 && (
                  <span className="absolute top-2.5 right-[24%] size-2.5 rounded-full bg-ambar ring-2 ring-[var(--superficie)]" />
                )}
              </Link>
            ))}
          </div>
        </nav>
      </div>

      {cargando && <CargaMarca listo={asentado} mensaje="Preparando tu espacio…" />}
    </div>
  );
}
