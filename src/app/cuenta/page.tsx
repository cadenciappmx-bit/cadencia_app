"use client";

// Cuenta del dueño: iniciar sesión, crear cuenta y recuperar contraseña.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { codigoGuardado, guardarCodigo } from "@/lib/codigo-alta";
import { useStore } from "@/lib/store";
import { supabaseConfigured } from "@/lib/supabase/client";
import { Logo } from "@/components/brand/Logo";
import { IconBack } from "@/components/ui/icons";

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
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState(sp.confirmado === "1" ? "¡Correo confirmado! Ya puedes entrar." : "");

  // Con sesión iniciada (y sin estar cambiando contraseña) va directo al panel.
  useEffect(() => {
    if (authChecked && session && vista !== "nueva") router.replace(siguiente);
  }, [authChecked, session, vista, router, siguiente]);

  if (!supabaseConfigured) {
    return (
      <Shell>
        <p className="text-pizarra">Esta versión es solo de demostración y no tiene cuentas.</p>
        <Link href="/demo" className="mt-6 inline-flex h-12 px-6 items-center rounded-full bg-noche text-white font-semibold">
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
    } else if (vista === "registro") {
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
      <h1 className="text-[28px] font-bold leading-tight">{titulos[vista]}</h1>
      <p className="text-pizarra mt-1">
        {vista === "registro"
          ? siguiente === "/alta"
            ? "Primero tu cuenta; enseguida das de alta tu negocio. Tu personal usará un PIN en el escáner."
            : "Para dueños y gerentes. Tu personal usará un PIN en el escáner."
          : vista === "entrar"
            ? "Con el correo y la contraseña de tu negocio."
            : ""}
      </p>

      {aviso && (
        <p className="mt-5 rounded-2xl bg-exito/10 text-exito p-4 text-[15px] font-semibold" role="status">
          {aviso}
        </p>
      )}

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        {pideCodigo && (
          <label className="block">
            <span className="block font-semibold mb-1.5">Tu código de cadencia</span>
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
            <span className="block text-sm text-pizarra mt-1.5">
              Te lo damos nosotros al dar de alta tu negocio. Sin él no se crea la cuenta.
            </span>
          </label>
        )}
        {vista !== "nueva" && (
          <label className="block">
            <span className="block font-semibold mb-1.5">Correo</span>
            <input
              id="cuenta-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="input"
              placeholder="tu@negocio.com"
            />
          </label>
        )}
        {vista !== "olvide" && (
          <label className="block">
            <span className="block font-semibold mb-1.5">Contraseña</span>
            <input
              id="cuenta-pass"
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              autoComplete={vista === "entrar" ? "current-password" : "new-password"}
              className="input"
              placeholder={vista === "entrar" ? "" : "Mínimo 8 caracteres"}
            />
          </label>
        )}
        {error && (
          <p className="text-alerta text-sm" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || (pideCodigo && codigo.length !== 6)}
          className="w-full h-14 rounded-full bg-noche text-white text-lg font-semibold disabled:opacity-50"
        >
          {busy ? "Un momento…" : boton[vista]}
        </button>
      </form>

      <div className="mt-6 space-y-1 text-[15px]">
        {vista === "entrar" && (
          <>
            <button onClick={() => setVista("olvide")} className="block h-11 underline">
              Olvidé mi contraseña
            </button>
            <button onClick={() => setVista("registro")} className="block h-11 font-semibold underline">
              ¿Primera vez? Crea tu cuenta
            </button>
          </>
        )}
        {(vista === "registro" || vista === "olvide") && (
          <button onClick={() => setVista("entrar")} className="block h-11 font-semibold underline">
            Ya tengo cuenta, quiero entrar
          </button>
        )}
        {session && vista === "nueva" && (
          <button onClick={() => signOut()} className="block h-11 underline text-pizarra">
            Cerrar sesión
          </button>
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 bg-crema">
      <header className="bg-noche text-white">
        <div className="max-w-md mx-auto px-5 h-14 flex items-center gap-3">
          <Link href="/" className="text-white/80" aria-label="Inicio">
            <IconBack size={20} />
          </Link>
          <Logo size={22} />
        </div>
      </header>
      <main className="max-w-md mx-auto px-5 py-8">{children}</main>
    </div>
  );
}
