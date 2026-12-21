"use client";

// Borrar a un cliente del negocio.
//
// Hacía falta por dos razones distintas. La de todos los días: se registra mal
// a alguien, o se hace una prueba, y no había forma de quitarlo. Y la seria:
// si una persona pide que borren sus datos, el dueño tenía que poder.
//
// No se deshace, así que se parece al borrado de cuenta y no a un botón más:
// se enseñan los números de verdad —los que da el servidor, no los del panel,
// que solo carga 400 días— y hay que escribir la palabra. Eso obliga a leer.
//
// Es del dueño. Un encargado sella y corrige; borrar, no.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore, type ResumenCliente } from "@/lib/store";
import { Sheet } from "@/components/ui/Sheet";
import { IconTrash } from "@/components/ui/icons";
import { saldoTexto } from "@/lib/giros";

const PALABRA = "BORRAR";

export function BorrarCliente({ clienteId, nombre }: { clienteId: string; nombre: string }) {
  const { db, resumenCliente, borrarCliente } = useStore();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [resumen, setResumen] = useState<ResumenCliente | null>(null);
  const [palabra, setPalabra] = useState("");
  const [error, setError] = useState("");
  const [borrando, setBorrando] = useState(false);

  const esDueno = (db.business.rol ?? "dueno") === "dueno";
  if (!esDueno) return null;

  const abrir = () => {
    setPalabra("");
    setError("");
    setResumen(null);
    setAbierto(true);
    Promise.resolve(resumenCliente(clienteId)).then(setResumen);
  };

  const borrar = async () => {
    setError("");
    setBorrando(true);
    const r = await borrarCliente(clienteId);
    setBorrando(false);
    if (!r.ok) {
      setError(r.reason);
      return;
    }
    setAbierto(false);
    router.push("/panel/clientes");
  };

  // El mismo texto que ve en todas partes: "3 sellos", "$120 de saldo".
  const cuanto = saldoTexto(db.business, resumen?.saldo ?? 0, resumen?.saldoCentavos ?? 0);

  return (
    <>
      <button
        onClick={abrir}
        className="flex items-center gap-2 h-11 px-4 text-sm font-semibold text-alerta underline"
      >
        <IconTrash size={16} />
        Borrar este cliente
      </button>

      <Sheet open={abierto} onClose={() => setAbierto(false)} title={`Borrar a ${nombre.split(" ")[0]}`}>
        <p className="text-[15px]">
          Se va <b>para siempre</b> y no se puede deshacer. Esto es lo que se pierde:
        </p>

        {resumen === null ? (
          <p className="text-tinta-2 mt-4">Contando…</p>
        ) : (
          <ul className="mt-4 divide-y divide-borde border-y border-borde text-[15px]">
            <Renglon que="Su saldo" cuanto={cuanto} alerta={(resumen.saldo ?? 0) + (resumen.saldoCentavos ?? 0) > 0} />
            <Renglon que="Visitas registradas" cuanto={String(resumen.visitas)} />
            <Renglon que="Premios que ya usó" cuanto={String(resumen.canjes)} />
            {resumen.paquetes > 0 && <Renglon que="Paquetes con sesiones" cuanto={String(resumen.paquetes)} alerta />}
            {resumen.fechas > 0 && <Renglon que="Fechas que guardó" cuanto={String(resumen.fechas)} />}
          </ul>
        )}

        <p className="text-sm text-tinta-2 mt-4">
          Su tarjeta en la cartera deja de funcionar. Si vuelve, se registra otra vez desde cero con el mismo
          número.
        </p>

        <label className="block mt-5">
          <span className="block text-sm font-semibold mb-1.5">
            Escribe <b>{PALABRA}</b> para confirmar
          </span>
          <input
            value={palabra}
            onChange={(e) => {
              setPalabra(e.target.value.toUpperCase());
              setError("");
            }}
            autoComplete="off"
            placeholder={PALABRA}
            className="input tracking-[.3em] font-bold"
          />
        </label>

        {error && (
          <p className="text-alerta text-sm mt-3 anim-sacude" role="alert">
            {error}
          </p>
        )}

        <div className="flex gap-2 mt-5">
          <button
            onClick={borrar}
            disabled={palabra !== PALABRA || borrando || resumen === null}
            className="boton flex-1 h-12 bg-alerta text-white font-semibold disabled:opacity-40"
          >
            {borrando ? "Borrando…" : `Borrar a ${nombre.split(" ")[0]}`}
          </button>
          <button onClick={() => setAbierto(false)} className="boton boton-suave h-12 px-5">
            Cancelar
          </button>
        </div>
      </Sheet>
    </>
  );
}

function Renglon({ que, cuanto, alerta }: { que: string; cuanto: string; alerta?: boolean }) {
  return (
    <li className="py-2.5 flex justify-between gap-3">
      <span className="text-tinta-2">{que}</span>
      <span className={`font-semibold tabular ${alerta ? "text-alerta" : ""}`}>{cuanto}</span>
    </li>
  );
}
