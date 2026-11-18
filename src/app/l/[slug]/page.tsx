"use client";

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { LocalView } from "@/components/local/LocalView";

export default function LocalPage({ params }: PageProps<"/l/[slug]">) {
  const { slug } = use(params);
  const { ready, db, meId, tap } = useStore();
  const router = useRouter();
  const b = db.business;
  const me = db.customers.find((c) => c.id === meId);
  const directo = ready && b.slug === slug && b.standAbre === "tarjeta";

  // Con "directo a la tarjeta", el stand se salta la portada.
  useEffect(() => {
    if (!directo) return;
    router.replace(`/l/${slug}/${me ? "tarjeta" : "unirme"}`);
  }, [directo, me, router, slug]);

  if (directo) return <div className="p-5 space-y-4" aria-busy="true"><div className="skeleton h-44" /><div className="skeleton h-16" /></div>;
  return <LocalView b={b} me={me} onTap={tap} />;
}
