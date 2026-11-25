"use client";

// El editor del diseño de la tarjeta: el dibujo del premio, la celebración, la
// franja de atrás y las tres vistas previas.
//
// Vive aparte de `editors.tsx` porque es lo único de Marca que tiene estado
// propio —la imagen que se está cociendo, el estado de prueba, la vista
// elegida— y mezclarlo con los campos sueltos de la marca haría ilegibles los
// dos.
//
// Nada de aquí toca el programa: ni la meta, ni el premio, ni la vigencia, ni
// el saldo de nadie. Solo cómo se ve lo que ya existe.

import { useEffect, useRef, useState } from "react";
import type { Business, Customer, FranjaFondo } from "@/lib/types";
import { goalFor } from "@/lib/loyalty";
import { claridadColor } from "@/lib/color";
import { PREMIOS, premioDe } from "@/lib/premios-figuras";
import { FRANJA_NUEVA, franjaSana, TOPE_DESENFOQUE, TOPE_ZOOM } from "@/lib/franja";
import { cargarImagen, cocerFranja, prepararFuente } from "@/lib/franja-horno";
import { CELEBRACIONES, Celebracion, celebracionDe, usePrueba } from "@/components/loyalty/Celebracion";
import { PremioIcon } from "@/components/loyalty/SelloIcon";
import { StampCard } from "@/components/loyalty/StampCard";
import { PaseApple, PaseGoogle } from "@/components/loyalty/PasePreview";
import { IconTrash, IconUpload } from "@/components/ui/icons";

type Vista = "web" | "apple" | "google";
type Estado = "cerca" | "listo";

const VISTAS: { id: Vista; label: string }[] = [
  { id: "web", label: "Web" },
  { id: "apple", label: "Apple Wallet" },
  { id: "google", label: "Google Wallet" },
];

const ESTADOS: { id: Estado; label: string }[] = [
  { id: "cerca", label: "A un sello del premio" },
  { id: "listo", label: "Premio disponible" },
];

/** Un cliente de mentiras para la vista previa, en el estado que se quiera
 *  revisar. Es de mentiras a propósito: así el dueño ve el final de la tarjeta
 *  sin tener que esperar a que alguien de verdad llegue. */
export function clienteMuestra(b: Business, estado: Estado = "cerca"): Customer {
  const meta = goalFor(b.loyalty) || 5;
  const esCash = b.loyalty.mecanica === "cashback";
  const sellos = estado === "listo" ? meta : Math.max(0, meta - 1);
  return {
    id: "muestra",
    businessId: b.id,
    code: "482913",
    name: "Ana López",
    phone: "6620000000",
    birthday: "05-14",
    joinedAt: new Date().toISOString(),
    acceptedPrivacy: true,
    stamps: esCash ? 0 : sellos,
    saldoCentavos: esCash ? sellos : 4250,
  };
}

