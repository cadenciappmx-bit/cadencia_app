"use client";

// Sellar en grupo: pegar una lista de celulares y ponerles un sello a todos.
//
// El caso que lo pide es una quiniela: doscientos participantes y una jornada
// por semana. De uno en uno en el escáner no lo hace nadie.
//
// La pantalla no decide nada. Lee la lista, la normaliza con libphonenumber y
// se la manda a la base; la base compara contra las tarjetas que existen y
// sella con `registrar_visita`, la misma del escáner. Por eso un sello de
// aquí cuenta igual en el reporte del empleado, en la cartera y en el premio.
//
// Y por eso mismo hay dos botones y no uno: primero "Revisar", que no toca
// nada y enseña a quién le va a tocar; después "Confirmar", que sella. Pegar
// doscientos números y que pasen cosas sin avisar sería mal negocio.

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { PageTitle, Vacio } from "@/components/panel/bits";
import { ShiftPicker } from "@/components/panel/ShiftPicker";
import { IconBack, IconCheck, IconList, IconTrash } from "@/components/ui/icons";
import { relDays } from "@/lib/analytics";
import { enTandas, leerLista, paisDeLada, PAISES, RESULTADOS, TOPE_LOTE, type Renglon } from "@/lib/lotes";
import type { CountryCode } from "libphonenumber-js";
import type { LoteFila, LoteRenglon, LoteResultado } from "@/lib/types";

const ORDEN: LoteResultado[] = ["sellado", "ya_hoy", "ya_en_lote", "no_encontrado", "invalido", "repetido", "rechazado"];

