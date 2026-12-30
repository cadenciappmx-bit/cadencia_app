"use client";

// El tablero de cadencia: lo que ve el dueño de la plataforma, no el de un
// local. Una hoja de cálculo con un renglón por negocio: cuánto paga, desde
// cuándo, cuándo es su próximo pago y un botón para decir que ya pagó.
//
// Lo que cambió respecto de antes: no hay que configurar para poder cobrar.
// El día del mes ya no se escribe —es el día en que empezó a pagar— y el
// precio y la fecha se corrigen en el renglón mismo, sin abrir nada.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { PageTitle } from "@/components/panel/bits";
import { mxnC } from "@/lib/loyalty";
import { relDays } from "@/lib/analytics";
import type { CobroEnPlataforma, NegocioEnPlataforma } from "@/lib/types";

const HOY_ANO = new Date().getFullYear();

const comoFecha = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** "5 feb", y con año solo cuando no es este. Es para que el renglón quepa. */
function fechaCorta(s?: string | null): string {
  if (!s) return "—";
  const [a, m, d] = s.slice(0, 10).split("-").map(Number);
  if (!a || !m || !d) return "—";
  const f = new Date(a, m - 1, d);
  return f.toLocaleDateString("es-MX", { day: "numeric", month: "short", ...(a === HOY_ANO ? {} : { year: "numeric" }) });
}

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

/** Lo que hay que atender de un negocio, en una palabra. Vacío si no hay
 *  nada: estar al corriente no necesita insignia, y una insignia en cada
 *  renglón es lo mismo que ninguna. */
function estadoDe(n: NegocioEnPlataforma) {
  const dias = diasPara(n.arranque);
  if (!n.activo) return { texto: "Pausado", tono: "bg-alerta-soft text-alerta", orden: 1 };
  if (n.vencido) return { texto: `Debe ${mxnC(n.debe_centavos)}`, tono: "bg-alerta text-white", orden: 0 };
  if (dias !== null && dias > 0)
    return {
      texto: `Prueba · ${diasTexto(dias)}`,
      tono: dias <= 2 ? "bg-ambar text-noche" : "bg-ambar-soft text-tinta",
      orden: dias <= 2 ? 2 : 4,
    };
  if (n.plan_centavos === 0) return { texto: "Sin precio", tono: "bg-ambar-soft text-tinta", orden: 3 };
  if (debeAlgo(n)) return { texto: "Por cobrar", tono: "bg-ambar-soft text-tinta", orden: 3 };
  return { texto: "", tono: "", orden: 6 };
}

/** Qué tan arriba va en la lista: primero lo que hay que atender. */
const ordenDe = (n: NegocioEnPlataforma) => estadoDe(n).orden;

/** Si le falta algún mes por pagar.
 *
 *  `mes_por_cobrar` lo manda la base; mientras una base vieja no lo traiga,
 *  se cae al dato de antes para no marcar a todos como pagados. */
const debeAlgo = (n: NegocioEnPlataforma) =>
  n.mes_por_cobrar === undefined ? !n.pagado_este_mes : Boolean(n.mes_por_cobrar);

/** El mes que saldaría el botón de "pagó": el que debe, o este si está al
 *  corriente y le pagó por adelantado. */
