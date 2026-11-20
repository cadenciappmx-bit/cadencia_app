// Subir el menú (PDF o foto) al almacenamiento, y no dentro del negocio.
//
// Cada negocio escribe en su propia carpeta, que es el identificador de quien
// subió: así nadie puede pisar el archivo de otro. Lo que queda guardado en el
// negocio es solo la dirección pública.

import { supabase } from "./supabase/client";

const BALDE = "menus";

const limpio = (nombre: string) =>
  nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-60) || "menu";

export async function subirMenu(f: File): Promise<{ ok: true; url: string } | { ok: false; reason: string }> {
  try {
    const sb = supabase();
    const { data: sesion } = await sb.auth.getSession();
    const uid = sesion.session?.user.id;
    if (!uid) return { ok: false, reason: "Vuelve a entrar a tu cuenta e inténtalo de nuevo." };

    const ruta = `${uid}/${Date.now()}-${limpio(f.name)}`;
    const { error } = await sb.storage.from(BALDE).upload(ruta, f, { contentType: f.type, upsert: false });
    if (error) return { ok: false, reason: `No pudimos subir el archivo. ${error.message}` };

    const { data } = sb.storage.from(BALDE).getPublicUrl(ruta);
    if (!data?.publicUrl) return { ok: false, reason: "Se subió, pero no pudimos obtener su dirección." };
    return { ok: true, url: data.publicUrl };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "No pudimos subir el archivo." };
  }
}
