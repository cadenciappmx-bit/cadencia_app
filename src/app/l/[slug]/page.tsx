"use client";

import { use, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { LocalView } from "@/components/local/LocalView";

export default function LocalPage({ params }: PageProps<"/l/[slug]">) {
  const { slug } = use(params);
  const { ready, db, meId, tap } = useStore();
  const router = useRouter();
  const b = db.business;
  const me = db.customers.find((c) => c.id === meId);
  const directo = ready && b.slug === slug && b.standAbre === "tarjeta";
  // La clave del stand viaja con el salto: es de donde sale saber qué
  // sucursal trajo a quien se inscribe.
  const deStand = useSearchParams().get("s");

  // Con "directo a la tarjeta", el stand se salta la portada.
  useEffect(() => {
    if (!directo) return;
    const cola = !me && deStand ? `?s=${encodeURIComponent(deStand)}` : "";
    router.replace(`/l/${slug}/${me ? "tarjeta" : "unirme"}${cola}`);
  }, [directo, me, router, slug, deStand]);

  if (directo) return <div className="p-5 space-y-4" aria-busy="true"><div className="skeleton h-44" /><div className="skeleton h-16" /></div>;
  return <LocalView b={b} me={me} onTap={tap} />;
}
