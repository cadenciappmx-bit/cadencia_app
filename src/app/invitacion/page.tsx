"use client";

// Por aquí entra un encargado.
//
// El dueño le pasa un código de seis letras; esta pantalla lo canjea por el
// acceso. No creamos cuentas ajenas: la persona crea la suya como cualquiera
// y después escribe el código. Así la contraseña nunca pasa por nadie más.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { Logo } from "@/components/brand/Logo";

export default function InvitacionPage() {
  const { session, authChecked, aceptarInvitacion } = useStore();
  const router = useRouter();
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [yendo, setYendo] = useState(false);

  const entrar = async () => {
    setYendo(true);
    setError("");
    const r = await aceptarInvitacion(codigo);
    setYendo(false);
    if (!r.ok) return setError(r.reason);
    router.push("/panel");
  };

  return (
    <div className="min-h-dvh grid place-items-center p-5 bg-crema">
      <div className="w-full max-w-md rounded-[28px] bg-white border border-linea p-6">
        <Logo size={26} />
        <h1 className="text-2xl font-bold mt-4">Te dieron acceso a un negocio</h1>
        <p className="text-pizarra mt-1 text-[15px]">
          Escribe el código de seis letras que te pasó el dueño. Sirve una vez.
        </p>

        {authChecked && !session ? (
          <div className="mt-5 rounded-2xl bg-ambar-soft p-4 text-[15px]">
            Primero entra con tu cuenta, o créala si no tienes.{" "}
            <Link href="/cuenta?siguiente=/invitacion" className="underline font-semibold">
              Entrar
            </Link>
          </div>
        ) : (
          <>
            <input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              placeholder="ABC234"
              aria-label="Código de acceso"
              autoCapitalize="characters"
              className="input mt-5 text-center text-2xl tracking-[.3em] tabular"
            />
            {error && (
              <p className="text-alerta text-sm mt-2" role="alert">
                {error}
              </p>
            )}
            <button
              onClick={entrar}
              disabled={codigo.length !== 6 || yendo}
              className="mt-4 w-full h-14 rounded-full bg-noche text-white text-lg font-semibold disabled:opacity-50"
            >
              {yendo ? "Un momento…" : "Entrar al negocio"}
            </button>
            <p className="text-sm text-pizarra mt-4">
              Si el código ya venció, pídele otro al dueño: duran 48 horas.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