export function TarjetaEditor({ b, up }: { b: Business; up: (p: Partial<Business>) => void }) {
  const [vista, setVista] = useState<Vista>("web");
  const [estado, setEstado] = useState<Estado>("cerca");
  const [prueba, probar] = usePrueba();
  const conSellos = b.loyalty.mecanica === "sellos" || b.loyalty.mecanica === "paquetes";
  const celebracion = celebracionDe(b);

  // La vista previa manda un cliente de mentiras; la celebración de prueba va
  // encima, como la vería él.
  const muestra = clienteMuestra(b, estado);
  // En cashback lo que se cuenta son centavos, no sellos: las vistas de las
  // carteras reciben un solo número y hay que darles el que va.
  const saldoMuestra = b.loyalty.mecanica === "cashback" ? muestra.saldoCentavos ?? 0 : muestra.stamps;

  return (
    <>
      <section>
        <h2 className="titulo-seccion mb-1">El dibujo del premio</h2>
        <p className="text-tinta-2 text-sm mb-3">
          Es la última casilla de la tarjeta: la que tu cliente mira para saber a dónde va.
          {conSellos ? " En contorno mientras le falten sellos; llena cuando el premio ya es suyo." : " Tu programa va por barra, así que solo se usa si cambias a sellos o paquetes."}
        </p>
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Dibujo del premio">
          {PREMIOS.map(({ id, label }) => {
            const elegido = premioDe(b) === id;
            return (
              <button
                key={id}
                onClick={() => up({ brand: { ...b.brand, iconoPremio: id } })}
                aria-pressed={elegido}
                // Hay un sello que también se llama "Estrella" unas secciones
                // más arriba: sin esto, quien navega con lector de pantalla
                // oye dos botones con el mismo nombre y distinta función.
                aria-label={`Premio: ${label}`}
                title={label}
                className={`h-12 px-4 rounded-full inline-flex items-center gap-2 font-semibold ring-offset-2 ring-offset-crema ${elegido ? "ring-2 ring-noche" : ""}`}
                style={{ background: b.brand.primary, color: b.brand.onPrimary }}
              >
                <PremioIcon id={id} size={22} lleno={elegido} />
                <span className="text-sm">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="titulo-seccion mb-1">Cuando complete su tarjeta</h2>
        <p className="text-tinta-2 text-sm mb-3">
          Lo que verá en su pantalla la primera vez que vea que ya se ganó el premio. Una sola vez por premio: no cada
          vez que abre su tarjeta.
        </p>
        <div className="flex flex-wrap gap-2.5">
          {CELEBRACIONES.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => up({ celebracion: id })}
              aria-pressed={celebracion === id}
              className="pastilla h-11 px-4 text-[15px]"
            >
              {label}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            setEstado("listo");
            setVista("web");
            probar(celebracion);
          }}
          disabled={celebracion === "ninguna"}
          className="boton boton-suave h-11 px-4 text-sm mt-3 disabled:opacity-50"
        >
          Probar celebración
        </button>
        {celebracion === "ninguna" && (
          <p className="text-tinta-2 text-sm mt-2">Elegiste sin animación: no hay nada que probar.</p>
        )}
      </section>

      <FranjaEditor b={b} up={up} />

      <section>
        <h2 className="titulo-seccion mb-1">Así la ve tu cliente</h2>
        <p className="text-tinta-2 text-sm mb-3">
          Las tres con lo que elegiste aquí arriba, antes de guardar. En la cartera del celular el acomodo lo pone
          Apple o Google; esto es lo más cerca que se puede ver sin sacar el teléfono.
        </p>

        <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Dónde se ve la tarjeta">
          {VISTAS.map((v) => (
            <button key={v.id} onClick={() => setVista(v.id)} aria-pressed={vista === v.id} className="pastilla h-11 px-4 text-[15px]">
              {v.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Estado de prueba">
          {ESTADOS.map((e) => (
            <button key={e.id} onClick={() => setEstado(e.id)} aria-pressed={estado === e.id} className="pastilla h-10 px-3.5 text-sm">
              {e.label}
            </button>
          ))}
        </div>

        <div className="relative max-w-[375px]">
          {vista === "web" ? (
            <StampCard business={b} customer={muestra} />
          ) : vista === "apple" ? (
            <PaseApple b={b} saldo={saldoMuestra} titular={muestra.name.split(" ")[0]} codigo={muestra.code} />
          ) : (
            <PaseGoogle b={b} saldo={saldoMuestra} titular={muestra.name.split(" ")[0]} codigo={muestra.code} />
          )}
          {prueba && (
            <Celebracion key={prueba.n} tipo={prueba.tipo} acento={b.brand.accent} marca={b.brand.primary} />
          )}
        </div>
      </section>
    </>
  );
}

// --- La franja --------------------------------------------------------------

function FranjaEditor({ b, up }: { b: Business; up: (p: Partial<Business>) => void }) {
  const [err, setErr] = useState("");
  const [medida, setMedida] = useState<{ ancho: number; alto: number } | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const franja = b.brand.franja;

  // El negocio más reciente, para no pisar con datos viejos: cocer tarda unos
  // milisegundos y en ese rato el dueño ya movió otro control. Se apunta en un
  // efecto y no al pintar, que escribir una referencia mientras React dibuja
  // es de las cosas que un día fallan y nadie sabe por qué.
  const ultimo = useRef(b);
  useEffect(() => {
    ultimo.current = b;
  }, [b]);

  // Un horno a la vez. Lo que llegue mientras tanto espera su turno, y si
  // llegan tres se queda el último: los dos de en medio ya no se van a ver.
  const cociendo = useRef(false);
  const esperando = useRef<FranjaFondo | null>(null);

  // De qué color va lo que se pinta encima de la franja. Decide cuánto velo
  // lleva la imagen al cocerse.
  const tintaClara = claridadColor(b.brand.onPrimary) > 0.5;

  const cocer = async (f: FranjaFondo, clara = tintaClara) => {
    if (cociendo.current) {
      esperando.current = f;
      return;
    }
    cociendo.current = true;
    try {
      const render = await cocerFranja(f, clara);
      up({ brand: { ...ultimo.current.brand, franja: { ...f, render } } });
    } catch {
      setErr("No pudimos preparar esa imagen. Prueba con otra.");
    } finally {
      cociendo.current = false;
      const sigue = esperando.current;
      esperando.current = null;
      if (sigue) cocer(sigue);
    }
  };

  // Si el dueño cambia el color de la tarjeta y la tinta pasa de clara a
  // oscura (o al revés), el velo que lleva cocido la franja deja de servir:
  // se vuelve a cocer con el que toca. Pasa en esta misma pantalla, unas
  // secciones más arriba, así que se nota enseguida.
  const veloCocido = useRef<boolean | null>(null);
  useEffect(() => {
    const f = ultimo.current.brand.franja;
    if (!f?.fuente) return;
    if (veloCocido.current === null) {
      veloCocido.current = tintaClara;
      return;
    }
    if (veloCocido.current === tintaClara) return;
    veloCocido.current = tintaClara;
    cocerFranja(f, tintaClara)
      .then((render) => up({ brand: { ...ultimo.current.brand, franja: { ...f, render } } }))
      .catch(() => {});
  }, [tintaClara, up]);

  // Cuánto mide la imagen de origen: con eso se sabe cuánto se puede arrastrar.
  useEffect(() => {
    if (!franja?.fuente) return;
    let vivo = true;
    cargarImagen(franja.fuente)
      .then((img) => vivo && setMedida({ ancho: img.width, alto: img.height }))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [franja?.fuente]);

  const subir = async (archivo?: File) => {
    if (!archivo) return;
    setErr("");
    if (!archivo.type.startsWith("image/")) return setErr("Sube una imagen (JPG, PNG o WEBP).");
    if (archivo.size > 8 * 1024 * 1024) return setErr("Esa imagen pesa más de 8 MB. Prueba con una más ligera.");
    try {
      const fuente = await prepararFuente(archivo);
      await cocer({ ...FRANJA_NUEVA, fuente, render: "" });
    } catch {
      setErr("No pudimos leer esa imagen. Prueba con otra.");
    }
  };

  const ajustar = (p: Partial<FranjaFondo>) => {
    if (!franja) return;
    const nueva = franjaSana({ ...franja, ...p });
    // La opacidad no se cuece: se pinta encima. Cambiarla no manda al horno.
    if (p.opacidad !== undefined && Object.keys(p).length === 1) {
      up({ brand: { ...ultimo.current.brand, franja: nueva } });
      return;
    }
    cocer(nueva);
  };

  // --- Arrastrar para encuadrar ---
  const marco = useRef<HTMLDivElement>(null);
  const desde = useRef<{ x: number; y: number; fx: number; fy: number } | null>(null);

  const alAgarrar = (e: React.PointerEvent) => {
    if (!franja) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    desde.current = { x: e.clientX, y: e.clientY, fx: franja.x, fy: franja.y };
    setArrastrando(true);
  };

  const alMover = (e: React.PointerEvent) => {
    const d = desde.current;
    const caja = marco.current;
    if (!d || !caja || !franja || !medida) return;
    const ancho = caja.clientWidth;
    const alto = caja.clientHeight;
    // Lo que sobra de imagen fuera del marco es todo lo que se puede correr.
    const cubre = Math.max(ancho / medida.ancho, alto / medida.alto) * franja.zoom;
    const sobraX = (medida.ancho * cubre - ancho) / 2;
    const sobraY = (medida.alto * cubre - alto) / 2;
    const x = sobraX > 1 ? d.fx + (e.clientX - d.x) / sobraX : d.fx;
    const y = sobraY > 1 ? d.fy + (e.clientY - d.y) / sobraY : d.fy;
    ajustar({ x, y });
  };

  const alSoltar = () => {
    desde.current = null;
    setArrastrando(false);
  };

  if (!franja) {
    return (
      <section>
        <h2 className="titulo-seccion mb-1">Una imagen detrás de los sellos</h2>
        <p className="text-tinta-2 text-sm mb-3">
          Opcional. Sin ella, atrás va tu color, como hasta ahora. Una foto de tu local o de lo que vendes le da cara
          propia a la tarjeta.
        </p>
        <label className="boton boton-suave h-11 px-4 text-sm">
          <IconUpload size={18} /> Subir imagen
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => subir(e.target.files?.[0])} />
        </label>
        {err && <p className="text-alerta text-sm mt-2">{err}</p>}
      </section>
    );
  }

  return (
    <section>
      <h2 className="titulo-seccion mb-1">Ajustar imagen</h2>
      <p className="text-tinta-2 text-sm mb-3">
        Arrastra la imagen para encuadrarla. Así de recortada se va a ver en la tarjeta y en las dos carteras.
      </p>

      <div
        ref={marco}
        className="encuadre max-w-[375px]"
        data-arrastrando={arrastrando ? "si" : "no"}
        style={{ aspectRatio: "375 / 144", background: b.brand.primary }}
        onPointerDown={alAgarrar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
      >
        {franja.render && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={franja.render}
            alt="La franja de tu tarjeta"
            className="absolute inset-0 size-full object-cover pointer-events-none"
            style={{ opacity: franja.opacidad }}
            draggable={false}
          />
        )}
      </div>

      <div className="space-y-3 mt-4 max-w-[375px]">
        <Control
          rotulo="Opacidad"
          valor={`${Math.round(franja.opacidad * 100)}%`}
          min={10}
          max={85}
          paso={5}
          actual={Math.round(franja.opacidad * 100)}
          cambia={(v) => ajustar({ opacidad: v / 100 })}
          nota="La imagen se atenúa sola lo que haga falta para que los sellos y el texto se sigan viendo."
        />
        <Control
          rotulo="Desenfoque"
          valor={franja.desenfoque === 0 ? "Nítida" : `${franja.desenfoque}`}
          min={0}
          max={TOPE_DESENFOQUE}
          paso={1}
          actual={franja.desenfoque}
          cambia={(v) => ajustar({ desenfoque: v })}
        />
        <Control
          rotulo="Zoom"
          valor={`${franja.zoom.toFixed(1)}×`}
          min={10}
          max={Math.round(TOPE_ZOOM * 10)}
          paso={1}
          actual={Math.round(franja.zoom * 10)}
          cambia={(v) => ajustar({ zoom: v / 10 })}
        />
      </div>

      <div className="flex flex-wrap gap-2 mt-4">
        <label className="boton boton-suave h-11 px-4 text-sm">
          <IconUpload size={18} /> Cambiar imagen
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => subir(e.target.files?.[0])} />
        </label>
        <button
          onClick={() => up({ brand: { ...ultimo.current.brand, franja: undefined } })}
          className="boton boton-suave h-11 px-4 text-sm"
        >
          <IconTrash size={18} /> Quitar imagen
        </button>
      </div>
      {err && <p className="text-alerta text-sm mt-2">{err}</p>}
    </section>
  );
}

function Control({
  rotulo,
  valor,
  min,
  max,
  paso,
  actual,
  cambia,
  nota,
}: {
  rotulo: string;
  valor: string;
  min: number;
  max: number;
  paso: number;
  actual: number;
  cambia: (v: number) => void;
  nota?: string;
}) {
  const id = `franja-${rotulo.toLowerCase()}`;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="font-semibold">
          {rotulo}
        </label>
        <span className="text-tinta-2 text-sm tabular">{valor}</span>
      </div>
      <input
        id={id}
        type="range"
        className="deslizador"
        min={min}
        max={max}
        step={paso}
        value={actual}
        onChange={(e) => cambia(Number(e.target.value))}
      />
      {nota && <p className="text-tinta-2 text-sm -mt-1">{nota}</p>}
    </div>
  );
}
