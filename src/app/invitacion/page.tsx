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
import { Pantalla } from "@/components/ui/Cabecera";
import { IconKey } from "@/components/ui/icons";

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
    <Pantalla atras={{ href: "/", label: "Volver al inicio" }}>
      <div>
        <span className="icono-caja icono-caja-ambar size-12 mb-4"><IconKey size={22} /></span>
        <h1 className="text-[30px] font-bold leading-[1.1]">Te dieron acceso a un negocio</h1>
        <p className="text-tinta-2 mt-2 text-[16px] leading-snug">
          Escribe el código de seis letras que te pasó el dueño. Sirve una vez.
        </p>

        {authChecked && !session ? (
          <div className="nota nota-ambar mt-6 p-4 text-[15px]">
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
              className="input mt-6 text-center text-2xl tracking-[.3em] tabular font-bold !h-[64px]"
            />
            {error && (
              <p className="text-alerta text-sm mt-2 anim-sacude" role="alert">
                {error}
              </p>
            )}
            <button
              onClick={entrar}
              disabled={codigo.length !== 6 || yendo}
              aria-busy={yendo}
              className="boton boton-principal mt-4 w-full !h-[60px] text-lg"
            >
              {yendo && <span className="rueda" aria-hidden />}
              {yendo ? "Un momento…" : "Entrar al negocio"}
            </button>
            <p className="text-sm text-tinta-2 mt-5">
              Si el código ya venció, pídele otro al dueño: duran 48 horas.
            </p>
          </>
        )}
      </div>
    </Pantalla>
  );
}
