// Una dirección que no existe.
//
// Pasa de verdad y no por descuido: un stand impreso con el slug mal escrito, un
// enlace viejo de un local que cambió de nombre, un QR mal leído. Lo que no
// puede pasar es que la persona se quede mirando una pantalla en inglés sin
// saber a dónde ir.

import Link from "next/link";
import { IconSearch } from "@/components/ui/icons";

export default function NoEncontrado() {
  return (
    <div className="flex-1 bg-fondo grid place-items-center px-6 py-16">
      <div className="max-w-sm text-center">
        <span className="icono-caja mx-auto mb-5" style={{ width: 56, height: 56 }}>
          <IconSearch size={26} />
        </span>
        <h1 className="text-[24px] font-bold leading-tight">Aquí no hay nada</h1>
        <p className="text-tinta-2 mt-2">
          Esta dirección no existe o cambió. Si llegaste por el código de un local, vuelve a escanearlo.
        </p>
        <Link href="/" className="boton boton-principal mt-7 h-14 px-8 w-full">
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}