const mesASaldar = (n: NegocioEnPlataforma) => {
  if (n.mes_por_cobrar) return n.mes_por_cobrar.slice(0, 10);
  const h = new Date(); // el mes de aquí, no el de Greenwich
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-01`;
};

// Cuándo un negocio empieza a pesarle al panel de su dueño.
//
// El panel se trae los clientes y las visitas de 400 días (Análisis ofrece
// "año" y "todo", así que la ventana larga hace falta). Está bien traído
// —desde que pagina, viene completo— pero a partir de unas diez mil visitas
// se nota al abrir. Se avisa antes, a las siete mil, para que haya tiempo de
// hacer el cambio con calma y con un negocio real donde medirlo.
const PESA = 7000;
const pesado = (n: NegocioEnPlataforma) => Math.max(n.visitas400 ?? 0, n.clientes) >= PESA;

// Las pestañas de la lista. Lo pausado vive solo en la suya: es lo que ya no
// se atiende, y revuelto con lo demás estorba para ver a los que sí operan.
const PESTANAS = [
  { id: "activos", label: "Activos", va: (n: NegocioEnPlataforma) => n.activo, vacio: "No hay negocios activos." },
  {
    id: "pagan",
    label: "Con precio",
    va: (n: NegocioEnPlataforma) => n.activo && n.plan_centavos > 0,
    vacio: "Todavía no le pones precio a ningún negocio activo.",
  },
  {
    id: "sinprecio",
    label: "Sin precio",
    va: (n: NegocioEnPlataforma) => n.activo && n.plan_centavos === 0,
    vacio: "Todos los negocios activos ya tienen precio.",
  },
  { id: "pausa", label: "En pausa", va: (n: NegocioEnPlataforma) => !n.activo, vacio: "No hay negocios en pausa." },
] as const;

const cuantos = (k: number, uno: string, varios: string) => `${k.toLocaleString("es-MX")} ${k === 1 ? uno : varios}`;

// Las seis columnas de la hoja. En una sola constante para que el encabezado
// y los renglones no se desalineen al tocar uno y olvidar el otro.
const COLS = "lg:grid-cols-[minmax(0,1fr)_146px_66px_142px_96px_166px]";

export default function PlataformaPage() {
  const { esAdmin, adminNegocios, adminGuardarNegocio, adminNuevoCodigo, adminCodigos, adminAvisoExtra, adminPago, adminBorrarPago, mode } =
    useStore();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [negocios, setNegocios] = useState<NegocioEnPlataforma[]>([]);
  const [codigo, setCodigo] = useState<{ codigo: string; venceEn: string } | null>(null);
  const [codigos, setCodigos] = useState<Awaited<ReturnType<typeof adminCodigos>>>([]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [pestana, setPestana] = useState<(typeof PESTANAS)[number]["id"]>("activos");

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

  // Anotar el pago sin preguntar nada: ya se sabe qué mes toca y cuánto. El
  // método de pago se anota, si hace falta, en el estado de cuenta.
  const pagar = async (n: NegocioEnPlataforma) => {
    setOcupado(n.id);
    await adminPago(n.id, mesASaldar(n), n.plan_centavos);
    setOcupado("");
    recargar();
  };

  const deshacerPago = async (n: NegocioEnPlataforma) => {
    const p = n.ultimo_pago?.periodo;
    if (!p) return;
    if (!confirm(`¿Deshacer el pago de ${mesLargo(p)}? Ese mes vuelve a quedar por cobrar.`)) return;
    setOcupado(n.id);
    await adminBorrarPago(n.id, p);
    setOcupado("");
    recargar();
  };

  // Para una demostración o un aviso que salió mal: un permiso que salta el
  // freno una sola vez.
  const avisoExtra = async (n: NegocioEnPlataforma) => {
    const r = await adminAvisoExtra(n.id);
    setAviso(r.ok ? `Listo: ${n.nombre} puede mandar un aviso extra (12 horas o hasta que lo use).` : r.motivo ?? "No se pudo.");
  };

  const puesta = PESTANAS.find((t) => t.id === pestana) ?? PESTANAS[0];
  const enLista = negocios.filter(puesta.va);

  const activos = negocios.filter((n) => n.activo);
  const pagaron = activos.filter((n) => n.pagado_este_mes);
  const cobrado = pagaron.reduce((s, n) => s + n.plan_centavos, 0);
  // Lo que se debe, no lo que falta de este mes: un negocio puede deber tres
  // meses, y sumarlo como uno solo es engañarse en el dato que más importa.
  const porCobrar = activos.reduce((s, n) => s + n.debe_centavos, 0);

  return (
    <div className="px-5 pt-5 pb-10 max-w-6xl mx-auto">
      <PageTitle title="Tus negocios" subtitle="Cuántos clientes tiene cada uno, cuánto paga y cuándo le toca otra vez." />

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

      {/* Los negocios, como una hoja: una columna por dato y el dato se
          corrige donde está. El precio y la fecha se guardan al salir del
          campo; no hay botón de guardar porque no hace falta. */}
      <section className="mt-6">
        <div className="flex items-baseline justify-between gap-3 mb-2">
          <h2 className="titulo-seccion">Negocios</h2>
          <span className="text-sm text-tinta-2 tabular">
            {cuantos(enLista.reduce((t, n) => t + n.clientes, 0), "cliente registrado", "clientes registrados")}
          </span>
        </div>
        {/* Se acomodan en dos renglones si no caben: "En pausa" escondida a la
            derecha es lo mismo que no tenerla. */}
        <div role="group" aria-label="Qué negocios ver" className="flex flex-wrap gap-2 pb-3 mb-1">
          {PESTANAS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPestana(t.id)}
              aria-pressed={pestana === t.id}
              className="pastilla h-10 px-4 text-sm"
            >
              {t.label} <span className="opacity-60 tabular">{negocios.filter(t.va).length}</span>
            </button>
          ))}
        </div>
        <div className={`hidden lg:grid ${COLS} gap-3 px-4 pb-1.5 text-xs font-semibold text-tinta-2`}>
          <span>Negocio</span>
          <span>Clientes</span>
          <span>Al mes</span>
          <span>Empezó a pagar</span>
          <span>Próximo pago</span>
          <span className="text-right">Este mes</span>
        </div>
        <ul className="space-y-2.5 lg:space-y-1.5">
          {/* Primero lo que hay que atender: lo que deben, lo pausado, las
              pruebas que se acaban. Lo que está en paz, hasta abajo. */}
          {[...enLista]
            .sort((a, b) => ordenDe(a) - ordenDe(b) || a.nombre.localeCompare(b.nombre))
            .map((n) => (
              <FilaNegocio
                key={n.id}
                n={n}
                ocupado={ocupado === n.id}
                guardar={guardar}
                pagar={pagar}
                deshacerPago={deshacerPago}
                abierto={abierto === n.id}
                onAbrir={() => setAbierto(abierto === n.id ? null : n.id)}
              >
                {abierto === n.id && <Detalle n={n} guardar={guardar} extra={avisoExtra} alCambiar={recargar} />}
              </FilaNegocio>
            ))}
        </ul>
        {enLista.length === 0 && negocios.length > 0 && <p className="tarjeta p-5 text-tinta-2">{puesta.vacio}</p>}
        <p className="text-sm text-tinta-2 mt-2.5">
          El día del mes en que cobras sale de «empezó a pagar»: si empezó un día 5, cobras el 5 de cada mes. Antes de
          esa fecha está en prueba y no se le genera ningún cobro.
        </p>
      </section>

      {/* Código de alta */}
      <section className="realce-azul luz-cabecera grano relative overflow-hidden mt-8 rounded-[var(--r-bloque)] p-5 shadow-[var(--sombra-3)]">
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
    </div>
  );
}

const mesLargo = (periodo: string) =>
  new Date(periodo.slice(0, 10) + "T12:00:00").toLocaleDateString("es-MX", { month: "long", year: "numeric" });

/** Un renglón de la hoja. Vive aparte para poder verlo sin tener que entrar
 *  al tablero con una cuenta de administrador. */
export function FilaNegocio({
  n,
  ocupado,
  guardar,
  pagar,
  deshacerPago,
  abierto,
  onAbrir,
  children,
}: {
  n: NegocioEnPlataforma;
  ocupado: boolean;
  guardar: (n: NegocioEnPlataforma, cambios: Record<string, unknown>) => void;
  pagar: (n: NegocioEnPlataforma) => void;
  deshacerPago: (n: NegocioEnPlataforma) => void;
  abierto: boolean;
  onAbrir: () => void;
  children?: React.ReactNode;
}) {
  const e = estadoDe(n);
  return (
    <li className="tarjeta p-4 lg:py-2.5">
      <div className={`grid gap-2 lg:gap-3 ${COLS} lg:items-center`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <a href={`/l/${n.slug}`} target="_blank" rel="noreferrer" className="font-semibold hover:underline truncate">
              {n.nombre}
            </a>
            {e.texto && <span className={`text-xs font-semibold rounded-full px-2 py-0.5 shrink-0 ${e.tono}`}>{e.texto}</span>}
          </div>
          {/* El correo es lo que más se busca aquí: con él se le habla, se le
              reconoce la cuenta y se le recupera la contraseña. */}
          <a href={`mailto:${n.correo ?? ""}`} className="block text-sm text-tinta-2 hover:underline truncate">
            {n.correo ?? "sin correo"}
          </a>
          <EnlacePublico slug={n.slug} />
        </div>

        <Clientela n={n} />

        {/* Las tres celdas de datos. En celular van en fila con su etiqueta
            encima —la de la fecha se lleva lo que sobra, porque un campo de
            fecha del sistema es ancho y si no cabe se corta el año—; de
            tablet en adelante entran en la hoja. */}
        <div className="grid grid-cols-[64px_minmax(0,1fr)_auto] gap-3 lg:contents">
          <Celda etiqueta="Al mes">
            <CeldaPrecio key={n.plan_centavos} n={n} guardar={guardar} />
          </Celda>
          <Celda etiqueta="Empezó">
            <CeldaArranque key={n.arranque} n={n} guardar={guardar} />
          </Celda>
          <Celda etiqueta="Próximo pago">
            <ProximoPago n={n} />
          </Celda>
        </div>

        <div className="flex items-center gap-2 lg:justify-end">
          <Cobro n={n} ocupado={ocupado} pagar={pagar} deshacerPago={deshacerPago} />
          <button
            onClick={onAbrir}
            aria-label={abierto ? "Cerrar" : "Abrir"}
            className="size-9 grid place-items-center rounded-full border border-borde text-tinta-2 hover:bg-superficie-2 shrink-0"
          >
            <svg viewBox="0 0 24 24" className={`size-4 transition-transform ${abierto ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
      </div>
      {children}
    </li>
  );
}

