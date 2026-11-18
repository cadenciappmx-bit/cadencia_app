"use client";

import { useEffect } from "react";

// Hoja inferior (bottom sheet) accesible para el celular.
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
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 bg-noche/40" onClick={onClose} aria-label="Cerrar" />
      <div className="relative w-full max-w-md bg-white rounded-t-[28px] sm:rounded-[28px] p-6 pb-8 anim-sube">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-linea sm:hidden" />
        <h2 className="text-lg font-bold">{title}</h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
