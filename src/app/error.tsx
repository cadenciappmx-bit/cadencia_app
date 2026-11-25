"use client";

// Cuando una pantalla truena.
//
// Sin este archivo, Next enseña su propia pantalla: fondo blanco y
// "Application error: a client-side exception has occurred". Para el dueño eso
// es "se descompuso la app" y para su cliente, en el mostrador, es peor: no
// hay nada que tocar, ni una forma de volver.
//
// Aquí al menos hay un lugar a donde ir y un botón que vuelve a intentarlo, que
// resuelve lo más común: un dato que no llegó por un segundo de mala red.

import Link from "next/link";
import { useEffect } from "react";
import { IconAlert } from "@/components/ui/icons";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Queda en el registro del navegador y en el de Vercel, con su `digest`,
  // que es con lo que se encuentra después qué fue.
  useEffect(() => {
    console.error("[pantalla]", error.digest ?? "", error.message);
  }, [error]);

  return (
    <div className="flex-1 bg-fondo grid place-items-center px-6 py-16">
      <div className="max-w-sm text-center">
        <span className="icono-caja icono-caja-ambar mx-auto mb-5" style={{ width: 56, height: 56 }}>
          <IconAlert size={26} />
        </span>
        <h1 className="text-[24px] font-bold leading-tight">Algo se atoró aquí</h1>
        <p className="text-tinta-2 mt-2">
          No se perdió nada: los sellos, los canjes y las tarjetas de tus clientes están guardados. Vuelve a
          intentarlo.
        </p>
        <button onClick={reset} className="boton boton-principal mt-7 h-14 px-8 w-full">
          Intentar de nuevo
        </button>
        <Link href="/panel" className="mt-3 flex h-11 items-center justify-center font-semibold underline">
          Ir al inicio
        </Link>
        {error.digest && <p className="text-sm text-tinta-2 mt-6">Referencia: {error.digest}</p>}
      </div>
    </div>
  );
}
