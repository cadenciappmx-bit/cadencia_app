"use client";

// Las fechas de un cliente, capturadas desde el mostrador.
//
// Es donde de verdad se llenan: muchas se preguntan en el mostrador, mientras
// se atiende, no cuando el cliente se registra. Misma forma que en su tarjeta
// —el editor es el mismo—, pero escribiendo con la sesión del negocio.

import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { EditorDeFechas, type FechaForm } from "@/components/loyalty/EditorDeFechas";
import type { FechaEspecial } from "@/lib/types";

export function FechasDelCliente({ clienteId, nombre }: { clienteId: string; nombre: string }) {
  const { db, fechasDeCliente, guardarFechaCliente, borrarFechaCliente } = useStore();
  const [lista, setLista] = useState<FechaEspecial[] | null>(null);
  const prendido = !!db.business.blocks.fechas;

  const recargar = useCallback(
    () => Promise.resolve(fechasDeCliente(clienteId)).then(setLista),
    [fechasDeCliente, clienteId],
  );

  useEffect(() => {
    if (!prendido) return;
    let vivo = true;
    Promise.resolve(fechasDeCliente(clienteId)).then((r) => vivo && setLista(r));
    return () => {
      vivo = false;
    };
  }, [prendido, clienteId, fechasDeCliente]);

  if (!prendido) return null;

  const guardar = async (f: FechaForm) => {
    const r = await guardarFechaCliente(clienteId, f);
    if (r.ok) await recargar();
    return r;
  };

  const borrar = async (id: string) => {
    const r = await borrarFechaCliente(id);
    if (r.ok) await recargar();
    return r;
  };

  return (
    <section className="tarjeta p-5">
      <EditorDeFechas
        lista={lista}
        titulo="Fechas especiales"
        nota={`Las fechas que ${nombre.split(" ")[0]} no quiere olvidar. Pregúntaselas en el mostrador.`}
        comoTarjeta={false}
        onGuardar={guardar}
        onBorrar={borrar}
      />
    </section>
  );
}
