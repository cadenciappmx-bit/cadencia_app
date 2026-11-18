import { createRoot } from "react-dom/client";
import { useRoute } from "./router";

import Home from "@/app/page";
import LocalLayout from "@/app/l/[slug]/layout";
import LocalPage from "@/app/l/[slug]/page";
import UnirmePage from "@/app/l/[slug]/unirme/page";
import TarjetaPage from "@/app/l/[slug]/tarjeta/page";
import OpinarPage from "@/app/l/[slug]/opinar/page";
import EntrarPage from "@/app/l/[slug]/entrar/page";
import PanelLayout from "@/app/panel/layout";
import HoyPage from "@/app/panel/page";
import ClientesPage from "@/app/panel/clientes/page";
import ClientePage from "@/app/panel/clientes/[id]/page";
import EscanerPage from "@/app/panel/escaner/page";
import OpinionesPage from "@/app/panel/opiniones/page";
import AnalisisPage from "@/app/panel/analisis/page";
import AltaPage from "@/app/alta/page";
import AjustesPage from "@/app/panel/ajustes/page";
import DemoPage from "@/app/demo/page";

// Promesa ya resuelta que React.use() lee sin suspender.
function resolved<T>(value: T): Promise<T> {
  const p = Promise.resolve(value) as Promise<T> & { status: string; value: T };
  p.status = "fulfilled";
  p.value = value;
  return p;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function App() {
  const route = useRoute();
  const parts = route.path.split("/").filter(Boolean);
  const searchParams = resolved(route.query) as any;

  if (parts[0] === "l" && parts[1]) {
    const params = resolved({ slug: parts[1] }) as any;
    const Page = ({ unirme: UnirmePage, tarjeta: TarjetaPage, opinar: OpinarPage, entrar: EntrarPage } as Record<string, any>)[parts[2]] ?? LocalPage;
    return (
      <LocalLayout params={params}>
        <Page key={route.path} params={params} searchParams={searchParams} />
      </LocalLayout>
    );
  }

  if (parts[0] === "panel") {
    let page;
    if (parts[1] === "clientes" && parts[2]) page = <ClientePage params={resolved({ id: parts[2] }) as any} searchParams={searchParams} />;
    else if (parts[1] === "clientes") page = <ClientesPage params={resolved({}) as any} searchParams={searchParams} />;
    else if (parts[1] === "escaner") page = <EscanerPage />;
    else if (parts[1] === "opiniones") page = <OpinionesPage />;
    else if (parts[1] === "analisis") page = <AnalisisPage />;
    else if (parts[1] === "ajustes") page = <AjustesPage />;
    else page = <HoyPage />;
    return (
      <PanelLayout params={resolved({}) as any}>
        <div key={route.path + JSON.stringify(route.query)}>{page}</div>
      </PanelLayout>
    );
  }
  if (parts[0] === "alta") return <AltaPage />;
  if (parts[0] === "demo") return <DemoPage />;
  return <Home key={route.path} />;
}

createRoot(document.getElementById("root")!).render(<App />);
