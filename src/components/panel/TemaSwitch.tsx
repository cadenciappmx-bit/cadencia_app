"use client";

// Claro, oscuro o el del teléfono.
//
// Es una preferencia de quien mira, no un dato del negocio: se guarda en este
// navegador y no viaja a ninguna base. Por eso lo dice en voz alta debajo —
// si el dueño lo pone en oscuro y su encargado ve claro, que sepa por qué.

import { useTema, type Tema } from "@/lib/tema";
import { IconDevice, IconMoon, IconSun } from "@/components/ui/icons";

const OPCIONES: { id: Tema; label: string; icono: React.ReactNode }[] = [
  { id: "claro", label: "Claro", icono: <IconSun size={18} /> },
  { id: "oscuro", label: "Oscuro", icono: <IconMoon size={18} /> },
  { id: "sistema", label: "El del sistema", icono: <IconDevice size={18} /> },
];

export function TemaSwitch() {
  const [tema, setTema] = useTema();
  return (
    <div className="max-w-xl">
      <h2 className="text-xl font-bold">Cómo se ve el panel</h2>
      <p className="text-tinta-2 mt-1 text-[15px]">
        Solo cambia en este aparato. Tus clientes y tu personal siguen viendo lo suyo igual.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Tema del panel">
        {OPCIONES.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => setTema(o.id)}
            aria-pressed={tema === o.id}
            className="pastilla h-12 px-5"
          >
            {o.icono}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
