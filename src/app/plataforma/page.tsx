"use client";

// El tablero de cadencia: lo que ve el dueño de la plataforma, no el de un
// local. Quién está dado de alta, desde cuándo, cuánto paga, quién ya pagó
// este mes y quién no. Y de aquí salen los códigos de alta.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { PageTitle } from "@/components/panel/bits";
import { mxnC } from "@/lib/loyalty";
import { relDays } from "@/lib/analytics";
import type { CobroEnPlataforma, NegocioEnPlataforma } from "@/lib/types";

const comoFecha = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "—";

// Cuántos días faltan para una fecha. Se comparan días, no instantes: si no,
// "mañana a las 11 p.m." y "mañana a las 7 a.m." dan cuentas distintas.
function diasPara(fecha?: string | null): number | null {
  if (!fecha) return null;
  const [a, m, d] = fecha.slice(0, 10).split("-").map(Number);
  if (!a || !m || !d) return null;
  const hoy = new Date();
  const ms = Date.UTC(a, m - 1, d) - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round(ms / 86_400_000);
}

const diasTexto = (d: number) => (d === 1 ? "falta 1 día" : `faltan ${d} días`);

/** En qué está cada negocio, en una palabra.
 *
 *  Antes esto estaba repartido entre cuatro insignias, dos avisos de arriba y
 *  una pantalla que había que abrir. El dueño de la plataforma no quiere
 *  deducir: quiere mirar y saber. Así que cada negocio tiene un estado y uno
 *  solo, por orden de lo que hay que atender primero. */
function estadoDe(n: NegocioEnPlataforma) {
  const dias = diasPara(n.arranque);
  if (!n.activo) return { id: "pausado", texto: "Pausado", tono: "bg-alerta-soft text-alerta", orden: 1 };
  if (n.vencido) return { id: "vencido", texto: `Debe ${mxnC(n.debe_centavos)}`, tono: "bg-alerta text-white", orden: 0 };
  if (dias !== null && dias > 0)
    return {
      id: "prueba",
      texto: `Prueba · ${diasTexto(dias)}`,
      tono: dias <= 2 ? "bg-ambar text-noche" : "bg-ambar-soft text-tinta",
      orden: dias <= 2 ? 2 : 4,
    };
  if (n.plan_centavos === 0) return { id: "sin-precio", texto: "Sin precio", tono: "bg-ambar-soft text-tinta", orden: 3 };
  if (n.debe_centavos > 0) return { id: "por-cobrar", texto: `Por cobrar ${mxnC(n.debe_centavos)}`, tono: "bg-ambar-soft text-tinta", orden: 3 };
  if (n.pagado_este_mes) return { id: "pagado", texto: "Pagado", tono: "bg-exito text-white", orden: 6 };
  return { id: "al-dia", texto: "Al día", tono: "bg-superficie-2 text-tinta-2", orden: 5 };
}

/** Qué tan arriba va en la lista: primero lo que hay que atender. */
const ordenDe = (n: NegocioEnPlataforma) => estadoDe(n).orden;

/** El día de cobro, dicho como lo diría una persona. */
const diaDeCobro = (n: NegocioEnPlataforma) =>
  n.plan_centavos === 0 ? "sin precio" : `${mxnC(n.plan_centavos)} · día ${n.cobro_dia} de cada mes`;

// Cuándo un negocio empieza a pesarle al panel de su dueño.
//
// El panel se trae los clientes y las visitas de 400 días (Análisis ofrece
// "año" y "todo", así que la ventana larga hace falta). Está bien traído
// —desde que pagina, viene completo— pero a partir de unas diez mil visitas
// se nota al abrir. Se avisa antes, a las siete mil, para que haya tiempo de
// hacer el cambio con calma y con un negocio real donde medirlo.
const PESA = 7000;
const pesado = (n: NegocioEnPlataforma) => Math.max(n.visitas400 ?? 0, n.clientes) >= PESA;

