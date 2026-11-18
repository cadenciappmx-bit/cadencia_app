"use client";

// Campo de celular con su lada. El valor que entrega es el número completo
// ("+526621234567"), que es lo que entiende el servidor.

import { LADAS, telEscribiendo, telCompleto } from "@/lib/telefono";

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
      <select
        value={conocida ? lada : "otra"}
        onChange={(e) => onLada(e.target.value === "otra" ? "" : e.target.value)}
        aria-label="País"
        className="bg-transparent outline-none text-pizarra pr-2 mr-3 border-r border-linea max-w-[6.5rem]"
      >
        {LADAS.map((l) => (
          <option key={l.code + l.label} value={l.code}>
            +{l.code} {l.label}
          </option>
        ))}
        <option value="otra">Otro país</option>
      </select>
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
