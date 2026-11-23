"use client";

// Avisar por la tarjeta: la promo le llega al teléfono de quien ya la guardó,
// sin apps y sin pedirle su WhatsApp. Es el canal más barato que tiene el
// negocio, y por eso mismo el que más fácil se quema: por eso el freno.

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { PageTitle } from "@/components/panel/bits";
import { PasePreview } from "@/components/loyalty/PasePreview";
import { IconBack, IconCard, IconTrash } from "@/components/ui/icons";
import { relDays } from "@/lib/analytics";
import type { Aviso } from "@/lib/types";

const EJEMPLOS = [
  "Buen Fin: 3x2 en todos los cafés, jueves a domingo",
  "Martes de 3x2 en cortes, todo noviembre",
  "Esta semana, 20% en tu próxima consulta",
];

const DIAS = [
  { v: 1, t: "1 día" },
  { v: 3, t: "3 días" },
  { v: 7, t: "1 semana" },
  { v: 15, t: "2 semanas" },
  { v: 30, t: "1 mes" },
];

export default function AvisosPage() {
  const { db, enviarAviso, quitarAviso, borrarAviso, listarAvisos, mode } = useStore();
  const b = db.business;
  const [texto, setTexto] = useState("");
  const [dias, setDias] = useState(7);
  const [mandando, setMandando] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [borrando, setBorrando] = useState("");
  const [resultado, setResultado] = useState<{ bien: boolean; texto: string } | null>(null);
  const [historial, setHistorial] = useState<Aviso[]>([]);
  // Una sola marca de tiempo para la vista previa: no se recalcula en cada pintada.
  const [ahora] = useState(() => Date.now());

  const recargar = () => {
    Promise.resolve(listarAvisos())
      .then(setHistorial)
      .catch(() => {});
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(recargar, [b.id, mode]);

  const vigente = b.aviso && new Date(b.aviso.hasta).getTime() > ahora ? b.aviso : null;

  const quitar = async () => {
    setQuitando(true);
    setResultado(null);
    const r = await quitarAviso();
    setQuitando(false);
    setResultado(
      r.ok
        ? { bien: true, texto: "Quitado. Deja de verse en las tarjetas; la notificación que ya salió no se puede desenviar." }
        : { bien: false, texto: r.reason },
    );
    recargar();
  };

  const borrar = async (a: Aviso) => {
    const puesto = new Date(a.hasta).getTime() > ahora;
    if (puesto && !confirm("Esto lo quita de las tarjetas de tus clientes y lo borra de tu lista. ¿Seguimos?")) return;
    setBorrando(a.id);
    setResultado(null);
    const r = await borrarAviso(a.id);
    setBorrando("");
    setResultado(
      r.ok
        ? {
            bien: true,
            texto: r.quitado
              ? "Borrado, y ya salió de las tarjetas. La notificación que salió ese día no se puede desenviar."
              : "Borrado de tu lista. Ese no era el que traen las tarjetas, así que ahí no cambia nada.",
          }
        : { bien: false, texto: r.reason },
    );
    recargar();
  };

  const mandar = async () => {
    setMandando(true);
    setResultado(null);
    const r = await enviarAviso(texto.trim(), dias);
    setMandando(false);
    if (r.ok) {
      setResultado({
        bien: true,
        texto:
          mode === "dueno"
            ? `Listo. Tu aviso ya va en camino${r.apple ? ` a ${r.apple} ${r.apple === 1 ? "iPhone" : "iPhones"}` : ""}.`
            : "Listo (en la demo solo se ve en la tarjeta de aquí abajo).",
      });
      setTexto("");
      recargar();
    } else {
      setResultado({ bien: false, texto: r.reason });
    }
  };

  // Lo que se está escribiendo se ve en la tarjeta de abajo, como lo verá el cliente.
  const vistaPrevia = {
    ...b,
    aviso: texto.trim()
      ? { texto: texto.trim(), hasta: new Date(ahora + dias * 86_400_000).toISOString(), enviado: new Date(ahora).toISOString() }
      : b.aviso,
  };

  return (
    <div className="px-5 pt-5 pb-8 max-w-xl">
      <Link href="/panel" className="inline-flex items-center gap-2 text-pizarra h-11 -ml-1 px-1">
        <IconBack size={20} /> Hoy
      </Link>
      <PageTitle title="Avisar por la tarjeta" subtitle="Le llega al teléfono de quien ya guardó tu tarjeta." />

      {vigente && (
        <section className="mt-4 rounded-3xl border border-linea bg-white p-4">
          <div className="text-[10px] uppercase tracking-wider text-pizarra">Ahora mismo en sus tarjetas</div>
          <div className="font-semibold mt-0.5">{vigente.texto}</div>
          <div className="text-sm text-pizarra mt-0.5">
            Se quita solo el {new Date(vigente.hasta).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}.
          </div>
          <button
            onClick={quitar}
            disabled={quitando}
            className="mt-3 h-11 px-4 rounded-full border border-alerta text-alerta font-semibold text-sm disabled:opacity-50"
          >
            {quitando ? "Quitando…" : "Quitar de las tarjetas"}
          </button>
        </section>
      )}

      <label className="block mt-4">
        <span className="block font-semibold mb-1.5">{vigente ? "Otro aviso" : "Tu aviso"}</span>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, 180))}
          rows={3}
          className="input w-full resize-none"
          placeholder={EJEMPLOS[0]}
        />
        <span className="text-sm text-pizarra">{180 - texto.length} letras disponibles</span>
      </label>

      <div className="flex flex-wrap gap-2 mt-2">
        {EJEMPLOS.map((e) => (
          <button key={e} onClick={() => setTexto(e)} className="text-sm rounded-full border border-linea bg-white px-3 h-9">
            {e.split(":")[0]}
          </button>
        ))}
      </div>

      <label className="block mt-5">
        <span className="block font-semibold mb-0.5">Cuánto tiempo se ve</span>
        <span className="block text-sm text-pizarra mb-2">Pasado ese tiempo, la promo se quita sola de la tarjeta.</span>
        <div className="flex flex-wrap gap-2">
          {DIAS.map((d) => (
            <button
              key={d.v}
              onClick={() => setDias(d.v)}
              aria-pressed={dias === d.v}
              className={`h-11 px-4 rounded-full border font-semibold text-sm ${dias === d.v ? "bg-noche text-white border-noche" : "bg-white border-linea"}`}
            >
              {d.t}
            </button>
          ))}
        </div>
      </label>

      <button
        onClick={mandar}
        disabled={mandando || texto.trim().length < 3}
        className="mt-5 w-full h-14 rounded-full bg-noche text-white text-lg font-semibold disabled:opacity-40"
      >
        {mandando ? "Mandando…" : "Mandar el aviso"}
      </button>

      {resultado && (
        <p className={`mt-3 rounded-2xl p-4 text-[15px] ${resultado.bien ? "bg-exito text-white" : "bg-[#fbe3dc] text-alerta"}`} role="status">
          {resultado.texto}
        </p>
      )}

      <p className="text-sm text-pizarra mt-3">
        Hay otros dos textos en la tarjeta que no son avisos y no gastan de estos seis: el que se lee al pasar cerca del
        local y el recado de siempre. Se cambian en{" "}
        <Link href="/panel/ajustes?tab=mensajes" className="underline font-semibold">
          Ajustes → Mensajes
        </Link>
        .
      </p>

      <p className="text-sm text-pizarra mt-3">
        Uno al día y seis al mes, como máximo. No es por capricho: una lista que recibe promos a diario se apaga sola, y las
        carteras marcan a quien abusa.
      </p>

      <section className="mt-8">
        <h2 className="font-semibold mb-1">Así lo va a ver</h2>
        <p className="text-pizarra text-sm mb-3">En su tarjeta guardada, y como aviso en su pantalla.</p>
        <PasePreview b={vistaPrevia} />
      </section>

      {historial.length > 0 && (
        <section className="mt-8">
          <h2 className="font-semibold mb-2">Lo que ya mandaste</h2>
          <ul className="divide-y divide-linea rounded-3xl border border-linea overflow-hidden bg-white">
            {historial.map((a) => {
              const puesto = new Date(a.hasta).getTime() > ahora;
              return (
                <li key={a.id} className="px-4 py-3 flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">{a.texto}</div>
                    <div className="text-sm text-pizarra mt-0.5">
                      {relDays(new Date(a.enviadoEn))}
                      {a.enviadoPor ? ` · ${a.enviadoPor}` : ""}
                      {a.apple ? ` · ${a.apple} iPhone${a.apple === 1 ? "" : "s"}` : ""}
                      {a.google === "enviado" ? " · Google ✓" : a.google && a.google !== "apagado" ? ` · Google: ${a.google}` : ""}
                    </div>
                    <div className={`text-sm mt-0.5 ${puesto ? "text-exito" : "text-pizarra"}`}>
                      {puesto
                        ? `En sus tarjetas hasta el ${new Date(a.hasta).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}`
                        : "Ya se venció: no se ve en ninguna tarjeta"}
                    </div>
                  </div>
                  <button
                    onClick={() => borrar(a)}
                    disabled={borrando === a.id}
                    aria-label={puesto ? "Quitar de las tarjetas y borrar" : "Borrar de la lista"}
                    title={puesto ? "Quitar de las tarjetas y borrar" : "Borrar de la lista"}
                    className="shrink-0 h-11 w-11 -mr-2 rounded-full grid place-items-center text-pizarra hover:text-alerta disabled:opacity-40"
                  >
                    {borrando === a.id ? "…" : <IconTrash size={18} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-8 rounded-3xl bg-crema p-5">
        <div className="flex items-center gap-2 font-semibold">
          <IconCard size={20} /> Para que llegue más lejos
        </div>
        <p className="text-[15px] text-pizarra mt-1.5">
          Solo lo reciben quienes ya guardaron tu tarjeta en la cartera de su celular. Mientras más clientes la guarden, más
          lejos llega cada aviso. {b.coords ? "Y como ya pusiste tu ubicación, su tarjeta también les aparece al pasar cerca." : "Pon tu ubicación en Ajustes → Negocio y además les aparecerá al pasar cerca del local."}
        </p>
      </section>
    </div>
  );
}
