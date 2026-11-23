"use client";

// Campo de celular con su lada. El valor que entrega es el número completo
// ("+526621234567"), que es lo que entiende el servidor.
//
// Lo que se ve cerrado es la bandera y la lada: "🇲🇽 +52". El nombre del país
// no cabe en el recuadro y cortado no sirve de nada. La lista sí lo lleva, y
// para eso el <select> de verdad sigue ahí, invisible encima: así el celular
// abre su rueda de siempre, con los nombres completos, y no una lista nuestra
// que se portaría distinto en cada teléfono.

import { LADAS, banderaDe, telEscribiendo, telCompleto } from "@/lib/telefono";

export function TelefonoInput({
  lada,
  numero,
  onLada,
  onNumero,
  id,
  autoFocus,
}: {
  lada: string;
  numero: string;
  onLada: (v: string) => void;
  onNumero: (v: string) => void;
  id?: string;
  autoFocus?: boolean;
}) {
  const conocida = LADAS.some((l) => l.code === lada);
  return (
    <div className="flex items-center input focus-within:outline focus-within:outline-3 focus-within:outline-ambar">
      <span className="relative flex items-center gap-1.5 pr-2.5 mr-3 border-r border-linea shrink-0">
        <span aria-hidden className="text-[19px] leading-none">
          {conocida ? banderaDe(lada) : "🌐"}
        </span>
        {conocida && <span className="tabular text-pizarra">+{lada}</span>}
        <svg viewBox="0 0 10 6" aria-hidden className="w-2.5 fill-none stroke-current text-pizarra opacity-70">
          <path d="M1 1l4 4 4-4" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <select
          value={conocida ? lada : "otra"}
          onChange={(e) => onLada(e.target.value === "otra" ? "" : e.target.value)}
          aria-label="País"
          className="absolute inset-0 w-full opacity-0 cursor-pointer"
        >
          {LADAS.map((l) => (
            <option key={l.code + l.label} value={l.code}>
              {l.bandera} +{l.code} · {l.label}
            </option>
          ))}
          <option value="otra">🌐 Otro país</option>
        </select>
      </span>
      {!conocida && (
        <input
          value={lada}
          onChange={(e) => onLada(e.target.value.replace(/\D/g, "").slice(0, 3))}
          inputMode="numeric"
          placeholder="52"
          aria-label="Lada del país"
          className="w-12 bg-transparent outline-none tabular border-r border-linea mr-3"
        />
      )}
      <input
        id={id}
        value={telEscribiendo(numero, lada)}
        onChange={(e) => onNumero(e.target.value)}
        inputMode="numeric"
        autoComplete="tel-national"
        autoFocus={autoFocus}
        placeholder={lada === "52" ? "662 123 4567" : "Tu número"}
        className="flex-1 bg-transparent outline-none tabular min-w-0"
      />
    </div>
  );
}

export { telCompleto };
