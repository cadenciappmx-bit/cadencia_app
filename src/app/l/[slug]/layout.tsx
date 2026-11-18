"use client";

import { use, useEffect } from "react";
import { useStore } from "@/lib/store";
import { LogoMark } from "@/components/brand/Logo";

export default function LocalLayout({ children, params }: LayoutProps<"/l/[slug]">) {
  const { slug } = use(params);
  const { ready, db, businesses, activateBySlug } = useStore();
  const b = db.business;
  const exists = businesses.some((x) => x.slug === slug);

  // Abrir la página de un local lo vuelve el negocio activo.
  useEffect(() => {
    if (ready && exists && b.slug !== slug) activateBySlug(slug);
  }, [ready, exists, slug, b.slug, activateBySlug]);

  if (!ready || (exists && b.slug !== slug)) {
    return (
      <div className="mx-auto w-full max-w-md p-5 space-y-4" aria-busy="true">
        <div className="skeleton h-44" />
        <div className="skeleton h-16" />
        <div className="grid grid-cols-2 gap-3">
          <div className="skeleton h-24" />
          <div className="skeleton h-24" />
        </div>
      </div>
    );
  }

  if (b.slug !== slug) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-bold">No encontramos este local</h1>
        <p className="text-pizarra mt-2">Revisa el enlace o vuelve a tocar el stand.</p>
      </div>
    );
  }

  return (
    <div
      className="flex-1 flex flex-col bg-white sm:bg-crema"
      style={
        {
          "--biz": b.brand.primary,
          "--biz-on": b.brand.onPrimary,
          "--biz-accent": b.brand.accent,
        } as React.CSSProperties
      }
    >
      <div className="mx-auto w-full max-w-md flex-1 flex flex-col bg-white sm:my-6 sm:rounded-[32px] sm:overflow-hidden sm:shadow-[0_30px_60px_-30px_rgba(22,35,58,.35)]">
        <div className="flex-1">{children}</div>
        <footer className="py-5 text-center text-xs text-pizarra flex items-center justify-center gap-1.5">
          <LogoMark size={14} /> Hecho con cadencia
        </footer>
      </div>
    </div>
  );
}