/** El enlace público del negocio, a la vista y con un botón para copiarlo.
 *
 *  Es la dirección que va en su cartel, en su QR y en sus NFC, y hasta hoy
 *  había que armarla a mano cada vez. Se enseña sin el `https://www.` para
 *  que quepa; lo que se copia es la dirección completa, que es la que un
 *  teléfono abre sola al acercarla a un tag. */
function EnlacePublico({ slug }: { slug: string }) {
  const [copiado, setCopiado] = useState(false);
  const url = `https://www.appcadencia.com/l/${slug}`;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
    } catch {
      // Sin permiso de portapapeles queda el texto, que se puede seleccionar.
    }
  };
  return (
    <span className="flex items-center gap-1.5 min-w-0 mt-0.5">
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="text-[13px] text-tinta-2 hover:text-tinta hover:underline truncate tabular"
        title={url}
      >
        appcadencia.com/l/{slug}
      </a>
      <button
        type="button"
        onClick={copiar}
        aria-label={`Copiar el enlace de ${slug}`}
        className="shrink-0 size-6 grid place-items-center rounded-md text-tinta-3 hover:text-tinta hover:bg-superficie-2"
      >
        {copiado ? (
          <svg viewBox="0 0 24 24" className="size-3.5 text-exito" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5 10 17.5 19 7" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a2 2 0 0 1 2-2h10" />
          </svg>
        )}
      </button>
      <span className={`text-[11px] text-exito shrink-0 ${copiado ? "" : "invisible"}`} aria-hidden={!copiado}>
        copiado
      </span>
    </span>
  );
}

