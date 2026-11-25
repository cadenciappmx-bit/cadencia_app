// Llamadas a Supabase desde el servidor (rutas de /api). Usa la misma llave
// publicable que el navegador: lo que protege los datos son las reglas RLS y
// las funciones públicas, no la llave.

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseListo = Boolean(URL && KEY);

/**
 * Lo mismo que `rpcServidor`, pero diciendo *por qué* no hubo respuesta.
 *
 * `rpcServidor` devuelve null tanto si la base contestó "no hay nada" como si
 * no contestó. Casi siempre da igual. Hay un sitio donde no da igual en
 * absoluto: el pase de Apple. Ahí, confundir "esta tarjeta no existe" con "la
 * base no contestó" significa responderle 401 al iPhone, y un 401 le dice a
 * Apple que dé de baja el pase del teléfono. Para siempre, y de todos los
 * clientes a la vez si la base está caída.
 *
 * `hubo` es false solo cuando no se pudo preguntar: la base no contestó, se
 * cayó la conexión o devolvió un error del servidor.
 */
export async function rpcDetallado<T>(
  fn: string,
  args: Record<string, unknown>,
  token?: string,
): Promise<{ hubo: boolean; datos: T | null }> {
  if (!URL || !KEY) return { hubo: false, datos: null };
  let r: Response;
  try {
    r = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: KEY,
        authorization: `Bearer ${token || KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
    });
  } catch {
    return { hubo: false, datos: null };
  }
  // 4xx es la base contestando que no (permiso, dato mal escrito); 5xx y
  // compañía son la base sin contestar.
  if (!r.ok) return { hubo: r.status < 500, datos: null };
  const txt = await r.text();
  if (!txt || txt === "null") return { hubo: true, datos: null };
  try {
    return { hubo: true, datos: JSON.parse(txt) as T };
  } catch {
    return { hubo: true, datos: null };
  }
}

/** Llama una función de Postgres. `token` sirve para actuar como un dueño
 *  con su sesión iniciada; sin él va como visitante anónimo. */
export async function rpcServidor<T>(
  fn: string,
  args: Record<string, unknown>,
  token?: string,
): Promise<T | null> {
  return (await rpcDetallado<T>(fn, args, token)).datos;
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
