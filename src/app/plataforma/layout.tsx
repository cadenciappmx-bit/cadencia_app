"use client";

// La plataforma tiene su propia casa, fuera del panel de un negocio.
//
// Antes vivía dentro de /panel y pasaba lo peor que puede pasar: el panel,
// al no haber negocio, enseñaba su pantalla de bienvenida y se tragaba el
// tablero. Además esta cuenta no administra un local: no tiene por qué ver
// escáner, clientes ni "da de alta tu negocio".

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { Logo } from "@/components/brand/Logo";

export default function PlataformaLayout({ children }: LayoutProps<"/plataforma">) {
  const { session, authChecked, ensureOwner, signOut, mode } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (!authChecked) return;
    if (!session) router.replace("/cuenta?siguiente=/plataforma");
    else ensureOwner();
  }, [authChecked, session, ensureOwner, router]);

  // Los datos del dueño se piden arriba; el tablero se pinta cuando ya están.
  const listo = mode === "dueno";

  if (!authChecked || !session) return <div className="flex-1" aria-busy="true" />;

  return (
    <div className="flex-1 flex flex-col bg-crema min-h-dvh">
      <header className="bg-noche text-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <Link href="/plataforma" className="text-white flex items-center gap-2">
            <Logo size={24} />
            <span className="text-sm text-white/60">plataforma</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-white/60 truncate max-w-[40vw]" title={session.email}>
              {session.email}
            </span>
            <button onClick={() => signOut()} className="underline text-white/80">
              Salir
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1 w-full">{listo ? children : <div className="p-8 text-pizarra">Un momento…</div>}</main>
    </div>
  );
}
