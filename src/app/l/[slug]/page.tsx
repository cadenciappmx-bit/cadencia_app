"use client";

import { useStore } from "@/lib/store";
import { LocalView } from "@/components/local/LocalView";

export default function LocalPage() {
  const { db, meId, tap } = useStore();
  const me = db.customers.find((c) => c.id === meId);
  return <LocalView b={db.business} me={me} onTap={tap} />;
}