export default function LotesPage() {
  const { db, mode, pin, lotesDisponible, loteRevisar, loteSellar, loteDeshacer, lotesHistorial, loteDetalle, avisarCarterasLote } = useStore();
  const b = db.business;

  const [puede, setPuede] = useState<{ ok: boolean; motivo?: string } | null>(null);
  const [nombre, setNombre] = useState("");
  const [pais, setPais] = useState<CountryCode>(() => paisDeLada(b.lada));
  const [pegado, setPegado] = useState("");
  const [previo, setPrevio] = useState<{ cuenta: Record<string, number>; detalle: LoteRenglon[] } | null>(null);
  const [resumen, setResumen] = useState<{ cuenta: Record<string, number>; lote: string; nombre: string } | null>(null);
  const [avance, setAvance] = useState<{ hechos: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [historial, setHistorial] = useState<LoteFila[]>([]);
  const [abierto, setAbierto] = useState<{ id: string; filas: LoteRenglon[] } | null>(null);

  useEffect(() => {
    let vivo = true;
    Promise.resolve(lotesDisponible()).then((r) => vivo && setPuede(r));
    Promise.resolve(lotesHistorial()).then((h) => vivo && setHistorial(h));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, mode]);

  const recargarHistorial = () => Promise.resolve(lotesHistorial()).then(setHistorial).catch(() => {});

  const renglones: Renglon[] = pegado.trim() ? leerLista(pegado, pais) : [];
  const hayTurno = Boolean(pin);

  const revisar = async () => {
    setError("");
    setResumen(null);
    if (!nombre.trim()) return setError("Ponle nombre al lote, para reconocerlo después.");
    if (!renglones.length) return setError("Pega los celulares, uno por renglón.");
    if (renglones.length > TOPE_LOTE) return setError(`Son ${renglones.length} celulares y el tope es ${TOPE_LOTE}. Pártelo en dos listas.`);
    setOcupado(true);
    const r = await loteRevisar(nombre.trim(), renglones);
    setOcupado(false);
    if (!r.ok) return setError(r.motivo ?? "No se pudo revisar.");
    setPrevio({
      cuenta: (r.cuenta ?? {}) as Record<string, number>,
      detalle: (r.detalle ?? []).map((d) => ({ ...d, motivo: null, sin_deshacer: null, deshecho_en: null })),
    });
  };

  const confirmar = async () => {
    if (!previo) return;
    setError("");
    setOcupado(true);
    // De cien en cien: cada sello le cuesta a la base un bcrypt del PIN, y una
    // sola consulta de mil se pasaría del tiempo que da Supabase.
    const tandas = enTandas(renglones);
    const total: Record<string, number> = {};
    let lote = "";
    setAvance({ hechos: 0, total: renglones.length });
    for (const [i, tanda] of tandas.entries()) {
      const r = await loteSellar(nombre.trim(), PAISES.find((p) => p.iso === pais)?.lada ?? "52", tanda);
      if (!r.ok) {
        setOcupado(false);
        setAvance(null);
        setError(`${r.motivo ?? "No se pudo sellar."}${i > 0 ? ` Se alcanzaron a sellar ${total.sellado ?? 0}.` : ""}`);
        await recargarHistorial();
        return;
      }
      lote = r.lote_id ?? lote;
      for (const [k, v] of Object.entries(r.cuenta ?? {})) total[k] = (total[k] ?? 0) + (v as number);
      setAvance({ hechos: Math.min((i + 1) * tanda.length, renglones.length), total: renglones.length });
    }
    setOcupado(false);
    setAvance(null);
    setPrevio(null);
    setResumen({ cuenta: total, lote, nombre: nombre.trim() });
    await recargarHistorial();
    avisarCarterasLote(lote);
  };

  const deshacer = async (id: string, comoSeLlama: string) => {
    if (!confirm(`¿Quitar los sellos del lote «${comoSeLlama}»? A quien ya canjeó su premio no se le quita.`)) return;
    setError("");
    setOcupado(true);
    const r = await loteDeshacer(id);
    setOcupado(false);
    if (!r.ok) return setError(r.motivo ?? "No se pudo deshacer.");
    setResumen(null);
    await recargarHistorial();
    setError("");
    alert(`Listo: se quitaron ${r.quitados} sellos${r.intactos ? ` y ${r.intactos} se quedaron porque ya se gastaron en un premio` : ""}.`);
    avisarCarterasLote(id);
  };

  const verDetalle = async (id: string) => {
    if (abierto?.id === id) return setAbierto(null);
    setAbierto({ id, filas: await loteDetalle(id) });
  };

  if (puede === null) {
    return (
      <>
        <PageTitle title="Sellar en grupo" />
        <p className="text-tinta-2 mt-4">Un momento…</p>
      </>
    );
  }

  if (!puede.ok) {
    return (
      <>
        <PageTitle title="Sellar en grupo" subtitle="Ponerle un sello a mucha gente de una vez, por lista de celulares." />
        <div className="tarjeta p-5 mt-4">
          <p className="cuerpo">
            {puede.motivo === "apagado"
              ? "Esta función está apagada para tu negocio. Escríbenos y la encendemos."
              : puede.motivo}
          </p>
          <Link href="/panel" className="boton boton-suave mt-4 h-11 px-4 text-sm inline-flex">
            <IconBack size={18} /> Volver
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <PageTitle
        title="Sellar en grupo"
        subtitle="Pega los celulares y se les pone un sello a todos. Antes de sellar te enseñamos a quién le toca."
      />

      <ShiftPicker />

      {!hayTurno ? (
        <p className="text-tinta-2 mt-2">Elige quién sella y escribe su PIN para empezar.</p>
      ) : (
        <>
          <section className="tarjeta p-5 mt-4 space-y-4">
            <div>
              <label htmlFor="lote-nombre" className="font-semibold text-[15px]">
                Nombre del lote
              </label>
              <p className="text-tinta-2 text-sm mt-0.5">
                Para reconocerlo después. Si vuelves a pegar la lista con este mismo nombre, nadie se sella dos veces.
              </p>
              <input
                id="lote-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                maxLength={60}
                placeholder="Jornada 14"
                className="campo mt-2 h-12 w-full px-4"
              />
            </div>

            <div>
              <label htmlFor="lote-pais" className="font-semibold text-[15px]">
                País por defecto
              </label>
              <p className="text-tinta-2 text-sm mt-0.5">
                Para los números que vengan sin lada. Los que traigan «+» usan la suya.
              </p>
              <select
                id="lote-pais"
                value={pais}
                onChange={(e) => setPais(e.target.value as CountryCode)}
                className="campo mt-2 h-12 w-full px-4"
              >
                {PAISES.map((p) => (
                  <option key={p.iso} value={p.iso}>
                    {p.bandera} {p.nombre} (+{p.lada})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lote-lista" className="font-semibold text-[15px]">
                Celulares
              </label>
              <p className="text-tinta-2 text-sm mt-0.5">Uno por renglón. También valen comas.</p>
              <textarea
                id="lote-lista"
                value={pegado}
                onChange={(e) => {
                  setPegado(e.target.value);
                  setPrevio(null);
                  setResumen(null);
                }}
                rows={8}
                placeholder={"662 123 4567\n+52 662 765 4321\n+1 520 555 0123"}
                className="campo mt-2 w-full p-4 font-mono text-sm"
              />
              <p className="text-tinta-2 text-sm mt-1" aria-live="polite">
                {renglones.length
                  ? `${renglones.length} ${renglones.length === 1 ? "renglón" : "renglones"}${
                      renglones.length > TOPE_LOTE ? ` · pasa del tope de ${TOPE_LOTE}` : ""
                    }`
                  : " "}
              </p>
            </div>

            {error && (
              <p role="alert" className="nota nota-alerta p-3.5 text-sm font-semibold">
                {error}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button onClick={revisar} disabled={ocupado} className="boton boton-suave h-12 px-5">
                <IconList size={18} /> Revisar
              </button>
              {previo && (
                <button onClick={confirmar} disabled={ocupado || !(previo.cuenta.sellado > 0)} className="boton boton-ambar h-12 px-5">
                  <IconCheck size={18} />
                  {avance ? `Sellando ${avance.hechos} de ${avance.total}…` : `Confirmar ${previo.cuenta.sellado ?? 0} sellos`}
                </button>
              )}
            </div>
          </section>

          {previo && <Cuentas titulo="Así quedaría" cuenta={previo.cuenta} detalle={previo.detalle} />}

          {resumen && (
            <section className="tarjeta p-5 mt-4">
              <h2 className="titulo-seccion">Listo: «{resumen.nombre}»</h2>
              <p className="cuerpo mt-1">
                Se sellaron <b>{resumen.cuenta.sellado ?? 0}</b> tarjetas. Las carteras se ponen al día en un momento.
              </p>
              <Cuentas cuenta={resumen.cuenta} />
              <button
                onClick={() => deshacer(resumen.lote, resumen.nombre)}
                disabled={ocupado}
                className="boton boton-suave mt-4 h-11 px-4 text-sm"
              >
                <IconTrash size={16} /> Deshacer este lote
              </button>
            </section>
          )}
        </>
      )}

      <section className="mt-8">
        <h2 className="titulo-seccion mb-2">Lotes anteriores</h2>
        {historial.length === 0 ? (
          <Vacio titulo="Todavía no has sellado en grupo" pie="Aquí van quedando, con quién lo hizo y a cuántos les tocó." />
        ) : (
          <ul className="space-y-3">
            {historial.map((l) => (
              <li key={l.id} className="tarjeta p-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">
                      {l.nombre}
                      {l.deshecho_en && <span className="text-tinta-2 font-normal"> · deshecho</span>}
                    </div>
                    <div className="text-tinta-2 text-sm">
                      {relDays(new Date(l.creado_en))} · {l.creado_por} · {l.sellados}{" "}
                      {l.sellados === 1 ? "sello" : "sellos"}
                      {l.no_encontrados > 0 && ` · ${l.no_encontrados} sin tarjeta`}
                      {l.invalidos > 0 && ` · ${l.invalidos} no se entendieron`}
                      {l.otros > 0 && ` · ${l.otros} sin cambio`}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => verDetalle(l.id)} className="boton boton-suave h-10 px-3 text-sm">
                      {abierto?.id === l.id ? "Cerrar" : "Ver"}
                    </button>
                    {!l.deshecho_en && l.sellados > 0 && (
                      <button
                        onClick={() => deshacer(l.id, l.nombre)}
                        disabled={ocupado}
                        className="boton boton-suave h-10 px-3 text-sm"
                      >
                        Deshacer
                      </button>
                    )}
                  </div>
                </div>
                {abierto?.id === l.id && <Detalle filas={abierto.filas} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Los conteos, y debajo el detalle de cada renglón agrupado por resultado. */
function Cuentas({ titulo, cuenta, detalle }: { titulo?: string; cuenta: Record<string, number>; detalle?: LoteRenglon[] }) {
  const hay = ORDEN.filter((k) => (cuenta[k] ?? 0) > 0);
  return (
    <section className={titulo ? "tarjeta p-5 mt-4" : "mt-4"}>
      {titulo && <h2 className="titulo-seccion">{titulo}</h2>}
      <ul className="mt-2 space-y-2">
        {hay.map((k) => (
          <li key={k} className="flex items-baseline gap-3">
            <span className="tabular text-2xl font-bold w-12 shrink-0 text-right">{cuenta[k]}</span>
            <span className="min-w-0">
              <b className="text-[15px]">{RESULTADOS[k].titulo}</b>
              <span className="block text-tinta-2 text-sm">{RESULTADOS[k].nota}</span>
            </span>
          </li>
        ))}
      </ul>
      {detalle && detalle.some((d) => d.resultado !== "sellado") && (
        <details className="mt-4">
          <summary className="cursor-pointer font-semibold text-[15px]">Ver los que no se van a sellar</summary>
          <Detalle filas={detalle.filter((d) => d.resultado !== "sellado")} />
        </details>
      )}
    </section>
  );
}

/** Renglón por renglón, con lo que la persona escribió: así lo reconoce. */
function Detalle({ filas }: { filas: LoteRenglon[] }) {
  if (!filas.length) return <p className="text-tinta-2 text-sm mt-3">Sin renglones.</p>;
  return (
    <ul className="mt-3 space-y-1.5 text-sm">
      {filas.slice(0, 200).map((f, i) => (
        <li key={`${f.crudo}-${i}`} className="flex items-baseline justify-between gap-3 border-b border-borde-tenue pb-1.5">
          <span className="font-mono truncate">{f.crudo}</span>
          <span className="text-tinta-2 shrink-0 text-right">
            {f.nombre ? `${f.nombre} · ` : ""}
            {RESULTADOS[f.resultado]?.titulo ?? f.resultado}
            {f.sin_deshacer ? ` · ${f.sin_deshacer}` : ""}
          </span>
        </li>
      ))}
      {filas.length > 200 && <li className="text-tinta-2">…y {filas.length - 200} más.</li>}
    </ul>
  );
}
