"use client";

// Bajar una tabla para abrirla en Excel.
//
// Es un CSV, que Excel abre de doble clic, y lleva dos cuidados que parecen
// manías y no lo son:
//
//   · La marca de orden de bytes al principio (ese "﻿"). Sin ella, Excel
//     en Windows lee el archivo como latin-1 y los acentos salen rotos:
//     "Lucía" se convierte en "LucÃ­a". Es el primer reclamo que llega.
//   · Las fechas y los números van como texto con comillas. Excel adivina
//     formatos y un código de cliente como 006308 se le queda en 6308.

export type Celda = string | number | null | undefined;

function aCsv(filas: Celda[][]): string {
  return filas
    .map((f) => f.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function descargarCsv(nombre: string, filas: Celda[][]) {
  const blob = new Blob(["﻿" + aCsv(filas)], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre.endsWith(".csv") ? nombre : `${nombre}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Día y hora en columnas aparte: así Excel los ordena y los agrupa bien. */
export const diaDe = (iso: string) => new Date(iso).toLocaleDateString("es-MX");
export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
