"use client";

// Donde cae el cliente al escanear el código del mostrador.
//
// No hay nada que escribir ni nada que decidir: la página cambia el código por
// su sesión y lo manda a su tarjeta. Si el código ya se usó o se venció, lo
// dice claro y lo manda a pedir otro, que es lo único que puede hacer.

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { CargaMarca } from "@/components/brand/CargaMarca";
import { IconAlert } from "@/components/ui/icons";

export default function EntregaPage({ params }: PageProps<"/l/[slug]/entrega/[codigo]">) {
  const { slug, codigo } = use(params);
  const { db, recogerTarjeta } = useStore();
  const router = useRouter();
  const [error, setError] = useState("");

  // Una sola vez: la entrega se gasta al usarla, y en desarrollo React monta
  // dos veces. Sin esto, el segundo intento se encuentra el código ya usado.
  const yaFue = useRef(false);

  useEffect(() => {
    if (yaFue.current) return;
    yaFue.current = true;
    let vivo = true;
    recogerTarjeta(slug, codigo).then((r) => {
      if (!vivo) return;
      if (r.ok) router.replace(`/l/${slug}/tarjeta`);
      else setError(r.reason);
    });
    return () => {
      vivo = false;
    };
  }, [slug, codigo, recogerTarjeta, router]);

  if (!error) return <CargaMarca listo={false} mensaje="Buscando tu tarjeta…" />;

  return (
    <div className="px-6 py-16 text-center">
      <span className="icono-caja icono-caja-ambar mx-auto mb-5" style={{ width: 56, height: 56 }}>
        <IconAlert size={26} />
      </span>
      <h1 className="text-[24px] font-bold leading-tight">Este código ya no sirve</h1>
      <p className="text-tinta-2 mt-2 max-w-xs mx-auto">{error}</p>
      <p className="text-tinta-2 mt-4 max-w-xs mx-auto text-[15px]">
        Pídeselo otra vez a quien te atiende en {db.business.name}: se hace en un segundo y vale diez minutos.
      </p>
      <Link href={`/l/${slug}`} className="boton boton-suave mt-7 h-12 px-6">
        Ir a {db.business.name}
      </Link>
    </div>
  );
}
