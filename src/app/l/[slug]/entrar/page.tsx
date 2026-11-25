"use client";

// "¿Ya tienes tarjeta?" — lo que queda de ella.
//
// Antes esta página mandaba un código al celular del cliente. Como no hay
// servicio de SMS, el código se enseñaba en la pantalla, y eso quería decir
// que cualquiera que supiera el número de un cliente podía entrar a su
// tarjeta, ver sus datos y canjear su premio. No era un detalle: era la puerta
// abierta.
//
// Ahora la tarjeta se devuelve en el mostrador. Esta página explica eso y
// recoge el código de seis dígitos para el caso de respaldo: un teléfono que
// no puede leer el QR y al que el personal le dicta el código. Pedir un código
// desde aquí ya no se puede, ni desde la app ni desde la base.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { TelefonoInput } from "@/components/ui/TelefonoInput";
import { LADA_POR_OMISION, telCompleto } from "@/lib/telefono";
import { IconBack, IconCard } from "@/components/ui/icons";

export default function EntrarPage() {
  const { db, verifyCode } = useStore();
  const router = useRouter();
  const b = db.business;
  const [phone, setPhone] = useState("");
  const [lada, setLada] = useState(b.lada || LADA_POR_OMISION);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const digits = phone.replace(/\D/g, "").slice(0, 12);
  const completo = telCompleto(lada, digits);
  const listo = digits.length >= 8 && codigo.length === 6;

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    setEnviando(true);
    setError("");
    const r = await verifyCode(completo, codigo);
    setEnviando(false);
    if (r.ok) router.push(`/l/${b.slug}/tarjeta`);
    else setError(r.reason);
  };

  return (
    <div className="px-5 pt-5 pb-4">
      <Link href={`/l/${b.slug}`} className="inline-flex items-center gap-2 text-tinta-2 h-11 -ml-1 px-1 max-w-full">
        <IconBack size={20} />
        <span className="truncate">{b.name}</span>
      </Link>

      <div className="mt-4">
        <span className="icono-caja icono-caja-ambar mb-4" style={{ width: 52, height: 52 }}>
          <IconCard size={24} />
        </span>
        <h1 className="text-[26px] font-bold leading-tight">¿Perdiste tu tarjeta?</h1>
        <p className="text-tinta-2 mt-2 text-[15px]">
          Te la devuelven en {b.name}, en un segundo. Pídesela a quien te atienda: te va a enseñar un código en su
          pantalla para que lo escanees con tu teléfono, y ahí vuelve a estar tu tarjeta con todos tus sellos.
        </p>

        <div className="tarjeta p-5 mt-6">
          <h2 className="titulo-seccion">¿Te dieron un código de 6 dígitos?</h2>
          <p className="text-tinta-2 text-sm mt-1 mb-4">
            Si tu teléfono no pudo leer el código de la pantalla, el personal te pudo dictar uno. Escríbelo aquí.
          </p>

          <form onSubmit={entrar} className="space-y-4">
            <div>
              <label htmlFor="entrar-tel" className="block font-semibold mb-1.5">
                Tu celular
              </label>
              <TelefonoInput id="entrar-tel" lada={lada} onLada={setLada} numero={phone} onNumero={setPhone} />
            </div>

            <div>
              <label htmlFor="entrar-codigo" className="block font-semibold mb-1.5">
                El código
              </label>
              <input
                id="entrar-codigo"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="input w-full tabular tracking-[.4em] text-center text-lg"
              />
            </div>

            {error && (
              <p className="text-alerta text-sm anim-sacude" role="alert">
                {error}
              </p>
            )}

            <button type="submit" disabled={!listo || enviando} className="boton boton-principal h-14 w-full disabled:opacity-50">
              {enviando ? "Revisando…" : "Entrar a mi tarjeta"}
            </button>
          </form>
        </div>

        <p className="text-sm text-tinta-2 text-center mt-5">
          ¿Primera vez?{" "}
          <Link href={`/l/${b.slug}/unirme`} className="underline text-noche font-semibold">
            Únete a la tarjeta
          </Link>
        </p>
      </div>
    </div>
  );
}
