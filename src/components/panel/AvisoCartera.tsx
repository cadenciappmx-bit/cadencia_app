"use client";

// Avisar por la tarjeta a una persona, o a los de una lista.
//
// No es la promo del negocio, que le llega a todos por igual. Esto va a la
// tarjeta de quien lo necesita: "te falta un sello", "tus puntos vencen el
// jueves". Y por eso no gasta de los seis avisos del mes: el freno aquí es
// otro, una vez por semana y por persona, y lo aplica el servidor.

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Sheet } from "@/components/ui/Sheet";
import { IconCard } from "@/components/ui/icons";

const DIAS = [
  { v: 1, t: "1 día" },
  { v: 3, t: "3 días" },
  { v: 7, t: "1 semana" },
  { v: 15, t: "2 semanas" },
];

export function AvisoCartera({
  ids,
  sugerido,
  motivo,
  etiqueta,
  compact,
}: {
  ids: string[];
  sugerido: string;
  motivo: string;
  etiqueta?: string;
  compact?: boolean;
}) {
  const { avisarPersonal } = useStore();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState(sugerido);
  const [dias, setDias] = useState(7);
  const [mandando, setMandando] = useState(false);
  const [resultado, setResultado] = useState<{ bien: boolean; texto: string } | null>(null);

  const cuantos = ids.length;
  if (cuantos === 0) return null;

  const mandar = async () => {
    setMandando(true);
    setResultado(null);
    const r = await avisarPersonal(ids, texto.trim(), dias, motivo);
    setMandando(false);
    if (!r.ok) return setResultado({ bien: false, texto: r.reason });
    // "Se mandó", no "le llegó": lo que sabemos es que Apple y Google lo
    // recibieron. Un teléfono apagado o sin señal lo recoge cuando aparece, y
    // decir que ya llegó manda al dueño a buscar un fallo donde no lo hay.
    setResultado({
      bien: true,
      texto:
        r.avisados === 0
          ? "A todos se les avisó hace menos de una semana. Déjalos descansar."
          : `Listo, se mandó a ${r.avisados} ${r.avisados === 1 ? "persona" : "personas"}. ` +
            "Les aparece en cuanto su teléfono se conecte." +
            (r.esperando ? ` A ${r.esperando} no, porque ya se les avisó esta semana.` : ""),
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setTexto(sugerido);
          setResultado(null);
          setAbierto(true);
        }}
        aria-label={etiqueta ?? `Avisar por la tarjeta a ${cuantos === 1 ? "esta persona" : `estas ${cuantos} personas`}`}
        title={etiqueta ?? "Avisar por la tarjeta"}
        className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full border border-borde bg-superficie font-semibold ${
          compact ? "size-11" : "h-11 px-4 text-sm"
        }`}
      >
        <IconCard size={20} />
        {!compact && <span>{etiqueta ?? `Avisar a ${cuantos}`}</span>}
      </button>

      <Sheet open={abierto} onClose={() => setAbierto(false)} title="Avisar por la tarjeta">
        <p className="text-[15px] text-tinta-2">
          {cuantos === 1
            ? "Le llega al teléfono de esta persona, solo a ella, si ya guardó su tarjeta en la cartera."
            : `Le llega al teléfono de estas ${cuantos} personas, solo a ellas, a las que ya guardaron su tarjeta.`}{" "}
          No gasta de los seis avisos del mes.
        </p>

        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, 180))}
          rows={3}
          aria-label="Texto del aviso"
          className="input w-full resize-none mt-3"
        />
        <span className="text-sm text-tinta-2">{180 - texto.length} letras disponibles</span>

        <div className="mt-3">
          <div className="font-semibold mb-1.5 text-[15px]">Cuánto tiempo se ve</div>
          <div className="flex flex-wrap gap-2">
            {DIAS.map((d) => (
              <button
                key={d.v}
                type="button"
                onClick={() => setDias(d.v)}
                aria-pressed={dias === d.v}
                className={`h-11 px-4 rounded-full border font-semibold text-sm ${
                  dias === d.v ? "bg-noche text-white border-noche" : "bg-superficie border-borde"
                }`}
              >
                {d.t}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={mandar}
          disabled={mandando || texto.trim().length < 3}
          className="boton boton-principal mt-4 w-full h-14 text-lg disabled:opacity-50"
        >
          {mandando ? "Mandando…" : cuantos === 1 ? "Mandar el aviso" : `Mandar a ${cuantos}`}
        </button>

        {resultado && (
          <p
            className={`anim-asoma mt-3 rounded-[var(--r-tarjeta)] p-4 cuerpo ${resultado.bien ? "bg-exito text-white" : "nota nota-alerta"}`}
            role="status"
          >
            {resultado.texto}
          </p>
        )}

        <p className="text-sm text-tinta-2 mt-3">
          A cada persona, un aviso por semana como máximo. No es un capricho: lo que hace valioso un aviso en la cartera
          es que casi nunca suena.
        </p>
      </Sheet>
    </>
  );
}
