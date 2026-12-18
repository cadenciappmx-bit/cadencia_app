import type { Metadata } from "next";
import Link from "next/link";
import { CONTACTO } from "@/lib/contacto";
import { Pantalla } from "@/components/ui/Cabecera";

export const metadata: Metadata = {
  title: "Aviso de privacidad · cadencia",
  description: "Qué datos guardamos, para qué, quién los ve y cómo pedir que los borren.",
};

export default function PrivacidadPage() {
  return (
    <Pantalla atras={{ href: "/", label: "Volver al inicio" }} ancho="max-w-3xl" pie={false}>
      <div className="pb-10 [&_h2]:text-[22px] [&_h2]:font-bold [&_h2]:tracking-[-.02em] [&_h2]:mt-10 [&_p]:mt-3 [&_p]:text-tinta-2 [&_p]:leading-relaxed [&_li]:text-tinta-2 [&_ul]:mt-3 [&_ul]:space-y-2 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="text-[32px] sm:text-[40px] font-bold leading-[1.05] tracking-[-.03em]">Aviso de privacidad</h1>
        <p className="text-sm">Última actualización: 18 de noviembre de 2026.</p>

        <h2>Quién es quién</h2>
        <p>
          cadencia es el software que usan negocios locales para su programa de lealtad. Cuando te inscribes a la tarjeta de un
          negocio, <strong>ese negocio es el dueño de tus datos</strong> y decide qué hacer con ellos. cadencia los guarda y los
          procesa por encargo suyo, y no los usa para nada más.
        </p>

        <h2>Qué guardamos de ti</h2>
        <ul>
          <li>Tu nombre y tu teléfono de 10 dígitos, que es como te encuentran en el local.</li>
          <li>El día y el mes de tu cumpleaños, si lo das. No guardamos el año.</li>
          <li>Tus visitas, sellos, puntos o saldo, y los premios que has usado.</li>
          <li>Las opiniones que dejes sobre el negocio.</li>
          <li>Una sesión en tu navegador para reconocerte sin pedirte datos otra vez.</li>
          <li>Cuántas veces se abrió la página del local y qué botones se tocaron, en números, sin ligarlo a tu nombre.</li>
          <li>
            Las fechas especiales que tú decidas guardar, si el negocio ofrece esa opción: el día y el mes, cómo le
            dices a esa persona («Mamá»), y una nota si la escribes.
          </li>
        </ul>
        <p>
          No pedimos ni guardamos tu domicilio, tu correo, tu RFC ni datos de tarjetas bancarias. cadencia no cobra pagos: lo que
          pagas, lo pagas en el negocio como siempre.
        </p>

        <h2>Las fechas de otras personas</h2>
        <p>
          Algunos negocios —florerías, pastelerías— te dejan guardar fechas de gente a la que acostumbras regalarle:
          el cumpleaños de tu mamá, tu aniversario. Esas fechas las escribes tú y son opcionales: el negocio no te
          las puede exigir para darte tu tarjeta.
        </p>
        <p>
          De esa otra persona guardamos <b>solo dos cosas</b>: el día y el mes, y la palabra con la que tú la
          nombras. <b>Nunca su nombre completo, su teléfono ni ningún otro dato suyo</b>, y nunca le escribimos ni
          la contactamos: el recordatorio te llega a ti, no a ella. Lo guardamos así a propósito, porque esa persona
          no nos dio su permiso y no tiene por qué aparecer en ningún lado.
        </p>
        <p>
          Puedes ver, corregir y <b>borrar</b> cualquiera de esas fechas desde tu tarjeta, cuando quieras y sin
          pedirle permiso a nadie. Si borras tu tarjeta, se van con ella.
        </p>

        <h2>Para qué los usamos</h2>
        <p>
          Para llevar tu tarjeta, avisarte de tus premios y de lo que está por vencer, y para que el negocio sepa a quién atender.
          El negocio puede escribirte por WhatsApp, uno por uno, sobre tu tarjeta. Nunca vendemos tus datos ni los compartimos con
          anunciantes.
        </p>

        <h2>Quién los puede ver</h2>
        <ul>
          <li>El negocio donde te inscribiste, y solo ese. Un negocio nunca ve los clientes de otro.</li>
          <li>Su personal, que entra con un PIN y queda registrado en cada movimiento.</li>
          <li>Nuestro proveedor de base de datos (Supabase, con servidores en Estados Unidos), que la aloja por encargo nuestro.</li>
          <li>Si guardas tu tarjeta en la Billetera de Google, esa copia vive en tu cuenta de Google y se rige por sus términos.</li>
        </ul>

        <h2>Cuánto tiempo</h2>
        <p>
          Mientras el negocio siga usando cadencia y tú no pidas que te borren. Tus saldos pueden vencer por inactividad si el
          negocio así lo configuró; eso lo verás en tu tarjeta.
        </p>

        <h2>Tus derechos</h2>
        <p>
          Puedes pedir ver, corregir o borrar tus datos, y dejar de recibir mensajes. Dile al negocio donde te inscribiste, que es
          quien los tiene. Si no te responde, escríbenos a{" "}
          <a href={`mailto:${CONTACTO.correo}`} className="underline font-semibold text-tinta">{CONTACTO.correo}</a> y lo
          gestionamos con ellos. Te contestamos en un plazo de 20 días hábiles.
        </p>

        <h2>Seguridad</h2>
        <p>
          Los datos viajan cifrados, cada negocio está aislado del resto por reglas en la base de datos, y los PIN del personal se
          guardan cifrados, sin forma de leerlos. Nadie puede cambiar saldos a mano desde la app: todo pasa por reglas en el
          servidor y queda registrado.
        </p>

        <h2>Cambios</h2>
        <p>
          Si esto cambia, actualizamos la fecha de arriba y publicamos la versión nueva en esta misma dirección.
        </p>

        <p className="mt-10 text-sm">
          cadencia · {CONTACTO.ciudad} ·{" "}
          <Link href="/soporte" className="underline">Soporte</Link>
        </p>
      </div>
    </Pantalla>
  );
}
