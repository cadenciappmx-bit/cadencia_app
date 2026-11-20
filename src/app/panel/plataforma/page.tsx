// El tablero se mudó a /plataforma, fuera del panel de negocio. Esta página
// solo existe para que el enlace viejo no se quede roto.
import { redirect } from "next/navigation";

export default function AntiguaPlataforma() {
  redirect("/plataforma");
}
