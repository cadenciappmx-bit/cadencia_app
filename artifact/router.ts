// Router en memoria para la versión publicada (sin servidor de Next.js).
import { useSyncExternalStore } from "react";

export type Route = { path: string; query: Record<string, string> };
function fromHash(): Route {
  // Ruta inicial desde el hash (#/panel/escaner), usada por los teléfonos de la demo.
  const h = typeof location !== "undefined" ? location.hash : "";
  if (!h.startsWith("#/")) return { path: "/", query: {} };
  const [p, qs] = h.slice(1).split("?");
  return { path: p, query: Object.fromEntries(new URLSearchParams(qs ?? "")) };
}

let current: Route = fromHash();
const listeners = new Set<() => void>();

export function navigate(href: string) {
  const [path, qs] = href.split("?");
  current = { path: path || "/", query: Object.fromEntries(new URLSearchParams(qs ?? "")) };
  listeners.forEach((l) => l());
  window.scrollTo(0, 0);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const get = () => current;
export const useRoute = () => useSyncExternalStore(subscribe, get, get);
