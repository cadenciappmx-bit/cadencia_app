// Llamadas a Supabase desde el servidor (rutas de /api). Usa la misma llave
// publicable que el navegador: lo que protege los datos son las reglas RLS y
// las funciones públicas, no la llave.

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseListo = Boolean(URL && KEY);

/** Llama una función de Postgres. `token` sirve para actuar como un dueño
 *  con su sesión iniciada; sin él va como visitante anónimo. */
export async function rpcServidor<T>(
  fn: string,
  args: Record<string, unknown>,
  token?: string,
): Promise<T | null> {
  if (!URL || !KEY) return null;
  const r = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: KEY,
      authorization: `Bearer ${token || KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!r.ok) return null;
  const txt = await r.text();
  if (!txt || txt === "null") return null;
  try {
    return JSON.parse(txt) as T;
  } catch {
    return null;
  }
}

/** Lee filas de una tabla con la sesión de quien llama (las reglas RLS
 *  deciden qué puede ver). Devuelve null si no se pudo. */
export async function tablaServidor<T>(
  consulta: string,
  token: string,
): Promise<T[] | null> {
  if (!URL || !KEY) return null;
  const r = await fetch(`${URL}/rest/v1/${consulta}`, {
    headers: { apikey: KEY, authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!r.ok) return null;
  try {
    return (await r.json()) as T[];
  } catch {
    return null;
  }
}
