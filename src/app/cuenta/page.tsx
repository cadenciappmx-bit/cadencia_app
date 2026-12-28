"use client";

// Cuenta del dueño: iniciar sesión, crear cuenta y recuperar contraseña.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { codigoGuardado, guardarCodigo } from "@/lib/codigo-alta";
import { useStore } from "@/lib/store";
import { supabaseConfigured } from "@/lib/supabase/client";
import { Pantalla } from "@/components/ui/Cabecera";
import { IconArrow, IconLock, IconMail, IconEye, IconEyeOff, IconKey } from "@/components/ui/icons";

type Vista = "entrar" | "registro" | "olvide" | "nueva";

export default function CuentaPage({ searchParams }: PageProps<"/cuenta">) {
  const sp = use(searchParams);
  const router = useRouter();
  const { session, authChecked, signIn, signUp, resetPassword, updatePassword, signOut, reclamarCodigo } = useStore();
  const [vista, setVista] = useState<Vista>(sp.nueva === "1" ? "nueva" : sp.vista === "registro" ? "registro" : "entrar");
  // A dónde ir después de entrar (solo rutas internas).
  const raw = typeof sp.siguiente === "string" ? sp.siguiente : "";
  const siguiente = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/panel";
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [codigo, setCodigo] = useState("");
  const [busy, setBusy] = useState(false);
  const [verPass, setVerPass] = useState(false);
  // Credenciales buenas: el botón se queda trabajando hasta que esta pantalla
  // desaparece, y la marca que se arma mientras se prepara el panel la pone
  // el panel mismo. Una sola pantalla de entrada, sin que la secuencia se
  // reinicie a la mitad del camino.
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState(
    sp.confirmado === "1" ? "¡Correo confirmado! Ya puedes entrar."
    : sp.sesion === "cerrada" ? "Este teléfono no tiene tu sesión abierta. Entra a tu cuenta para seguir."
    : "",
  );

  // Con sesión iniciada (y sin estar cambiando contraseña) va directo al panel.
  useEffect(() => {
    if (authChecked && session && vista !== "nueva") router.replace(siguiente);
  }, [authChecked, session, vista, router, siguiente]);

  if (!supabaseConfigured) {
    return (
      <Shell>
        <p className="text-tinta-2">Esta versión es solo de demostración y no tiene cuentas.</p>
        <Link href="/demo" className="boton boton-principal mt-6 h-12 px-6">
          Ver la demo
        </Link>
      </Shell>
    );
  }

  // El código que se haya apartado al empezar el alta, para no pedirlo dos veces.
  const codigoListo = Boolean(codigoGuardado());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setAviso("");
    const mail = email.trim().toLowerCase();
    if (vista !== "nueva" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return setError("Escribe un correo válido.");
    if ((vista === "registro" || vista === "nueva") && pass.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    setBusy(true);
    if (vista === "entrar") {
      const r = await signIn(mail, pass);
      if (!r.ok) setError(r.reason);
      else {
        // Sin apagar el botón: lo siguiente que pasa es que esta pantalla se
        // va, y un botón que vuelve a decir "Entrar" por un cuadro se lee
        // como que no pasó nada.
        setEntrando(true);
        return;
      }
    } else if (vista === "registro") {
      // Ya no mandamos un correo de confirmación, así que esta es la única
      // red que queda contra un correo que no existe: que su dominio tenga a
      // dónde entregar. No atrapa un buzón mal escrito en un dominio bueno
      // —para eso haría falta mandar el correo—, pero sí los inventados.
      const dominioOk = await fetch("/api/correo-existe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ correo: mail }),
      })
        .then((r) => r.json())
        .then((r) => r?.ok !== false)
        .catch(() => true);
      if (!dominioOk) {
        setBusy(false);
        return setError(
          "A ese correo no le llegan mensajes. Escribe uno donde sí los recibas: ahí te mandaremos el enlace si algún día olvidas tu contraseña.",
        );
      }
      // Crear cuenta también pide el código de cadencia: si no, cualquiera se
      // registra y la puerta del alta solo estorba al que sí fue invitado.
      // Si ya lo escribió al empezar su alta, no se le vuelve a pedir.
      if (!codigoListo) {
        const r = await reclamarCodigo(codigo);
        if (!r.ok) {
          setBusy(false);
          return setError(r.reason);
        }
        guardarCodigo(codigo);
      }
      const r = await signUp(mail, pass, siguiente);
      if (!r.ok) setError(r.reason);
      else if (r.needsConfirm) setAviso(`Te enviamos un correo a ${mail}. Abre el enlace para confirmar tu cuenta y luego entra aquí.`);
    } else if (vista === "olvide") {
      const r = await resetPassword(mail);
      if (!r.ok) setError(r.reason);
      else setAviso(`Si ${mail} tiene cuenta, te llegará un enlace para crear una contraseña nueva.`);
    } else {
      const r = await updatePassword(pass);
      if (!r.ok) setError(r.reason);
      else router.replace(siguiente);
    }
    setBusy(false);
  };

  const pideCodigo = vista === "registro" && !codigoListo;

  const titulos: Record<Vista, string> = {
    entrar: "Entra a tu panel",
    registro: "Crea tu cuenta",
    olvide: "Recupera tu contraseña",
    nueva: "Crea una contraseña nueva",
  };
  const boton: Record<Vista, string> = {
    entrar: "Entrar",
    registro: "Crear cuenta",
    olvide: "Enviarme el enlace",
    nueva: "Guardar contraseña",
  };

  return (
    <Shell>
      <h1 className="text-[34px] font-bold leading-[1.08]">{titulos[vista]}</h1>
      <p className="text-tinta-2 mt-2 text-[17px] leading-snug">
        {vista === "registro"
          ? siguiente === "/alta"
            ? "Primero tu cuenta; enseguida das de alta tu negocio. Tu personal usará un PIN en el escáner."
            : "Para dueños y gerentes. Tu personal usará un PIN en el escáner."
          : vista === "entrar"
            ? "Con el correo y la contraseña de tu negocio."
            : ""}
      </p>

      {aviso && (
        <p className="anim-asoma mt-5 rounded-[var(--r-tarjeta)] bg-exito/10 border border-exito/25 text-exito p-4 cuerpo font-semibold" role="status">
          {aviso}
        </p>
      )}

      <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
        {pideCodigo && (
          <Campo etiqueta="Tu código de cadencia" icono={<IconKey size={17} />} para="cuenta-codigo">
            <input
              id="cuenta-codigo"
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              inputMode="numeric"
              autoFocus
              placeholder="000000"
              className="input text-center text-2xl tracking-[.35em] font-bold tabular"
            />
            <span className="pista block">
              Te lo damos nosotros al dar de alta tu negocio. Sin él no se crea la cuenta.
            </span>
          </Campo>
        )}
        {vista !== "nueva" && (
          <Campo etiqueta="Correo" icono={<IconMail size={17} />} para="cuenta-email">
            <input
              id="cuenta-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="input"
              placeholder="tu@negocio.com"
            />
          </Campo>
        )}
        {vista !== "olvide" && (
          <Campo etiqueta="Contraseña" icono={<IconLock size={17} />} para="cuenta-pass">
            <span className="relative block">
              <input
                id="cuenta-pass"
                type={verPass ? "text" : "password"}
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoComplete={vista === "entrar" ? "current-password" : "new-password"}
                className="input pr-14"
                placeholder={vista === "entrar" ? "" : "Mínimo 8 caracteres"}
              />
              {/* Ver lo que se escribe: en un teclado de celular, con una
                  contraseña larga, es la diferencia entre entrar y rendirse. */}
              <button
                type="button"
                onClick={() => setVerPass((v) => !v)}
                aria-label={verPass ? "Ocultar la contraseña" : "Ver la contraseña"}
                aria-pressed={verPass}
                className="absolute right-2 top-1/2 -translate-y-1/2 size-11 grid place-items-center rounded-full text-tinta-2 hover:text-tinta"
              >
                {verPass ? <IconEyeOff size={20} /> : <IconEye size={20} />}
              </button>
            </span>
          </Campo>
        )}
        {error && (
          <p className="text-alerta text-sm anim-sacude" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || entrando || (pideCodigo && codigo.length !== 6)}
          aria-busy={busy || entrando}
          className="boton boton-principal w-full h-15 text-lg !h-[60px]"
        >
          {busy || entrando ? <span className="rueda" aria-hidden /> : null}
          {busy || entrando ? "Un momento…" : boton[vista]}
          {!busy && !entrando && <IconArrow size={20} />}
        </button>
      </form>

      <div className="mt-7 text-[15px]">
        {vista === "entrar" && (
          <>
            {/* El filete con el enlace en medio: separa sin poner una caja. */}
            <div className="flex items-center gap-4">
              <span className="h-px flex-1 bg-borde" />
              <button onClick={() => setVista("olvide")} className="h-11 px-2 underline underline-offset-4 text-tinta-2 hover:text-tinta">
                ¿Olvidé mi contraseña?
              </button>
              <span className="h-px flex-1 bg-borde" />
            </div>
            <button onClick={() => setVista("registro")} className="boton boton-suave w-full h-14 mt-2">
              ¿Primera vez? <b>Crea tu cuenta</b>
              <IconArrow size={18} />
            </button>
          </>
        )}
        {(vista === "registro" || vista === "olvide") && (
          <button onClick={() => setVista("entrar")} className="boton boton-suave w-full h-14">
            Ya tengo cuenta, quiero entrar
          </button>
        )}
        {session && vista === "nueva" && (
          <button onClick={() => signOut()} className="block h-11 underline text-tinta-2 mx-auto">
            Cerrar sesión
          </button>
        )}
      </div>


    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <Pantalla atras={{ href: "/", label: "Volver al inicio" }}>{children}</Pantalla>;
}

/** Un campo con su icono y su etiqueta arriba, como en el resto de la app. */
function Campo({
  etiqueta,
  icono,
  para,
  children,
}: {
  etiqueta: string;
  icono: React.ReactNode;
  para: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={para} className="flex items-center gap-2.5 mb-2">
        <span className="icono-caja size-8 text-tinta-2">{icono}</span>
        <span className="font-semibold">{etiqueta}</span>
      </label>
      {children}
    </div>
  );
}
