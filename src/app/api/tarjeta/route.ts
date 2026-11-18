// Guarda la sesión del cliente en una cookie que pone el servidor.
//
// Antes vivía solo en localStorage y Safari del iPhone borra eso tras unos días
// sin visitar el sitio, así que el cliente perdía su tarjeta y tenía que volver
// a verificarse. Una cookie puesta con Set-Cookie no entra en esa limpieza.
//
// La cookie guarda { slug: token } y la puede leer el navegador, igual que antes:
// el token por sí solo no sirve para nada más que ver la tarjeta de ese cliente.

import { cookies } from "next/headers";

const COOKIE = "cadencia_tarjetas";
const MAX_NEGOCIOS = 10; // suficiente para los locales de una persona
const DURACION = 60 * 60 * 24 * 400; // 400 días: el máximo que aceptan los navegadores

const slugValido = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,58}$/.test(s);
const tokenValido = (t: unknown): t is string => typeof t === "string" && /^[0-9a-f]{64}$/.test(t);

function leer(valor: string | undefined): Record<string, string> {
  if (!valor) return {};
  try {
    const obj: unknown = JSON.parse(valor);
    if (!obj || typeof obj !== "object") return {};
    const limpio: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (slugValido(k) && tokenValido(v)) limpio[k] = v;
    }
    return limpio;
  } catch {
    return {};
  }
}

export async function POST(req: Request) {
  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const { slug, token } = (cuerpo ?? {}) as { slug?: unknown; token?: unknown };
  if (!slugValido(slug)) return Response.json({ ok: false }, { status: 400 });
  if (token !== null && !tokenValido(token)) return Response.json({ ok: false }, { status: 400 });

  const galleta = await cookies();
  const actual = leer(galleta.get(COOKIE)?.value);

  // Al guardar, el negocio nuevo queda al final; si se pasa del tope se va el más viejo.
  delete actual[slug];
  if (token) actual[slug] = token;
  const entradas = Object.entries(actual).slice(-MAX_NEGOCIOS);

  if (entradas.length === 0) {
    galleta.delete(COOKIE);
  } else {
    galleta.set(COOKIE, JSON.stringify(Object.fromEntries(entradas)), {
      path: "/",
      maxAge: DURACION,
      sameSite: "lax",
      httpOnly: false, // la app la lee para pedir su tarjeta
      // El proxy del hospedaje avisa por encabezado si el visitante venía por https.
      secure: (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "")) === "https",
    });
  }
  return Response.json({ ok: true });
}
