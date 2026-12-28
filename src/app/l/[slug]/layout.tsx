// El layout del local, de servidor, para poder declarar metadatos.
//
// La pantalla en sí es de cliente y vive en `LocalShell`. Aquí arriba solo va
// lo que necesita el servidor: el título, la descripción y la imagen que se
// ven cuando alguien comparte el enlace del negocio por WhatsApp.
//
// Importa porque ese enlace es el que circula de verdad: el que se programa
// en los NFC y el que un cliente le pasa a otro.

import type { Metadata } from "next";
import { LocalShell } from "@/components/local/LocalShell";
import { negocioPublico, queOfrece } from "@/lib/negocio-publico";

export async function generateMetadata({ params }: LayoutProps<"/l/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const b = await negocioPublico(slug);
  // Sin datos no se inventa nada: queda la ficha general de cadencia.
  if (!b) return {};

  const titulo = b.name;
  const descripcion = `${queOfrece(b)} Tu tarjeta vive en Apple y Google Wallet, sin descargar nada.`;
  const url = `/l/${b.slug}`;
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: "cadencia", locale: "es_MX", url, title: titulo, description: descripcion },
    twitter: { card: "summary_large_image", title: titulo, description: descripcion },
  };
}

export default async function LocalLayout({ children, params }: LayoutProps<"/l/[slug]">) {
  return <LocalShell params={params}>{children}</LocalShell>;
}