/** Cuántos clientes tiene y si de verdad lo está usando. Es lo que obligaba a
 *  entrar a su cuenta para saberlo. La última visita va junto al total porque
 *  uno con 28 clientes y ninguna visita en una semana está pidiendo ayuda. */
function Clientela({ n }: { n: NegocioEnPlataforma }) {
  return (
    <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 lg:block leading-tight">
      <span className="tabular">
        <b className="text-lg">{n.clientes.toLocaleString("es-MX")}</b>{" "}
        <span className="text-sm text-tinta-2">{n.clientes === 1 ? "cliente" : "clientes"}</span>
      </span>
      <span className="block text-[12px] text-tinta-2">
        {n.ultima_visita ? `última visita ${relDays(new Date(n.ultima_visita))}` : "sin visitas"}
      </span>
    </div>
  );
}

/** Una celda: en celular lleva su etiqueta encima, en la hoja no la necesita
 *  porque está el encabezado. */
function Celda({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="block text-[11px] text-tinta-2 lg:hidden">{etiqueta}</span>
      {children}
    </div>
  );
}

// Un campo que se ve como texto hasta que lo tocas. Es lo que hace que esto
// se sienta hoja de cálculo y no formulario.
const CELDA = "w-full min-w-0 bg-transparent rounded-lg px-2 -mx-2 h-9 tabular outline-none hover:bg-superficie-2 focus:bg-superficie-2 focus:ring-2 focus:ring-ambar/40";

function CeldaPrecio({ n, guardar }: { n: NegocioEnPlataforma; guardar: (n: NegocioEnPlataforma, c: Record<string, unknown>) => void }) {
  const [v, setV] = useState(n.plan_centavos ? String(n.plan_centavos / 100) : "");
  const soltar = () => {
    const cent = Math.round((Number(v) || 0) * 100);
    if (cent !== n.plan_centavos) guardar(n, { plan_centavos: cent });
  };
  return (
    <div className="flex items-center">
      {v && <span className="text-tinta-2">$</span>}
      <input
        value={v}
        onChange={(ev) => setV(ev.target.value.replace(/[^\d.]/g, ""))}
        onBlur={soltar}
        onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()}
        inputMode="decimal"
        placeholder="—"
        aria-label={`Cuánto paga al mes ${n.nombre}`}
        className={CELDA}
      />
    </div>
  );
}

