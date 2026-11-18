"use client";

// "¿Ya tienes tarjeta?": el cliente entra con su celular y un código, desde
// cualquier teléfono o navegador, sin crear una tarjeta nueva.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore, type CodeRequest } from "@/lib/store";
import { VerifyCode } from "@/components/local/VerifyCode";
import { IconBack } from "@/components/ui/icons";

export default function EntrarPage() {
  const { db, requestCode } = useStore();
  const router = useRouter();
  const b = db.business;
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<Extract<CodeRequest, { ok: true }> | null>(null);
  const [error, setError] = useState<string | "notfound">("");

  const digits = phone.replace(/\D/g, "").slice(0, 10);
  const fmt = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)].filter(Boolean).join(" ");

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await requestCode(digits);
    if (!r.ok) return setError(r.reason);
    setError("");
    setSent(r);
  };

  return (
    <div className="px-5 pt-5 pb-4">
      <Link href={`/l/${b.slug}`} className="inline-flex items-center gap-2 text-pizarra h-11 -ml-1 px-1">
        <IconBack size={20} /> {b.name}
      </Link>

      <h1 className="text-[26px] font-bold leading-tight mt-3">{sent ? `Hola, ${sent.firstName}` : "Entra a tu tarjeta"}</h1>
      {!sent && <p className="text-pizarra mt-1">Escribe el celular con el que te registraste en {b.name}.</p>}

      <div className="mt-6">
        {sent ? (
          <VerifyCode
            phone={digits}
            initial={sent}
            onVerified={() => router.push(`/l/${b.slug}/tarjeta`)}
            onChangePhone={() => setSent(null)}
          />
        ) : (
          <form onSubmit={send} className="space-y-4" noValidate>
            <label className="block">
              <span className="block font-semibold mb-1.5">Tu celular</span>
              <div className="flex items-center input">
                <span className="text-pizarra pr-2 border-r border-linea mr-3">+52</span>
                <input
                  id="entrar-tel"
                  value={fmt}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setError("");
                  }}
                  inputMode="numeric"
                  autoComplete="tel-national"
                  autoFocus
                  placeholder="662 123 4567"
                  className="flex-1 bg-transparent outline-none tabular"
                />
              </div>
            </label>
            {error === "notfound" ? (
              <div className="rounded-2xl bg-crema p-4 text-[15px]" role="alert">
                No encontramos una tarjeta de {b.name} con ese número.{" "}
                <Link href={`/l/${b.slug}/unirme`} className="font-semibold underline">
                  Crea tu tarjeta
                </Link>
              </div>
            ) : (
              error && (
                <p className="text-alerta text-sm" role="alert">
                  {error}
                </p>
              )
            )}
            <button type="submit" disabled={digits.length !== 10} className="w-full h-14 rounded-full bg-noche text-white text-lg font-semibold disabled:opacity-40">
              Enviarme un código
            </button>
            <p className="text-sm text-pizarra text-center">
              ¿Primera vez?{" "}
              <Link href={`/l/${b.slug}/unirme`} className="underline text-noche font-semibold">
                Únete a la tarjeta
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
