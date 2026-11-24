"use client";

// Claro, oscuro o el del teléfono.
//
// Es una preferencia de quien mira, no un dato del negocio: se guarda en este
// navegador y no viaja a ninguna base. Por eso lo dice en voz alta debajo —
// si el dueño lo pone en oscuro y su encargado ve claro, que sepa por qué.

import { useTema, useTemaEfectivo, type Tema } from "@/lib/tema";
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
      <h2 className="titulo-bloque">Cómo se ve el panel</h2>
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

/** El mismo cambio, en un botón redondo para la cabecera.
 *
 *  Va en la primera pantalla y no enterrado en Ajustes: quien trabaja de
 *  noche en el mostrador no debería tener que buscar dónde se apaga la luz.
 *  Alterna entre claro y oscuro; la opción "la del sistema" sigue en Ajustes,
 *  que es donde se decide una vez y no se vuelve a tocar. */
export function TemaBoton({ sobreAzul = false, className = "" }: { sobreAzul?: boolean; className?: string }) {
  const [, setTema] = useTema();
  const efectivo = useTemaEfectivo();
  const oscuro = efectivo === "oscuro";
  return (
    <button
      type="button"
      onClick={() => setTema(oscuro ? "claro" : "oscuro")}
      aria-label={oscuro ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
      title={oscuro ? "Tema claro" : "Tema oscuro"}
      className={`size-10 grid place-items-center rounded-full shrink-0 border transition-colors ${
        sobreAzul
          ? "bg-white/10 text-white border-white/20 hover:bg-white/20"
          : "bg-superficie text-tinta border-borde hover:bg-superficie-2"
      } ${className}`}
    >
      {oscuro ? <IconSun size={19} /> : <IconMoon size={19} />}
    </button>
  );
}
