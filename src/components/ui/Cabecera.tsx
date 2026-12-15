"use client";

// La cabecera azul con la que abre cada pantalla.
//
// Tres cosas pasan aquí y ninguna es decorado gratuito:
//
//  · La onda de abajo. Es un SVG y no un border-radius porque la curva es
//    una S, y un radio solo sabe hacer domos. Va pintada del color del
//    fondo, así que es el fondo el que muerde el azul, no un borde nuevo.
//  · El punto ámbar con su arco. Es el símbolo de cadencia hecho objeto:
//    el mismo punto que cierra la "C" del logo, en grande, detrás de todo.
//  · El grano y la luz. Sobre un azul de 200 px de alto, un degradado liso
//    se bandea en pantallas de 8 bits; el grano al 1.6% lo rompe.
//
// Nada de esto captura clics: todo va detrás, con pointer-events: none.

import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { IconBack } from "@/components/ui/icons";
import { useNativo } from "@/lib/nativo";
import { TemaBoton } from "@/components/panel/TemaSwitch";

/** La curva que cierra el azul. Pintada del color del fondo de la página. */
export function Onda({ className = "onda", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 390 34" preserveAspectRatio="none" aria-hidden="true">
      {/* Baja por la izquierda, sube hacia la derecha: la misma inclinación
          que lleva la "C" del logo. */}
      <path d="M0 34 V14 C70 30 150 34 232 20 C300 8 346 2 390 6 V34 Z" fill="currentColor" />
    </svg>
  );
}

export function Cabecera({
  children,
  orbe = true,
  className = "",
  alto = "",
}: {
  children: ReactNode;
  /** El punto ámbar con su arco. Se apaga donde estorbaría al contenido. */
  orbe?: boolean;
  className?: string;
  alto?: string;
}) {
  return (
    <div className={`cabecera luz-cabecera grano ${className}`}>
      {orbe && (
        <>
          <span className="arco arco-claro hidden sm:block" style={{ width: 420, height: 420, right: -150, top: -230 }} aria-hidden />
          <span className="arco arco-claro" style={{ width: 230, height: 230, right: -70, top: -120 }} aria-hidden />
        </>
      )}
      <div className={`sobre-luz ${alto}`}>{children}</div>
      <Onda />
      {/* El punto va después de la onda para quedar encima de ella: medio
          dentro del azul y medio fuera, que es donde se ve que flota. */}
      {orbe && <span className="orbe" style={{ width: 42, height: 42, right: 26, bottom: -10, zIndex: 3 }} aria-hidden />}
    </div>
  );
}

/** El adorno del pie: la misma curva de la cabecera, abajo a la derecha.
 *
 *  Cierra la pantalla por donde la abrió la cabecera, que es lo que hace que
 *  un formulario suelto se lea como una página y no como un recorte. */
export function AdornoPie() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 overflow-hidden" aria-hidden>
      <svg className="absolute bottom-0 right-0 w-[150%] max-w-none" viewBox="0 0 390 160" preserveAspectRatio="none">
        <path d="M120 160 C190 96 268 112 390 58 V160 Z" fill="var(--noche)" opacity=".92" />
        <path d="M232 160 C286 128 330 134 390 108 V160 Z" fill="var(--noche-bajo)" opacity=".5" />
      </svg>
      <span className="arco absolute" style={{ width: 200, height: 200, left: -80, bottom: -110 }} />
    </div>
  );
}

/** Un marco de pantalla completa con su cabecera curva: lo que usan las
 *  páginas sueltas (cuenta, invitación, soporte) para no inventar cada una
 *  su propio encabezado. */
export function Pantalla({
  atras,
  pie = true,
  children,
  ancho = "max-w-md",
}: {
  /** A dónde vuelve la flecha. Sin esto no hay flecha: una flecha a una
   *  página que la persona nunca vio se lee como un botón de administrador.
   *
   *  Dentro de la app tampoco hay flecha cuando lleva a la portada: el dueño
   *  abrió la app de su negocio y no tiene por qué acabar en la página de
   *  ventas. La app es el acceso, no el sitio. */
  atras?: { href: string; label?: string };
  pie?: boolean;
  children: ReactNode;
  ancho?: string;
}) {
  const nativo = useNativo();
  return (
    <div className="flex-1 bg-fondo relative overflow-hidden flex flex-col">
      <Cabecera alto={`${ancho} mx-auto w-full px-5 pt-[max(16px,env(safe-area-inset-top))] pb-12 flex items-center gap-3`}>
        {atras && !(nativo && atras.href === "/") && (
          <Link
            href={atras.href}
            aria-label={atras.label ?? "Volver"}
            className="size-10 grid place-items-center rounded-full bg-white/10 border border-white/20 text-white shrink-0 transition-colors hover:bg-white/20"
          >
            <IconBack size={20} />
          </Link>
        )}
        {/* El logo lleva a la portada —menos dentro de la app, donde no hay
            portada a la que ir: ahí es la marca y ya. Es la misma regla que
            la flecha de arriba. */}
        {nativo ? (
          <span className="inline-flex items-center h-11 text-white"><Logo size={24} /></span>
        ) : (
          <Link href="/" className="inline-flex items-center h-11 text-white" aria-label="Inicio"><Logo size={24} /></Link>
        )}
        {/* El cambio de tema, desde la primera pantalla. */}
        <TemaBoton sobreAzul className="ml-auto" />
      </Cabecera>
      <main className={`${ancho} mx-auto w-full px-5 pt-7 pb-16 relative z-10 flex-1`}>{children}</main>
      {pie && <AdornoPie />}
    </div>
  );
}
