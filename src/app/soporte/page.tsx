import type { Metadata } from "next";
import Link from "next/link";
import { CONTACTO, waLink } from "@/lib/contacto";
import { Pantalla } from "@/components/ui/Cabecera";
import { IconChat, IconWhats } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Soporte · cadencia",
  description: "Cómo te ayudamos, seas cliente de un negocio o dueño de uno.",
};

const CLIENTES = [
  ["No me llegó el código para entrar a mi tarjeta",
   "Pídeselo a quien te atiende en el local: ellos pueden identificarte con tu número de teléfono y sumarte tu visita aunque no traigas el código."],
  ["Cambié de teléfono y perdí mi tarjeta",
   "No se pierde: tus sellos viven en el sistema del negocio, no en tu teléfono. En el local pueden encontrarte con tu número."],
  ["Ya no quiero que me escriban, o quiero que borren mis datos",
   "Dile al negocio donde te inscribiste, que es quien tiene tus datos. Si no te responden, escríbenos y lo gestionamos con ellos."],
  ["¿Tengo que descargar una aplicación?",
   "No. Tu tarjeta vive en la página del local. Si quieres, la puedes guardar en la cartera de tu celular."],
];

const NEGOCIOS = [
  ["Perdí mi stand o se maltrató",
   "Entra a tu panel, a Ajustes → Tu stand. Ahí están tu QR, tu enlace y un cartel para imprimir. El enlace nunca cambia."],
  ["Se me olvidó la contraseña",
   "En la pantalla de entrar, toca \"Olvidé mi contraseña\" y te llega un enlace al correo de tu cuenta."],
  ["Un empleado sumó visitas de más",
   "En Análisis ves los movimientos por empleado y el sistema te avisa si alguien registra fuera de lo normal. Las visitas se pueden deshacer."],
  ["Quiero cambiar de sellos a puntos (o al revés)",
   "Se puede cuando quieras, en Ajustes → Programa. Te mostramos cómo quedan los saldos de tus clientes antes de guardar."],
];

export default function SoportePage() {
  const wa = waLink("Hola, necesito ayuda con cadencia.");
  return (
    <Pantalla atras={{ href: "/", label: "Volver al inicio" }} ancho="max-w-3xl" pie={false}>
      <div className="pb-10">
        <h1 className="text-[32px] sm:text-[40px] font-bold leading-[1.05] tracking-[-.03em]">¿En qué te ayudamos?</h1>
        <p className="mt-3 text-tinta-2 text-[17px]">
          Contestamos de lunes a sábado. Si tu negocio está en {CONTACTO.ciudad.split(",")[0]}, también vamos en persona.
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          <a
            href={`mailto:${CONTACTO.correo}`}
            className="boton boton-principal h-14 px-6"
          >
            <IconChat size={20} /> {CONTACTO.correo}
          </a>
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="boton boton-suave h-14 px-6">
              <IconWhats size={20} /> WhatsApp
            </a>
          )}
        </div>

        <Bloque titulo="Si eres cliente de un negocio" items={CLIENTES} />
        <Bloque titulo="Si tienes un negocio con cadencia" items={NEGOCIOS} />

        <section className="mt-12 tarjeta p-6">
          <h2 className="font-semibold text-lg">¿No está aquí lo que necesitas?</h2>
          <p className="text-tinta-2 mt-1">
            Escríbenos a <a href={`mailto:${CONTACTO.correo}`} className="underline font-semibold text-tinta">{CONTACTO.correo}</a> y
            cuéntanos qué pasó y en qué pantalla. Entre más concreto, más rápido lo resolvemos.
          </p>
          <p className="text-tinta-2 text-sm mt-4">
            Sobre tus datos: <Link href="/privacidad" className="underline">aviso de privacidad</Link>.
          </p>
        </section>
      </div>
    </Pantalla>
  );
}

function Bloque({ titulo, items }: { titulo: string; items: string[][] }) {
  return (
    <section className="mt-12">
      <h2 className="text-[22px] font-bold tracking-[-.02em]">{titulo}</h2>
      <div className="mt-4 tarjeta divide-y divide-borde overflow-hidden">
        {items.map(([p, r]) => (
          <details key={p} className="group">
            <summary className="list-none cursor-pointer p-5 font-semibold flex gap-3 items-start">
              <span className="flex-1">{p}</span>
              <span className="text-tinta-2 group-open:rotate-45 transition-transform text-xl leading-none" aria-hidden>+</span>
            </summary>
            <p className="px-5 pb-5 -mt-1 text-tinta-2 text-[15px] leading-relaxed">{r}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
