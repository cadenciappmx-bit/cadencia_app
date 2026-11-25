"use client";

// La red de abajo del todo: si lo que truena es el armazón de la página, el
// `error.tsx` de al lado ya no existe, porque vive dentro de ese armazón.
//
// Por eso esto trae su propio <html> y sus propios estilos escritos a mano: en
// este punto no se puede dar por hecho que la hoja de estilos cargó.

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "#F7F5F0",
          color: "#16233A",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: 360 }}>
          <div
            aria-hidden
            style={{ width: 14, height: 14, borderRadius: 999, background: "#E39B2E", margin: "0 auto 20px" }}
          />
          <h1 style={{ fontSize: 24, lineHeight: 1.2, margin: 0, fontWeight: 700 }}>No pudimos abrir cadencia</h1>
          <p style={{ color: "#5B6475", marginTop: 8, lineHeight: 1.5 }}>
            Nada se perdió. Vuelve a intentarlo; si sigue igual, cierra y abre la página.
          </p>
          <button
            onClick={reset}
            style={{
              marginTop: 28,
              width: "100%",
              height: 56,
              borderRadius: 999,
              border: "none",
              background: "#E39B2E",
              color: "#16233A",
              fontSize: 16,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Intentar de nuevo
          </button>
          {error.digest && (
            <p style={{ color: "#5B6475", fontSize: 14, marginTop: 24 }}>Referencia: {error.digest}</p>
          )}
        </div>
      </body>
    </html>
  );
}
