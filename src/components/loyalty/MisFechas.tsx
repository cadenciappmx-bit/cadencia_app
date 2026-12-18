"use client";

// Las fechas especiales del cliente, en su propia tarjeta.
//
// Él las guarda y él las borra: si la persona ya no está en su vida, la fecha
// se va de un toque. El formulario y la lista viven en `EditorDeFechas`, que
// comparte con el mostrador; aquí solo se enchufan sus funciones, las que van
// con su token de sesión.

import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { EditorDeFechas, type FechaForm } from "./EditorDeFechas";
import type { FechaEspecial } from "@/lib/types";

export function MisFechas({ titulo = "Fechas que no quieres olvidar" }: { titulo?: string }) {
  const { misFechas, guardarMiFecha, borrarMiFecha } = useStore();
  const [lista, setLista] = useState<FechaEspecial[] | null>(null);

  const recargar = useCallback(() => Promise.resolve(misFechas()).then(setLista), [misFechas]);

  useEffect(() => {
    let vivo = true;
    Promise.resolve(misFechas()).then((r) => vivo && setLista(r));
    return () => {
      vivo = false;
    };
  }, [misFechas]);

  const guardar = async (f: FechaForm) => {
    const r = await guardarMiFecha(f);
    if (r.ok) await recargar();
    return r;
  };

  const borrar = async (id: string) => {
    const r = await borrarMiFecha(id);
    if (r.ok) await recargar();
    return r;
  };

  return (
    <EditorDeFechas
      lista={lista}
      titulo={titulo}
      nota="El cumpleaños de tu mamá, tu aniversario. Te avisamos cuando se acerquen."
      onGuardar={guardar}
      onBorrar={borrar}
    />
  );
}
