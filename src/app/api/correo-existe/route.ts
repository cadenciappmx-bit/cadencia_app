// ¿Ese correo puede recibir mensajes?
//
// No comprueba que el buzón exista —eso solo se sabe mandando un correo, que
// es justo lo que dejamos de hacer—. Comprueba lo de antes: que el dominio
// tenga a dónde entregar. Con eso se caen los inventados y los "gmial.com",
// que es el error que de verdad se comete al dictar un correo por teléfono.
//
// Se mira el DNS y nada más: no se manda nada, no se avisa a nadie, y tarda
// milisegundos. Quien escribe no espera.

import { promises as dns } from "dns";

export const runtime = "nodejs";

// Un dominio puede recibir correo de dos maneras: con registros MX, o —si no
// tiene ninguno— en la dirección del dominio a secas (RFC 5321). Y hay una
// tercera: el "MX nulo", un solo registro que apunta a ".", que quiere decir
// "aquí no se recibe correo, no insistas" (RFC 7505). Es lo que tiene
// cadencia.com, por ejemplo.
async function recibe(dominio: string): Promise<boolean> {
  try {
    const mx = await dns.resolveMx(dominio);
    if (mx.length) {
      // Hay MX: mandan ellos y no se mira nada más. Si el único que hay es el
      // nulo, la respuesta es no —y es un no de verdad, no un "quizá por la
      // dirección del dominio": el MX nulo existe justamente para cerrar esa
      // puerta. Es el caso de cadencia.com.
      return mx.some((m) => m.exchange && m.exchange !== ".");
    }
  } catch {
    // Sin MX no se descarta todavía: puede entregar por la dirección del
    // dominio. Se sigue a la comprobación de abajo.
  }
  try {
    await dns.resolve4(dominio);
    return true;
  } catch {}
  try {
    await dns.resolve6(dominio);
    return true;
  } catch {}
  return false;
}

export async function POST(req: Request) {
  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return Response.json({ ok: true }); // en la duda, pasar
  }
  const { correo } = (cuerpo ?? {}) as { correo?: unknown };
  if (typeof correo !== "string") return Response.json({ ok: true });

  const dominio = correo.trim().toLowerCase().split("@")[1] ?? "";
  if (!dominio || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dominio)) {
    return Response.json({ ok: false, motivo: "dominio" });
  }

  try {
    return Response.json({ ok: await recibe(dominio), motivo: "dominio" });
  } catch {
    // Si el DNS falla por nuestro lado, que pase. Un alta no se cae porque
    // nuestra consulta tuvo un mal rato.
    return Response.json({ ok: true });
  }
}
