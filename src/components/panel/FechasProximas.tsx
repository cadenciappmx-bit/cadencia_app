"use client";

// Las fechas especiales que vienen en camino.
//
// Una florería no vive de los cumpleaños de sus clientes: vive de los de la
// gente a la que sus clientes les regalan. Esta lista es eso — "el jueves es
// el cumple de la mamá de Laura"— con el aviso listo para mandarlo.
//
// A propósito no manda nada solo: el dueño ve la fecha y decide si le marca o
// le manda el aviso. Con una lista de este tamaño, una llamada vende más que
// una notificación.

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Avatar, Section } from "@/components/panel/bits";
import { AvisoCartera } from "@/components/panel/AvisoCartera";
import { IconCalendar } from "@/components/ui/icons";
import { diaYMes } from "@/components/loyalty/EditorDeFechas";
import type { FechaProxima } from "@/lib/types";

// En la lista del mostrador va con mayúscula, que encabeza el renglón.
const cuandoCae = (enDias: number) =>
  enDias === 0 ? "Hoy" : enDias === 1 ? "Mañana" : `En ${enDias} días`;

/** El texto que se le propone al dueño. Sirve igual para "Mamá" que para
 *  "Aniversario", y de todos modos lo puede editar antes de mandarlo. */
export function avisoDeFecha(f: Pick<FechaProxima, "etiqueta" | "mes" | "dia">) {
  return `Ya viene la fecha de ${f.etiqueta} (${diaYMes(f)}). ¿Te preparamos algo?`.slice(0, 180);
}

export function FechasProximas({ dias = 15 }: { dias?: number }) {
  const { db, fechasProximas } = useStore();
  const [lista, setLista] = useState<FechaProxima[] | null>(null);
  const prendido = !!db.business.blocks.fechas;

  useEffect(() => {
    if (!prendido) return;
    let vivo = true;
    Promise.resolve(fechasProximas(dias)).then((r) => vivo && setLista(r));
    return () => {
      vivo = false;
    };
  }, [prendido, dias, fechasProximas]);

  if (!prendido) return null;

  return (
    <Section
      title="Fechas especiales"
      icon={<IconCalendar size={20} />}
      count={lista?.length ?? undefined}
      empty={`Ninguna fecha en los próximos ${dias} días.`}
    >
      {lista && lista.length > 0 && (
        <ul className="divide-y divide-borde border-t border-borde">
          {lista.map((f) => (
            <li
              key={f.id}
              className="px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-3 gap-y-2 transition-colors hover:bg-[color-mix(in_srgb,var(--tinta)_3%,transparent)]"
            >
              <Link href={`/panel/clientes/${f.clienteId}`} className="flex items-center gap-3 flex-1 min-w-0">
                <Avatar name={f.cliente} />
                <div className="min-w-0">
                  <div className="font-semibold truncate">
                    {f.etiqueta} <span className="text-tinta-2 font-normal">· de {f.cliente}</span>
                  </div>
                  <div className="menudo mt-0.5 line-clamp-2">
                    <b className={f.enDias <= 1 ? "text-ambar" : undefined}>{cuandoCae(f.enDias)}</b>
                    {" · "}
                    {diaYMes(f)}
                    {f.cumpleAnios != null && f.cumpleAnios > 0 && ` · cumple ${f.cumpleAnios}`}
                    {f.notas && ` · ${f.notas}`}
                  </div>
                </div>
              </Link>
              <AvisoCartera ids={[f.clienteId]} sugerido={avisoDeFecha(f)} motivo="fecha-especial" compact />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
