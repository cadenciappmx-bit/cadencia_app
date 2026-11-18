import { supabaseConfigured } from "./supabase/client";

// "Dar de alta un negocio": con servidor, primero hay que tener cuenta.
export const ALTA_SIN_CUENTA = "/cuenta?vista=registro&siguiente=/alta";

export function altaHref(session: unknown) {
  return supabaseConfigured && !session ? ALTA_SIN_CUENTA : "/alta";
}
