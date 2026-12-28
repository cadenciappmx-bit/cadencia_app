import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { GUION_TEMA } from "@/lib/tema";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

const DESCRIPCION =
  "Menú o servicios, Wi-Fi y tarjeta de lealtad en un toque, para cualquier negocio con clientes que regresan.";

export const metadata: Metadata = {
  // Sin esto, las imágenes de Open Graph salen con ruta relativa y WhatsApp
  // no las puede pedir: la vista previa queda sin foto.
  metadataBase: new URL("https://www.appcadencia.com"),
  title: "cadencia",
  description: DESCRIPCION,
  // Lo que se ve al pegar el enlace en WhatsApp, Messenger o Telegram. La
  // imagen la toma Next de `src/app/opengraph-image.png`, que se dibuja con
  // `herramientas/generar-og.js` a partir de la geometría del logo.
  openGraph: {
    type: "website",
    siteName: "cadencia",
    locale: "es_MX",
    url: "https://www.appcadencia.com",
    title: "Un toque y tus clientes regresan",
    description: DESCRIPCION,
  },
  twitter: { card: "summary_large_image", title: "Un toque y tus clientes regresan", description: DESCRIPCION },
  // Para que "Añadir a pantalla de inicio" del iPhone abra a pantalla
  // completa, con su ícono, y no como un marcador más del navegador.
  //
  // La barra de estado va en negro y NO translúcida a propósito: translúcida
  // metería el contenido debajo del reloj y habría que tocar el viewport, que
  // hoy está bien y no se quiere mover.
  appleWebApp: { capable: true, title: "cadencia", statusBarStyle: "black" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#16233A",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-MX"
      data-tema="claro"
      // El guion de arriba cambia este atributo antes de que React hidrate.
      // Es a propósito: sin él, quien eligió oscuro vería un destello blanco.
      suppressHydrationWarning
      className={`${inter.variable} h-full antialiased`}
    >
      <head>
        {/* Antes del primer pintado: si eligió oscuro, que nunca vea el
            destello blanco de la pantalla clara. */}
        <script dangerouslySetInnerHTML={{ __html: GUION_TEMA }} />
        {/* La pantalla de entrada viene ya en el HTML, para que sea lo
            primero que se vea y no aparezca encima a medio camino. Si no hay
            JavaScript, nadie la va a quitar: mejor que ni salga. */}
        <noscript>
          <style>{`.carga-marca{display:none!important}`}</style>
        </noscript>
      </head>
      <body className="min-h-full flex flex-col">
        <StoreProvider>
          <Suspense fallback={<div className="flex-1" aria-busy="true" />}>{children}</Suspense>
        </StoreProvider>
      </body>
    </html>
  );
}
