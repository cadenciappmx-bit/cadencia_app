// Cuando algo le sale mal al iPhone con el pase, Apple nos lo cuenta aquí.
// Queda en la consola del hospedaje, que es donde uno lo va a buscar.

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const cuerpo = (await req.json()) as { logs?: unknown };
    const lineas = Array.isArray(cuerpo?.logs) ? cuerpo.logs.slice(0, 20) : [];
    for (const l of lineas) console.warn("[apple wallet]", String(l).slice(0, 500));
  } catch {
    // Un cuerpo que no se entiende no es motivo para contestar con error.
  }
  return new Response(null, { status: 200 });
}