function CeldaArranque({ n, guardar }: { n: NegocioEnPlataforma; guardar: (n: NegocioEnPlataforma, c: Record<string, unknown>) => void }) {
  const original = (n.arranque ?? "").slice(0, 10);
  const [v, setV] = useState(original);
  // Al salir del campo, no mientras se teclea: un campo de fecha avisa de
  // cada tecla, y a media escritura el año puede ser "0002".
  const soltar = () => {
    if (v === original) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number(v.slice(0, 4)) < 2000) return setV(original);
    guardar(n, { arranque: v });
  };
  return (
    <input
      type="date"
      value={v}
      onChange={(ev) => setV(ev.target.value)}
      onBlur={soltar}
      onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()}
      aria-label={`Desde cuándo paga ${n.nombre}`}
      className={`${CELDA} text-[13px] lg:text-sm`}
    />
  );
}

/** Cuándo le toca pagar otra vez, y qué tan cerca o qué tan tarde va. */
function ProximoPago({ n }: { n: NegocioEnPlataforma }) {
  if (n.plan_centavos === 0 || !n.activo) return <span className="text-sm text-tinta-2">—</span>;
  const dias = diasPara(n.proximo_cobro);
  const tarde = dias !== null && dias < 0;
  return (
    <span className="block leading-tight">
      <span className="tabular">{fechaCorta(n.proximo_cobro)}</span>
      {dias !== null && (
        <span className={`block text-[12px] ${tarde ? "text-alerta font-semibold" : "text-tinta-2"}`}>
          {tarde ? `hace ${-dias} ${-dias === 1 ? "día" : "días"}` : dias === 0 ? "hoy" : `en ${dias} ${dias === 1 ? "día" : "días"}`}
        </span>
      )}
    </span>
  );
}

/** La casilla que se marca: ya pagó o todavía no. Es el único botón que hace
 *  falta la mayoría de las veces, y por eso no pregunta nada. */
function Cobro({
  n,
  ocupado,
  pagar,
  deshacerPago,
}: {
  n: NegocioEnPlataforma;
  ocupado: boolean;
  pagar: (n: NegocioEnPlataforma) => void;
  deshacerPago: (n: NegocioEnPlataforma) => void;
}) {
  // En pausa no se le genera ningún cobro, así que tampoco se le marca nada.
  if (!n.activo) return <span className="flex-1 text-sm text-tinta-2 whitespace-nowrap lg:text-right">en pausa</span>;
  if (n.plan_centavos === 0) return <span className="flex-1 text-sm text-tinta-2 whitespace-nowrap lg:text-right">ponle precio</span>;
  if (debeAlgo(n)) {
    // Si el mes que debe no es este, se dice: no es lo mismo saldar diciembre
    // que saldar el septiembre que quedó colgado.
    const mes = mesASaldar(n);
    const esteMes = mes.slice(0, 7) === mesASaldar({ ...n, mes_por_cobrar: null }).slice(0, 7);
    return (
      <button
        disabled={ocupado}
        onClick={() => pagar(n)}
        className="boton boton-principal h-9 px-3 text-sm flex-1 lg:flex-none disabled:opacity-50"
      >
        {ocupado ? "…" : esteMes ? "Pagó" : `Pagó ${new Date(mes + "T12:00:00").toLocaleDateString("es-MX", { month: "short" })}`}
      </button>
    );
  }
  return (
    <span className="flex-1 flex items-center gap-2 lg:flex-none lg:justify-end">
      <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-exito text-white">Pagado</span>
      {n.ultimo_pago && (
        <button onClick={() => deshacerPago(n)} className="text-xs text-tinta-2 hover:underline shrink-0">
          deshacer
        </button>
      )}
    </span>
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
  const [notas, setNotas] = useState(n.notas ?? "");

  return (
    <div className="mt-3 border-t border-borde pt-3 grid gap-3">
      <div className="grid sm:grid-cols-[1fr_auto] gap-3 sm:items-end">
        <label className="block">
          <span className="block text-sm font-semibold mb-1">Notas</span>
          <input
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            onBlur={() => notas !== (n.notas ?? "") && guardar(n, { notas })}
            placeholder="Lo que haya que recordar"
            className="input"
          />
        </label>
        {/* Los atajos de prueba: para no andar contando días en el calendario.
            Mueven la fecha de arranque, que es la que manda. */}
        <span className="flex flex-wrap items-center gap-1.5 text-sm text-tinta-2">
          Prueba de
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => guardar(n, { arranque: new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10) })}
              className="h-9 px-3 rounded-full border border-borde font-semibold text-tinta hover:bg-superficie-2"
            >
              {d} días
            </button>
          ))}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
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
        <p className="text-sm text-tinta-2">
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
    <section>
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
                <span className="font-semibold tabular w-28 capitalize">{mesLargo(k.periodo)}</span>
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
