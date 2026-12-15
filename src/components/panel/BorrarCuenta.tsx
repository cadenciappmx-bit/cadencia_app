"use client";

// Borrar mi cuenta.
//
// Apple lo exige a toda app donde se crea cuenta, pero el requisito es lo de
// menos: borrar la cuenta de un dueño apaga el negocio del que vive y las
// tarjetas de sus clientes, que no pidieron nada. Un botón que borra en el
// acto, en un celular que se quedó abierto sobre el mostrador, es una
// tragedia de un toque.
//
// Por eso aquí no hay ningún "¿seguro?" de adorno. Hay tres frenos de verdad:
//
//   · se enseña, con números, exactamente qué se va a ir;
//   · hay que escribir la palabra, que obliga a leer;
//   · y lo que pasa al confirmar no es un borrado: es una cita a catorce
//     días. Ese es el freno que de verdad salva, porque el arrepentimiento
//     casi nunca llega en el mismo minuto.

import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Sheet } from "@/components/ui/Sheet";
import type { Baja } from "@/lib/types";

const PALABRA = "BORRAR";

const comoFecha = (s?: string | null) =>
  s
    ? new Date(s).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })
    : "";

export function BorrarCuenta() {
  const { miBaja, pedirBaja, cancelarBaja, session } = useStore();
  const [baja, setBaja] = useState<Baja | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  const releer = useCallback(() => {
    Promise.resolve(miBaja())
      .then(setBaja)
      .catch(() => {});
  }, [miBaja]);

  useEffect(() => {
    if (session) releer();
  }, [session, releer]);

  // Sin sesión esto no aplica: el panel está en modo demostración.
  if (!session || !baja) return null;

  const corre = async (hacer: () => Promise<{ ok: boolean; reason?: string }>) => {
    setOcupado(true);
    const r = await hacer();
    setOcupado(false);
    if (!r.ok) {
      setError(r.reason ?? "No se pudo.");
      return false;
    }
    setError("");
    releer();
    return true;
  };

  return (
    <BorrarCuentaVista
      baja={baja}
      ocupado={ocupado}
      error={error}
      onPedir={(motivo) => corre(() => pedirBaja(motivo))}
      onCancelar={() => corre(() => cancelarBaja())}
    />
  );
}

/** El dibujo, sin el cableado. Vive aparte para poder verlo en los dos
 *  estados sin tener que pedir una baja de verdad. */
export function BorrarCuentaVista({
  baja,
  ocupado,
  error,
  onPedir,
  onCancelar,
}: {
  baja: Baja;
  ocupado: boolean;
  error: string;
  onPedir: (motivo: string) => Promise<boolean>;
  onCancelar: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [palabra, setPalabra] = useState("");
  const [motivo, setMotivo] = useState("");

  const pedir = async () => {
    if (!(await onPedir(motivo))) return;
    setAbierto(false);
    setPalabra("");
    setMotivo("");
  };

  const cancelar = onCancelar;

  // Ya está pedida: lo único que importa ahora es que sepa cuánto le queda y
  // que pueda echarse para atrás de un toque.
  if (baja.pedida) {
    return (
      <section className="rounded-[var(--r-bloque)] border-2 border-alerta bg-alerta-soft p-5">
        <h2 className="titulo-seccion text-alerta">Tu cuenta se va a borrar</h2>
        <p className="text-[15px] mt-1.5">
          El <b>{comoFecha(baja.borra_en)}</b>
          {typeof baja.dias === "number" && baja.dias > 0 && (
            <> · {baja.dias === 1 ? "falta 1 día" : `faltan ${baja.dias} días`}</>
          )}
          . Mientras tanto tu negocio está apagado: no se puede sellar, ni canjear, ni inscribir clientes, y tu página
          no abre.
        </p>
        <p className="text-[15px] text-tinta-2 mt-2">
          Todavía no se ha borrado nada. Si cancelas, todo vuelve a como estaba.
        </p>
        {error && <p className="text-alerta text-sm mt-2">{error}</p>}
        <button onClick={cancelar} disabled={ocupado} className="boton boton-principal h-12 px-6 mt-4 disabled:opacity-50">
          {ocupado ? "Un momento…" : "Cancelar el borrado"}
        </button>
      </section>
    );
  }

  const seVan = baja.negocios;
  const clientes = seVan.reduce((s, n) => s + n.clientes, 0);

  return (
    <section className="rounded-[var(--r-bloque)] border border-borde p-5">
      <h2 className="titulo-seccion">Borrar mi cuenta</h2>
      <p className="text-[15px] text-tinta-2 mt-1.5">
        Se borra tu cuenta y {seVan.length === 1 ? "tu negocio" : `tus ${seVan.length} negocios`}, con todo lo que
        tienen dentro. Te damos <b className="text-tinta">14 días</b> para arrepentirte.
      </p>
      <button
        onClick={() => setAbierto(true)}
        className="h-12 px-5 rounded-full font-semibold border border-alerta text-alerta hover:bg-alerta-soft mt-4"
      >
        Borrar mi cuenta
      </button>

      <Sheet open={abierto} onClose={() => setAbierto(false)} title="Borrar mi cuenta">
        <p className="text-[15px]">Esto se va a borrar, y no se puede recuperar después:</p>

        <ul className="mt-3 rounded-2xl border border-borde divide-y divide-borde bg-superficie">
          {seVan.length === 0 && <li className="px-4 py-3 text-tinta-2 text-[15px]">Tu cuenta. No tienes negocios.</li>}
          {seVan.map((n) => (
            <li key={n.id} className="px-4 py-3">
              <div className="font-semibold">{n.nombre}</div>
              <div className="text-sm text-tinta-2 tabular">
                {n.clientes} {n.clientes === 1 ? "cliente" : "clientes"} · {n.visitas}{" "}
                {n.visitas === 1 ? "visita" : "visitas"}
              </div>
            </li>
          ))}
        </ul>

        {clientes > 0 && (
          <p className="rounded-2xl bg-alerta-soft text-alerta p-3 text-[15px] mt-3">
            {clientes === 1 ? "1 persona pierde su tarjeta" : `${clientes} personas pierden su tarjeta`} y lo que
            llevaban juntado. A ellos no se les avisa.
          </p>
        )}

        <p className="text-[15px] text-tinta-2 mt-3">
          Tu negocio se apaga <b className="text-tinta">hoy mismo</b>: deja de sellar, de canjear y de inscribir, y su
          página cierra. El borrado de verdad es <b className="text-tinta">a los 14 días</b>; hasta entonces puedes
          entrar aquí y cancelarlo.
        </p>

        <label className="block mt-4">
          <span className="block text-sm font-semibold mb-1">¿Por qué te vas? (opcional)</span>
          <input
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Nos ayuda a mejorar"
            className="input"
          />
        </label>

        <label className="block mt-3">
          <span className="block text-sm font-semibold mb-1">
            Escribe <b className="tabular">{PALABRA}</b> para confirmar
          </span>
          <input
            value={palabra}
            onChange={(e) => setPalabra(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="input tabular"
          />
        </label>

        {error && <p className="text-alerta text-sm mt-2">{error}</p>}

        <div className="flex gap-2 mt-5">
          <button onClick={() => setAbierto(false)} className="boton boton-suave h-14 px-5">
            Mejor no
          </button>
          <button
            onClick={pedir}
            disabled={palabra !== PALABRA || ocupado}
            className="flex-1 h-14 rounded-full font-semibold bg-alerta text-white disabled:opacity-40"
          >
            {ocupado ? "Un momento…" : "Borrar mi cuenta"}
          </button>
        </div>
      </Sheet>
    </section>
  );
}
