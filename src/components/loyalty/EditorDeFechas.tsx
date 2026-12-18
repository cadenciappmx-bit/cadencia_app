"use client";

// El editor de fechas especiales, sin saber de dónde salen los datos.
//
// Lo usan dos pantallas con la misma forma y distinta fuente: el cliente desde
// su tarjeta (con su token) y el mostrador desde la ficha del cliente (con la
// sesión del negocio). Por eso aquí no hay llamadas: recibe la lista y las dos
// acciones, y se dedica a pintar.
//
// De la otra persona se pide lo mínimo —cómo le dicen y el día—. Nunca su
// teléfono ni su nombre completo: es gente que no dio su permiso.

import { useState } from "react";
import { IconCalendar, IconPlus, IconTrash } from "@/components/ui/icons";
import type { FechaEspecial } from "@/lib/types";

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// Febrero llega a 29: alguien nació ese día y su fecha existe.
export const DIAS_DEL_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const diaYMes = (f: { mes: number; dia: number }) => `${f.dia} de ${MESES[f.mes - 1] ?? ""}`;

export const cuandoCae = (enDias: number) =>
  enDias === 0 ? "hoy" : enDias === 1 ? "mañana" : `en ${enDias} días`;

export interface FechaForm {
  etiqueta: string;
  mes: number;
  dia: number;
  anio?: number | null;
  notas?: string | null;
}

export function EditorDeFechas({
  lista,
  titulo,
  nota,
  comoTarjeta = true,
  onGuardar,
  onBorrar,
}: {
  lista: FechaEspecial[] | null;
  titulo: string;
  nota?: string;
  /** El cliente la ve como tarjeta suelta; el panel, dentro de una sección. */
  comoTarjeta?: boolean;
  onGuardar: (f: FechaForm) => Promise<{ ok: true } | { ok: false; reason: string }>;
  onBorrar: (id: string) => Promise<{ ok: true } | { ok: false; reason: string }>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [etiqueta, setEtiqueta] = useState("");
  const [mes, setMes] = useState(1);
  const [dia, setDia] = useState(1);
  const [anio, setAnio] = useState("");
  const [notas, setNotas] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const limpiar = () => {
    setEtiqueta("");
    setMes(1);
    setDia(1);
    setAnio("");
    setNotas("");
    setError("");
    setAbierto(false);
  };

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setGuardando(true);
    const r = await onGuardar({ etiqueta, mes, dia, anio: anio ? Number(anio) : null, notas: notas || null });
    setGuardando(false);
    if (!r.ok) {
      setError(r.reason);
      return;
    }
    limpiar();
  };

  const borrar = async (id: string) => {
    const r = await onBorrar(id);
    if (!r.ok) setError(r.reason);
  };

  // Si el día quedó más alto que lo que aguanta el mes, se recorta solo.
  const topeDia = DIAS_DEL_MES[mes - 1];
  const diaOk = Math.min(dia, topeDia);

  const Envoltura = comoTarjeta ? "section" : "div";

  return (
    <Envoltura className={comoTarjeta ? "tarjeta p-5" : undefined}>
      <h2 className={`${comoTarjeta ? "titulo-bloque" : "titulo-seccion"} flex items-center gap-2`}>
        <IconCalendar size={18} />
        {titulo}
      </h2>
      {nota && <p className="text-sm text-tinta-2 mt-1">{nota}</p>}

      {lista && lista.length > 0 && (
        <ul className="mt-4 divide-y divide-borde border-y border-borde">
          {lista.map((f) => (
            <li key={f.id} className="py-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">{f.etiqueta}</div>
                <div className="menudo mt-0.5">
                  {diaYMes(f)}
                  {f.anio ? ` de ${f.anio}` : ""} · {cuandoCae(f.enDias)}
                  {f.notas ? ` · ${f.notas}` : ""}
                </div>
              </div>
              <button
                onClick={() => borrar(f.id)}
                aria-label={`Borrar la fecha de ${f.etiqueta}`}
                className="size-11 grid place-items-center rounded-2xl text-tinta-2 hover:text-alerta"
              >
                <IconTrash size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {lista && lista.length === 0 && !abierto && (
        <p className="text-tinta-2 mt-3 text-[15px]">Todavía no hay fechas guardadas.</p>
      )}

      {!abierto ? (
        <button onClick={() => setAbierto(true)} className="boton boton-suave mt-4 h-12 px-5 flex items-center gap-2">
          <IconPlus size={18} />
          Agregar una fecha
        </button>
      ) : (
        <form onSubmit={guardar} className="mt-4 space-y-3">
          <label className="block">
            <span className="block text-sm font-semibold mb-1.5">¿De quién es?</span>
            <input
              value={etiqueta}
              onChange={(e) => setEtiqueta(e.target.value.slice(0, 40))}
              placeholder="Mamá, mi esposa, aniversario…"
              className="input"
              autoFocus
            />
          </label>
          <div className="flex gap-2">
            <label className="flex-1">
              <span className="block text-sm font-semibold mb-1.5">Día</span>
              <select value={diaOk} onChange={(e) => setDia(Number(e.target.value))} className="input">
                {Array.from({ length: topeDia }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
            <label className="flex-[2]">
              <span className="block text-sm font-semibold mb-1.5">Mes</span>
              <select value={mes} onChange={(e) => setMes(Number(e.target.value))} className="input capitalize">
                {MESES.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="block text-sm font-semibold mb-1.5">Año (opcional)</span>
            <input
              value={anio}
              onChange={(e) => setAnio(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              placeholder="Solo si quieres que contemos los años"
              className="input"
            />
          </label>
          <label className="block">
            <span className="block text-sm font-semibold mb-1.5">Nota (opcional)</span>
            <input
              value={notas}
              onChange={(e) => setNotas(e.target.value.slice(0, 300))}
              placeholder="Lo que le gusta, para atinarle"
              className="input"
            />
          </label>
          {error && (
            <p className="text-alerta text-sm anim-sacude" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={guardando || etiqueta.trim().length < 2}
              className="boton boton-principal flex-1 h-12 disabled:opacity-40"
            >
              {guardando ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" onClick={limpiar} className="boton boton-suave h-12 px-5">
              Cancelar
            </button>
          </div>
        </form>
      )}
      {!abierto && error && (
        <p className="text-alerta text-sm mt-3 anim-sacude" role="alert">
          {error}
        </p>
      )}
    </Envoltura>
  );
}
