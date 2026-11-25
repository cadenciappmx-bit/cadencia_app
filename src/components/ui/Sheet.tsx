"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// Hoja inferior (bottom sheet) accesible para el celular.
//
// Va colgada del <body> y no de donde se escribe, y eso no es manía: la hoja
// se abre dentro de la pantalla del panel, que viene envuelta en `.anim-funde`.
// Una animación de opacidad crea un contexto de apilamiento aunque termine en
// opacidad 1, y dentro de ese contexto el `z-50` de la hoja deja de valer
// frente al mundo: lo que manda es el `z-index` del envoltorio, que no tiene.
// Resultado, antes de esto: la barra flotante de abajo quedaba *encima* de la
// hoja y se comía su botón principal en un celular. Colgándola del <body>, la
// hoja vuelve a estar donde se ve.
//
// Es pariente de la regla de la barra de guardar: un envoltorio animado cambia
// lo que significan `fixed` y `z-index` adentro.

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  // El portal necesita el documento, que en el servidor no existe.
  const [montado, setMontado] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMontado(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !montado) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button className="velo" onClick={onClose} aria-label="Cerrar" />
      <div className="hoja relative w-full max-w-md p-6 pb-[max(32px,env(safe-area-inset-bottom))]">
        <div className="asa sm:hidden" />
        <h2 className="text-lg font-bold">{title}</h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