export default function PlataformaPage() {
  const { esAdmin, adminNegocios, adminGuardarNegocio, adminNuevoCodigo, adminCodigos, adminAvisoExtra, mode } =
    useStore();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [negocios, setNegocios] = useState<NegocioEnPlataforma[]>([]);
  const [codigo, setCodigo] = useState<{ codigo: string; venceEn: string } | null>(null);
  const [codigos, setCodigos] = useState<Awaited<ReturnType<typeof adminCodigos>>>([]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");

  const recargar = useCallback(async () => {
    setNegocios(await adminNegocios());
    setCodigos(await adminCodigos());
  }, [adminNegocios, adminCodigos]);

  useEffect(() => {
    let vivo = true;
    esAdmin().then((si) => {
      if (!vivo) return;
      setAdmin(si);
      if (si) recargar();
    });
    return () => {
      vivo = false;
    };
  }, [esAdmin, recargar, mode]);

  if (admin === null) return <div className="p-8 text-tinta-2">Un momento…</div>;
  if (!admin) {
    return (
      <div className="px-5 pt-8 max-w-md">
        <h1 className="titulo-bloque">Esta parte no es para tu negocio</h1>
        <p className="text-tinta-2 mt-2">Es el tablero de cadencia. Si crees que deberías verlo, escríbenos.</p>
        <Link href="/panel" className="boton boton-principal mt-6 h-12 px-6">
          Ir a mi panel
        </Link>
      </div>
    );
  }

  const nuevoCodigo = async () => {
    const r = await adminNuevoCodigo();
    if (r.ok) {
      setCodigo({ codigo: r.codigo, venceEn: r.venceEn });
      setCodigos(await adminCodigos());
    } else setAviso(r.reason);
  };

  const guardar = async (n: NegocioEnPlataforma, cambios: Record<string, unknown>) => {
    const r = await adminGuardarNegocio(n.id, cambios);
    if (!r.ok) return setAviso(r.motivo ?? "No se pudo guardar.");
    setAviso("");
    recargar();
  };

  // Para una demostración o un aviso que salió mal: un permiso que salta el
  // freno una sola vez.
  const avisoExtra = async (n: NegocioEnPlataforma) => {
    const r = await adminAvisoExtra(n.id);
    setAviso(r.ok ? `Listo: ${n.nombre} puede mandar un aviso extra (12 horas o hasta que lo use).` : r.motivo ?? "No se pudo.");
  };

  const activos = negocios.filter((n) => n.activo);
  const pagaron = activos.filter((n) => n.pagado_este_mes);
  const cobrado = pagaron.reduce((s, n) => s + n.plan_centavos, 0);
  // Lo que se debe, no lo que falta de este mes: un negocio puede deber tres
  // meses, y sumarlo como uno solo es engañarse en el dato que más importa.
  const porCobrar = activos.reduce((s, n) => s + n.debe_centavos, 0);

  return (
    <div className="px-5 pt-5 pb-10 max-w-3xl mx-auto">
      <PageTitle title="Tus negocios" subtitle="Quién está dado de alta, cuánto paga y quién ya pagó este mes." />

      {aviso && <p className="rounded-2xl bg-alerta-soft text-alerta p-3 text-[15px] mb-4">{aviso}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Dato label="Negocios activos" valor={String(activos.length)} />
        <Dato label="Pagaron este mes" valor={`${pagaron.length} de ${activos.length}`} />
        <Dato label="Cobrado" valor={mxnC(cobrado)} />
        <Dato label="Por cobrar" valor={mxnC(porCobrar)} />
      </div>

      {negocios.some(pesado) && (
        <section className="mt-3 rounded-2xl bg-ambar-soft p-4 text-[15px]">
          <b>El panel va a empezar a tardar</b>
          <ul className="mt-2 space-y-1">
            {negocios.filter(pesado).map((n) => (
              <li key={n.id}>
                <span className="font-semibold">{n.nombre}</span>{" "}
                <span className="text-tinta-2">
                  {(n.visitas400 ?? 0).toLocaleString("es-MX")} visitas y {n.clientes.toLocaleString("es-MX")} clientes:
                  su dueño se los trae todos cada vez que abre el panel.
                </span>
              </li>
            ))}
          </ul>
          <p className="text-tinta-2 mt-2">
            Toca mover la búsqueda y los totales al servidor. No es urgente el día que aparece este aviso, pero sí
            antes de que lleguen a diez mil.
          </p>
        </section>
      )}

      {/* Código de alta */}
      <section className="realce-azul luz-cabecera grano relative overflow-hidden mt-6 rounded-[var(--r-bloque)] p-5 shadow-[var(--sombra-3)]">
        <h2 className="titulo-seccion">Dar de alta un negocio</h2>
        <p className="text-white/70 text-[15px] mt-1">
          Genera un código y dícteselo a quien va a registrarse. Dura 15 minutos y sirve una sola vez.
        </p>
        {codigo ? (
          <div className="tarjeta mt-4 p-4 text-center">
            <div className="text-4xl font-bold tracking-[.3em] tabular">{codigo.codigo}</div>
            <div className="text-sm text-tinta-2 mt-1">
              Vence {new Date(codigo.venceEn).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" })} · se usa en
              appcadencia.com/alta
            </div>
            <button onClick={nuevoCodigo} className="boton boton-suave mt-3 h-11 px-4 text-sm">
              Generar otro
            </button>
          </div>
        ) : (
          <button onClick={nuevoCodigo} className="boton boton-ambar mt-4 h-12 px-5">
            Generar código
          </button>
        )}
        {codigos.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-sm">
            {codigos.slice(0, 5).map((c) => (
              <li key={c.codigo} className="flex items-center justify-between gap-3 text-white/70">
                <span className="tabular">{c.codigo}</span>
                <span className="truncate">
                  {c.usado_en ? `usado · ${c.negocio ?? "sin negocio"}` : c.vigente ? "vigente" : "vencido"}
                </span>
                <span className="shrink-0">{relDays(new Date(c.creado_en))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Los negocios.
          Un renglón por negocio y todo lo que hace falta saber en él: en qué
          está, con qué correo entra, cuánto y cuándo paga. Un solo botón, que
          abre lo demás. Antes eran tres por renglón y el correo no salía. */}
      <section className="mt-8">
        <h2 className="titulo-seccion mb-2">Negocios</h2>
        <ul className="space-y-2.5">
          {/* Primero lo que hay que atender: lo que deben, lo pausado, las
              pruebas que se acaban. Lo que está en paz, hasta abajo. */}
          {[...negocios]
            .sort((a, b) => ordenDe(a) - ordenDe(b) || a.nombre.localeCompare(b.nombre))
            .map((n) => (
              <FilaNegocio
                key={n.id}
                n={n}
                abierto={abierto === n.id}
                onAbrir={() => setAbierto(abierto === n.id ? null : n.id)}
              >
                {abierto === n.id && <Detalle n={n} guardar={guardar} extra={avisoExtra} alCambiar={recargar} />}
              </FilaNegocio>
            ))}
        </ul>
      </section>
    </div>
  );
}

/** Un negocio en la lista. Vive aparte para poder verlo sin tener que entrar
 *  al tablero con una cuenta de administrador. */
function FilaNegocio({
  n,
  abierto,
  onAbrir,
  children,
}: {
  n: NegocioEnPlataforma;
  abierto: boolean;
  onAbrir: () => void;
  children?: React.ReactNode;
}) {
  const e = estadoDe(n);
  return (
    <li className="tarjeta p-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <a href={`/l/${n.slug}`} target="_blank" rel="noreferrer" className="font-semibold hover:underline truncate">
              {n.nombre}
            </a>
            <span className={`text-xs font-semibold rounded-full px-2 py-0.5 shrink-0 ${e.tono}`}>{e.texto}</span>
          </div>
          {/* El correo es lo que más se busca aquí: con él se le habla, se le
              reconoce la cuenta y se le recupera la contraseña. */}
          <a href={`mailto:${n.correo ?? ""}`} className="block text-[15px] text-tinta hover:underline truncate mt-0.5">
            {n.correo ?? "sin correo"}
          </a>
          <div className="text-sm text-tinta-2 mt-0.5">
            {diaDeCobro(n)} · {n.clientes} {n.clientes === 1 ? "cliente" : "clientes"}
            {n.visitas30 > 0 ? ` · ${n.visitas30} visitas en 30 días` : " · sin movimiento"}
          </div>
        </div>
        <button onClick={onAbrir} className="boton boton-suave h-10 px-4 text-sm shrink-0">
          {abierto ? "Cerrar" : "Abrir"}
        </button>
      </div>
      {children}
    </li>
  );
}

function Dato({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="tarjeta p-3">
      <div className="text-xs text-tinta-2">{label}</div>
      <div className="text-xl font-bold tabular">{valor}</div>
    </div>
  );
}

function Detalle({
  n,
  guardar,
  extra,
  alCambiar,
}: {
  n: NegocioEnPlataforma;
  guardar: (n: NegocioEnPlataforma, cambios: Record<string, unknown>) => void;
  extra: (n: NegocioEnPlataforma) => void;
  alCambiar: () => void;
}) {
  const [precio, setPrecio] = useState(String(n.plan_centavos / 100));
  const [dia, setDia] = useState(String(n.cobro_dia));
  const [arranque, setArranque] = useState((n.arranque ?? "").slice(0, 10));
  const [notas, setNotas] = useState(n.notas ?? "");

  return (
    <div className="mt-3 border-t border-borde pt-3 grid sm:grid-cols-2 gap-3">
      <label className="block">
        <span className="block text-sm font-semibold mb-1">Cuánto paga al mes</span>
        <div className="flex items-center input min-w-0">
          <span className="text-tinta-2 mr-1">$</span>
          <input
            value={precio}
            onChange={(e) => setPrecio(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            className="flex-1 bg-transparent outline-none min-w-0 tabular"
          />
        </div>
      </label>
      <label className="block">
        <span className="block text-sm font-semibold mb-1">Qué día del mes</span>
        <input
          value={dia}
          onChange={(e) => setDia(e.target.value.replace(/\D/g, "").slice(0, 2))}
          inputMode="numeric"
          className="input tabular"
        />
      </label>
      <label className="block">
        <span className="block text-sm font-semibold mb-1">Desde cuándo paga</span>
        <input type="date" value={arranque} onChange={(e) => setArranque(e.target.value)} className="input" />
        {/* Antes de esta fecha no se le genera ni un cobro, así que es
            también la fecha en la que se le acaba la prueba. Los atajos son
            para no andar contando días en el calendario. */}
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-tinta-2">
          Prueba de
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setArranque(new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10))}
              className="h-8 px-2.5 rounded-full border border-borde font-semibold text-tinta hover:bg-superficie-2"
            >
              {d} días
            </button>
          ))}
        </span>
      </label>
      <label className="block">
        <span className="block text-sm font-semibold mb-1">Notas</span>
        <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Lo que haya que recordar" className="input" />
      </label>

      <div className="sm:col-span-2 flex flex-wrap gap-2">
        <button
          onClick={() =>
            guardar(n, {
              plan_centavos: Math.round((Number(precio) || 0) * 100),
              cobro_dia: Math.min(28, Math.max(1, Number(dia) || 1)),
              arranque: arranque || null,
              notas,
            })
          }
          className="boton boton-principal h-11 px-5"
        >
          Guardar
        </button>
        <button onClick={() => extra(n)} className="boton boton-suave h-11 px-5">
          Permitir un aviso extra
        </button>
        <button
          onClick={() => guardar(n, { activo: !n.activo })}
          className={`h-11 px-5 rounded-full font-semibold border ${n.activo ? "border-alerta text-alerta" : "border-exito text-exito"}`}
        >
          {n.activo ? "Desactivar" : "Reactivar"}
        </button>
      </div>
      {n.activo && (
        <p className="sm:col-span-2 text-sm text-tinta-2">
          Al desactivar, el negocio deja de operar: no se puede sellar, ni canjear, ni inscribir clientes nuevos, y su
          página deja de abrir. Su dueño sigue entrando a su panel y ve todo lo suyo, pero no puede usarlo. No se borra
          nada, no se le generan cobros, y al reactivar sigue donde estaba.
        </p>
      )}

      <EstadoDeCuenta n={n} alCambiar={alCambiar} />
    </div>
  );
}

/** Mes por mes: lo que se le cobró, cómo quedó y con qué se saldó.
 *
 *  Es el que contesta la llamada incómoda: "yo ya te pagué" / "¿cuál mes?".
 *  Por eso cada renglón guarda el método y, cuando lo haya, el folio. */
function EstadoDeCuenta({ n, alCambiar }: { n: NegocioEnPlataforma; alCambiar: () => void }) {
  const { adminCobros, adminPago, adminPerdonar, adminBorrarPago } = useStore();
  const [cobros, setCobros] = useState<CobroEnPlataforma[]>([]);
  const [ocupado, setOcupado] = useState("");

  const recargar = () => {
    Promise.resolve(adminCobros(n.id))
      .then(setCobros)
      .catch(() => {});
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(recargar, [n.id]);

  const tras = (p: Promise<unknown>) =>
    p.then(() => {
      setOcupado("");
      recargar();
      alCambiar();
    });

  return (
    <section className="sm:col-span-2">
      <h3 className="font-semibold text-[15px] mb-2">Estado de cuenta</h3>
      {cobros.length === 0 ? (
        <p className="text-sm text-tinta-2">
          Todavía no hay cobros. Se crean solos en cuanto este negocio tenga precio y fecha de arranque.
        </p>
      ) : (
        <ul className="rounded-2xl border border-borde divide-y divide-borde bg-superficie">
          {cobros.map((k) => {
            const atrasado = k.estado === "por_cobrar" && new Date(k.vence_en) < new Date();
            return (
              <li key={k.periodo} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold tabular w-28 capitalize">
                  {new Date(k.periodo + "T12:00:00").toLocaleDateString("es-MX", { month: "long", year: "numeric" })}
                </span>
                <span className="tabular">{mxnC(k.monto_centavos)}</span>
                <span
                  className={`text-xs font-semibold rounded-full px-2 py-0.5 ${
                    k.estado === "pagado"
                      ? "bg-exito text-white"
                      : k.estado === "perdonado"
                        ? "bg-superficie-2 text-tinta-2"
                        : atrasado
                          ? "bg-alerta-soft text-alerta"
                          : "bg-ambar-soft text-tinta"
                  }`}
                >
                  {k.estado === "pagado" ? "Pagado" : k.estado === "perdonado" ? "Perdonado" : atrasado ? "Vencido" : "Por cobrar"}
                </span>
                <span className="text-sm text-tinta-2 flex-1 min-w-0 truncate">
                  {k.estado === "pagado"
                    ? `${k.metodo ?? "sin método"}${k.referencia ? ` · ${k.referencia}` : ""}`
                    : k.estado === "perdonado"
                      ? k.nota || "sin razón anotada"
                      : `vence el ${comoFecha(k.vence_en)}`}
                </span>
                {k.estado === "por_cobrar" ? (
                  <span className="flex gap-2 shrink-0">
                    <button
                      disabled={ocupado === k.periodo}
                      onClick={() => {
                        const metodo = prompt("¿Cómo pagó? (transferencia, efectivo, tarjeta…)", "transferencia");
                        if (metodo === null) return;
                        setOcupado(k.periodo);
                        tras(Promise.resolve(adminPago(n.id, k.periodo, k.monto_centavos, metodo)));
                      }}
                      className="boton boton-principal h-9 px-3 text-sm disabled:opacity-50"
                    >
                      Pagó
                    </button>
                    <button
                      disabled={ocupado === k.periodo}
                      onClick={() => {
                        const razon = prompt("¿Por qué se le perdona este mes?", "");
                        if (razon === null) return;
                        setOcupado(k.periodo);
                        tras(Promise.resolve(adminPerdonar(n.id, k.periodo, razon)));
                      }}
                      className="boton boton-suave h-9 px-3 text-sm disabled:opacity-50"
                    >
                      Perdonar
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => {
                      if (!confirm("¿Deshacer? Ese mes vuelve a quedar por cobrar.")) return;
                      tras(Promise.resolve(adminBorrarPago(n.id, k.periodo)));
                    }}
                    className="boton boton-suave h-9 px-3 text-tinta-2 text-sm shrink-0"
                  >
                    Deshacer
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
