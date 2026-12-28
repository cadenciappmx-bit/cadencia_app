"use client";

import { use, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import { LogoMark } from "@/components/brand/Logo";
import { CargaMarca, useCarga } from "@/components/brand/CargaMarca";

// El armazón de la página del local. Antes era el layout mismo, pero un
// layout de cliente no puede declarar metadatos, y sin metadatos el enlace de
// un negocio se comparte sin nombre ni imagen. Ahora el layout es de servidor
// —ahí viven los metadatos— y renderiza esto.
export function LocalShell({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  // El registro se pinta sobre el color de cadencia, con el formulario en un
  // recuadro blanco encima. El resto del local es blanco, como siempre.
  const registro = (usePathname() ?? "").endsWith("/unirme");
  const { ready, db, ensurePublic, loadError, mode, businesses, tap } = useStore();
  const b = db.business;

  // Negocios de la demo: datos de prueba. Negocios reales: se cargan del servidor.
  useEffect(() => {
    ensurePublic(slug);
  }, [slug, ensurePublic]);

  // Una apertura por visita y por negocio: es el denominador para saber
  // cuántos de los que tocan el stand terminan uniéndose.
  useEffect(() => {
    if (!ready || b.slug !== slug) return;
    const key = `cadencia.abierto.${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    tap("abrir");
  }, [ready, b.slug, slug, tap]);

  // El registro es la puerta de entrada del cliente: ahí la marca se arma
  // mientras llega la página del local, sin esqueleto antes. En el resto de
  // las pantallas del local sí hay esqueleto, porque ya se viene de dentro.
  const asentado = (ready && b.slug === slug) || Boolean(loadError);
  const cargando = useCarga(asentado);

  const contenido = (() => {
  if (loadError === "notfound" || (mode === "demo" && ready && !businesses.some((x) => x.slug === slug))) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-bold">No encontramos este local</h1>
        <p className="text-tinta-2 mt-2">Revisa el enlace o vuelve a tocar el stand.</p>
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-bold">No pudimos cargar la página</h1>
        <p className="text-tinta-2 mt-2">Revisa tu conexión e inténtalo de nuevo.</p>
        <button onClick={() => location.reload()} className="boton boton-principal mt-5 h-12 px-6">
          Reintentar
        </button>
      </div>
    );
  }

  if (!ready || b.slug !== slug) {
    // En el registro no hay esqueleto: la portada está encima y lo único que
    // se vería de él es un parpadeo gris antes de la marca.
    return registro ? (
      <div className="flex-1 bg-noche" />
    ) : (
      <div className="siempre-claro mx-auto w-full max-w-md p-5 space-y-4" aria-busy="true" aria-label="Cargando">
        <div className="skeleton h-44 rounded-[var(--r-tarjeta)]" />
        <div className="skeleton h-16 rounded-[var(--r-tarjeta)]" />
        <div className="grid grid-cols-2 gap-3">
          <div className="skeleton h-24 rounded-[var(--r-tarjeta)]" />
          <div className="skeleton h-24 rounded-[var(--r-tarjeta)]" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`siempre-claro flex-1 flex flex-col ${registro ? "!bg-noche" : "sm:!bg-crema"}`}
      style={
        {
          "--biz": b.brand.primary,
          "--biz-on": b.brand.onPrimary,
          "--biz-accent": b.brand.accent,
        } as React.CSSProperties
      }
    >
      <div
        className={`mx-auto w-full max-w-md flex-1 flex flex-col ${
          registro ? "" : "bg-white sm:my-6 sm:rounded-[var(--r-bloque)] sm:overflow-hidden sm:shadow-[var(--sombra-3)] sm:border sm:border-linea"
        }`}
      >
        <div className="flex-1">{children}</div>
        <footer
          className={`py-5 text-center text-xs flex items-center justify-center gap-1.5 ${registro ? "text-white/60" : "text-tinta-2"}`}
        >
          <LogoMark size={14} /> Hecho con cadencia
        </footer>
      </div>
    </div>
  );
  })();

  // La portada va fuera de todas las ramas y en el mismo lugar del árbol: si
  // estuviera dentro, al terminar de cargar React la montaría de nuevo y la
  // animación volvería a empezar.
  return (
    <>
      {contenido}
      {registro && cargando && <CargaMarca listo={asentado} noche mensaje="Preparando tu tarjeta…" />}
    </>
  );
}
