"use client";

// Devolverle la tarjeta a un cliente que la perdió.
//
// Pasa de verdad: cambió de teléfono, lo formateó, borró el pase sin querer.
// Antes lo resolvía él solo desde la página —escribía su celular y el sistema
// le enseñaba un código— y eso quería decir que cualquiera que supiera su
// número podía entrar a su tarjeta y canjear su premio. Ahora se resuelve
// donde tiene que resolverse: en el mostrador, con el personal delante.
//
// El personal pone su PIN, la pantalla enseña un QR, el cliente lo escanea y
// ya está en su tarjeta. La entrega dura diez minutos y sirve una sola vez:
// una foto de esta pantalla no vale para mañana.

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Sheet } from "@/components/ui/Sheet";
import { QR } from "@/components/ui/QR";
import { ShiftPicker } from "@/components/panel/ShiftPicker";
import { IconScan } from "@/components/ui/icons";

export function EntregarTarjeta({
  clienteId,
  nombre,
  compact,
}: {
  clienteId: string;
  nombre: string;
  compact?: boolean;
}) {
  const { db, entregarTarjeta, mode, pin } = useStore();
  const [abierto, setAbierto] = useState(false);
  const [entrega, setEntrega] = useState<{ codigo: string; por: string } | null>(null);
  const [error, setError] = useState("");
  const [pidiendo, setPidiendo] = useState(false);
  const [quedan, setQuedan] = useState(0);

  // El origen se lee en el navegador: el QR tiene que llevar la dirección
  // pública de verdad, no "localhost" ni una ruta a secas, porque quien lo
  // escanea es otro teléfono.
  const [origen, setOrigen] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigen(window.location.origin);
  }, []);

  // La cuenta atrás. No es un adorno: el cliente tiene que saber que esto
  // caduca, y el personal que no sirve dejarlo puesto.
  useEffect(() => {
    if (!entrega) return;
    const t = setInterval(() => setQuedan((q) => Math.max(0, q - 1)), 1000);
    return () => clearInterval(t);
  }, [entrega]);

  const pedir = async () => {
    setPidiendo(true);
    setError("");
    const r = await entregarTarjeta(clienteId);
    setPidiendo(false);
    if (r.ok) {
      setQuedan(600);
      setEntrega({ codigo: r.codigo, por: r.por });
    } else setError(r.reason);
  };

  const cerrar = () => {
    setAbierto(false);
    setEntrega(null);
    setError("");
  };

  const hayTurno = mode !== "dueno" || Boolean(pin);
  const enlace = `${origen}/l/${db.business.slug}/entrega/${entrega?.codigo ?? ""}`;
  const mm = String(Math.floor(quedan / 60)).padStart(1, "0");
  const ss = String(quedan % 60).padStart(2, "0");

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label={`Devolverle su tarjeta a ${nombre}`}
        title="Devolverle su tarjeta"
        className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full border border-borde bg-superficie font-semibold ${
          compact ? "size-11" : "h-11 px-4 text-sm"
        }`}
      >
        <IconScan size={20} />
        {!compact && <span>Devolverle su tarjeta</span>}
      </button>

      <Sheet open={abierto} onClose={cerrar} title="Devolverle su tarjeta">
        {!entrega ? (
          <>
            <p className="text-[15px] text-tinta-2">
              Para cuando {nombre} perdió su tarjeta: cambió de teléfono, lo formateó o borró el pase. Sale un código
              que <b>solo sirve diez minutos y una sola vez</b>, y que {nombre} escanea con su teléfono aquí mismo.
            </p>

            {!hayTurno ? (
              <div className="mt-4">
                <p className="font-semibold mb-2">Primero, ¿quién atiende?</p>
                <ShiftPicker />
              </div>
            ) : (
              <button
                onClick={pedir}
                disabled={pidiendo}
                className="boton boton-principal h-14 w-full mt-5 disabled:opacity-60"
              >
                {pidiendo ? "Preparando…" : "Mostrar el código"}
              </button>
            )}

            {error && (
              <p className="text-alerta text-sm mt-3 anim-sacude" role="alert">
                {error}
              </p>
            )}
          </>
        ) : (
          <>
            <p className="text-[15px] text-tinta-2">
              Que {nombre} apunte la cámara de su teléfono a este código. Se abre su tarjeta y ahí se queda.
            </p>

            <div className="flex justify-center mt-4">
              {/* Siempre claro: un QR oscuro sobre fondo oscuro no lo lee
                  ninguna cámara. */}
              <div className="siempre-claro bg-white rounded-2xl p-4 border border-borde">
                <QR value={enlace} size={220} />
              </div>
            </div>

            <div className="mt-4 flex items-baseline justify-between gap-3">
              <span className="text-tinta-2 text-sm">
                {quedan > 0 ? "Se vence en" : "Se venció."} {quedan > 0 && <b className="tabular text-tinta">{mm}:{ss}</b>}
              </span>
              {entrega.por && <span className="text-tinta-2 text-sm">Lo dio {entrega.por}</span>}
            </div>

            {quedan === 0 && (
              <button onClick={pedir} className="boton boton-suave h-12 w-full mt-3">
                Mostrar otro
              </button>
            )}

            <p className="nota text-sm p-3.5 mt-4">
              Si su teléfono no lee el código, en el escáner hay un código de seis dígitos que se le puede dictar.
            </p>
          </>
        )}
      </Sheet>
    </>
  );
}
