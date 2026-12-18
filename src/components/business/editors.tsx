"use client";

// Editores del negocio, compartidos por el asistente de alta y la pantalla de Ajustes.

import { useState } from "react";
import { GIROS, initials, messagesFor, newId, onColor } from "@/lib/giros";
import { fillTemplate } from "@/lib/analytics";
import { balanceText, earnFor, earnLabel, expiryRuleText, MECANICA_LABEL, mxnC, sellosDeBienvenida, unidadPlural } from "@/lib/loyalty";
import type { AntiFraudRules, Business, Giro, LoyaltyConfig, Mecanica, MessageTemplates, Tono } from "@/lib/types";
import { SELLOS, selloDe } from "@/lib/sellos";
import { enlaceDeMapa, esEnlaceCorto, leerPunto, puntoComoTexto } from "@/lib/ubicacion";
import { subirMenu } from "@/lib/menu-archivo";
import { TelefonoInput } from "@/components/ui/TelefonoInput";
import { LADA_POR_OMISION } from "@/lib/telefono";
import { SelloIcon } from "@/components/loyalty/SelloIcon";
import { TarjetaEditor } from "@/components/business/TarjetaEditor";
import { IconCamera, IconCheck, IconLink, IconPlus, IconTrash, IconUpload } from "@/components/ui/icons";

const SWATCHES = ["#16233A", "#3B2A20", "#7A1F1F", "#1C1C1C", "#2F4A43", "#1F4E79", "#6B3A5B", "#0E4C92", "#2E5E4E", "#8A4B2A", "#111827", "#B4452F"];
const ACCENTS = ["#E39B2E", "#C8873A", "#E3B04B", "#C9A227", "#E8A6C1", "#7CC6C1", "#38BDF8", "#F97316", "#C8B48A", "#F4B942"];

export type StepProps = { b: Business; up: (p: Partial<Business>) => void; errors?: Record<string, string> };

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    // `min-w-0`: dentro de una rejilla o de una fila, el ancho mínimo de una
    // columna es el de su contenido, y un campo con bandera, lada y número
    // mide más de lo que cabe en un celular. Sin esto, la columna estiraba
    // la página entera unos pixeles a lo ancho.
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="block font-semibold mb-1.5">
        {label}
      </label>
      {children}
      {error ? <p className="text-alerta text-sm mt-1.5">{error}</p> : hint ? <p className="text-tinta-2 text-sm mt-1.5">{hint}</p> : null}
    </div>
  );
}

/** El punto del local, que es lo que hace que la tarjeta guardada aparezca
 *  cuando el cliente pasa cerca. Nadie se sabe sus coordenadas, así que se
 *  acepta pegar el enlace de Google Maps y de ahí se sacan. */
function UbicacionField({ b, up }: StepProps) {
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const punto = b.coords;

  const poner = (valor: string) => {
    setTexto(valor);
    setError("");
    if (!valor.trim()) return;
    const p = leerPunto(valor);
    if (p) {
      up({ coords: p });
      setTexto("");
    } else if (esEnlaceCorto(valor)) {
      setError("Ese enlace es de los cortos. Ábrelo en el navegador y copia la dirección larga que queda arriba.");
    } else {
      setError("No encontré el punto ahí. Pega el enlace de Google Maps o las coordenadas, así: 29.0729, -110.9559");
    }
  };

  return (
    <Field
      label="Ubicación del local"
      hint="Opcional. Con ella, la tarjeta guardada le aparece al cliente cuando pasa cerca."
      htmlFor="f-coords"
    >
      {punto ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-superficie-2 border border-borde px-3 h-11 inline-flex items-center font-medium tabular">
            {puntoComoTexto(punto)}
          </span>
          <a href={enlaceDeMapa(punto)} target="_blank" rel="noreferrer" className="underline font-semibold text-sm">
            Ver en el mapa
          </a>
          <button onClick={() => up({ coords: undefined })} className="underline text-sm text-tinta-2">
            Quitar
          </button>
        </div>
      ) : (
        <>
          <input
            id="f-coords"
            value={texto}
            onChange={(e) => poner(e.target.value)}
            placeholder="Pega aquí el enlace de Google Maps"
            className="input"
          />
          {error && <p className="text-alerta text-sm mt-1.5">{error}</p>}
          <p className="text-sm text-tinta-2 mt-1.5">
            En Google Maps, busca tu local, toca <b>Compartir</b> y pega el enlace. O pega las coordenadas tal cual.
          </p>
        </>
      )}
    </Field>
  );
}

// Las horas de México. Son pocas y no cambian seguido; una lista corta se
// entiende mejor que el nombre técnico de la zona.
const ZONAS = [
  { id: "America/Mexico_City", label: "Centro — CDMX, Guadalajara, Monterrey, Michoacán…" },
  { id: "America/Cancun", label: "Quintana Roo — Cancún, Playa del Carmen" },
  { id: "America/Hermosillo", label: "Sonora — Hermosillo, Ciudad Obregón" },
  { id: "America/Mazatlan", label: "Sinaloa, Nayarit y BCS — Mazatlán, Tepic, La Paz" },
  { id: "America/Chihuahua", label: "Chihuahua" },
  { id: "America/Ciudad_Juarez", label: "Ciudad Juárez" },
  { id: "America/Tijuana", label: "Baja California — Tijuana, Mexicali" },
];

export function StepDatos({ b, up, errors = {} }: StepProps) {
  return (
    <div className="space-y-5 max-w-xl">
      <Field label="Nombre del negocio" error={errors.name} htmlFor="f-name">
        <input
          id="f-name"
          autoFocus
          value={b.name}
          onChange={(e) =>
            up({
              name: e.target.value,
              brand: { ...b.brand, logoText: initials(e.target.value) },
            })
          }
          placeholder="Ej. Barbería Don Chuy"
          className="input"
        />
      </Field>
      <Field label="Frase corta" hint="Aparece debajo del nombre en su página." htmlFor="f-tag">
        <input id="f-tag" value={b.tagline} onChange={(e) => up({ tagline: e.target.value })} className="input" />
      </Field>
      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="WhatsApp del negocio" hint="Para agendar y para escribir a sus clientes." error={errors.phone} htmlFor="f-wa">
          <TelefonoInput
            id="f-wa"
            lada={b.lada || LADA_POR_OMISION}
            numero={b.phoneWhatsApp}
            onLada={(v) => up({ lada: v })}
            onNumero={(v) => up({ phoneWhatsApp: v.replace(/\D/g, "").slice(0, 12) })}
          />
        </Field>
        <Field label="Instagram" hint="Opcional" htmlFor="f-ig">
          <div className="flex items-center input min-w-0">
            <span className="text-tinta-2 mr-1">@</span>
            <input
              id="f-ig"
              value={b.instagram ?? ""}
              onChange={(e) => up({ instagram: e.target.value.replace(/^@/, "").trim() || undefined })}
              placeholder="minegocio"
              className="flex-1 bg-transparent outline-none min-w-0"
            />
          </div>
        </Field>
      </div>
      <div className="grid sm:grid-cols-[1.6fr_1fr] gap-5">
        <Field label="Dirección" htmlFor="f-dir">
          <input id="f-dir" value={b.address} onChange={(e) => up({ address: e.target.value })} placeholder="Calle y número, colonia" className="input" />
        </Field>
        <Field label="Ciudad" hint="Se agrega al final de la dirección." htmlFor="f-ciudad">
          <input id="f-ciudad" value={b.city} onChange={(e) => up({ city: e.target.value })} placeholder="Ej. Hermosillo, Son." className="input" />
        </Field>
      </div>
      <UbicacionField b={b} up={up} />
      <Field
        label="Hora del local"
        hint="De aquí sale cuándo empieza “hoy”: la regla de una visita por día y los números del tablero. Si está mal, un sello de las 11 de la noche puede contarse del día siguiente."
        htmlFor="f-zona"
      >
        <select
          id="f-zona"
          value={b.zona ?? ZONAS[0].id}
          onChange={(e) => up({ zona: e.target.value })}
          className="input"
        >
          {ZONAS.map((z) => (
            <option key={z.id} value={z.id}>
              {z.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Horario" htmlFor="f-hor">
        <input id="f-hor" value={b.hours} onChange={(e) => up({ hours: e.target.value })} placeholder="Lun a sáb 9:00–20:00" className="input" />
      </Field>
      <Field label="Link para reseñas de Google" hint="Opcional. Se usa en “Califícanos en Google”." htmlFor="f-g">
        <input
          id="f-g"
          value={b.googleReviewUrl}
          onChange={(e) => up({ googleReviewUrl: e.target.value.trim() })}
          placeholder="https://g.page/r/…"
          className="input"
        />
      </Field>
    </div>
  );
}

// Prepara el logo y, de paso, sugiere el color de la marca.
//
// Dos cosas que antes se hacían mal y se veían peor en el pase de la cartera:
// se pintaba un fondo blanco y se guardaba en JPEG (que no tiene
// transparencia), así que un logo recortado quedaba como un cuadro blanco; y
// se recortaba a cuadrado, que a un logo horizontal le corta los lados.
// Ahora: PNG, sin fondo, entero y con sus proporciones.
async function processLogo(file: File): Promise<{ dataUrl: string; color?: string }> {
  const src = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

  const dibuja = (lado: number) => {
    const escala = Math.min(1, lado / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * escala));
    const h = Math.max(1, Math.round(img.height * escala));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, w, h); // sin fondo: la transparencia se respeta
    return { c, ctx, w, h };
  };

  const primera = dibuja(320);
  let c = primera.c;
  const { ctx, w, h } = primera;
  // Promedio de los píxeles con color (ni casi blancos ni transparentes).
  const data = ctx.getImageData(0, 0, w, h).data;
  let r = 0, g = 0, bl = 0, n = 0;
  for (let i = 0; i < data.length; i += 16) {
    const [pr, pg, pb, pa] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (pa < 200 || (pr > 225 && pg > 225 && pb > 225)) continue;
    r += pr; g += pg; bl += pb; n++;
  }
  const color = n > 50 ? `#${[r, g, bl].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("")}`.toUpperCase() : undefined;

  // PNG conserva la transparencia; si pesa de más, se baja de tamaño.
  let dataUrl = c.toDataURL("image/png");
  for (const lado of [224, 160]) {
    if (dataUrl.length <= 180_000) break;
    ({ c } = dibuja(lado));
    dataUrl = c.toDataURL("image/png");
  }
  return { dataUrl, color };
}

// El sello va dentro de un círculo pequeño: 128 px bastan. A diferencia del
// logo, aquí se conserva la transparencia (PNG), porque un fondo blanco
// cuadrado se vería fatal encima del color del negocio.
async function processSello(file: File): Promise<string> {
  const src = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
  const dibuja = (size: number) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d")!;
    // Cabe entero, sin recortar: un logo recortado deja de ser el logo.
    const escala = Math.min(size / img.width, size / img.height);
    const w = img.width * escala;
    const h = img.height * escala;
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return c.toDataURL("image/png");
  };
  const grande = dibuja(128);
  return grande.length > 120_000 ? dibuja(96) : grande;
}

export function StepMarca({ b, up }: StepProps) {
  const [suggested, setSuggested] = useState<string | undefined>();
  const [err, setErr] = useState("");
  const [selloErr, setSelloErr] = useState("");
  const setPrimary = (hex: string) => up({ brand: { ...b.brand, primary: hex, onPrimary: onColor(hex) } });
  // ¿El color de la marca es uno de la fila, o se lo sacó de la rueda?
  const enLaFila = [suggested, GIROS[b.giro].colors.primary, ...SWATCHES]
    .filter(Boolean)
    .some((c) => (c as string).toUpperCase() === b.brand.primary.toUpperCase());
  const propio = !enLaFila;
  // El color del sello puesto. "Automático" es no tener ninguno guardado.
  const fondosSello = [b.brand.primary, b.brand.accent, "#FFFFFF", "#16233A", "#1C1C1C"]
    .map((c) => c.toUpperCase())
    .filter((c, i, xs) => xs.indexOf(c) === i);
  const setFondoSello = (hex?: string) => up({ brand: { ...b.brand, selloFondo: hex } });

  const onSello = async (f?: File) => {
    if (!f) return;
    setSelloErr("");
    if (!f.type.startsWith("image/")) return setSelloErr("Sube una imagen (PNG, JPG o WEBP).");
    if (f.size > 4 * 1024 * 1024) return setSelloErr("Esa imagen pesa más de 4 MB. Prueba con una más ligera.");
    try {
      up({ brand: { ...b.brand, selloDataUrl: await processSello(f) } });
    } catch {
      setSelloErr("No pudimos leer esa imagen. Prueba con otra.");
    }
  };

  const onFile = async (f?: File) => {
    if (!f) return;
    setErr("");
    if (!f.type.startsWith("image/")) return setErr("Sube una imagen (JPG o PNG).");
    try {
      const { dataUrl, color } = await processLogo(f);
      up({ brand: { ...b.brand, logoDataUrl: dataUrl } });
      setSuggested(color);
    } catch {
      setErr("No pudimos leer esa imagen. Prueba con otra.");
    }
  };

  return (
    <div className="space-y-8 max-w-xl">
      <section>
        <h2 className="titulo-seccion mb-1">Logo</h2>
        <p className="text-tinta-2 text-sm mb-3">
          Súbelo o tómale foto. Si no tiene, usamos sus iniciales.{" "}
          <b>Un PNG con fondo transparente se ve mejor</b> en la tarjeta del celular.
        </p>
        <div className="flex items-center gap-4">
          <div
            className="size-20 rounded-2xl grid place-items-center text-2xl font-bold overflow-hidden shrink-0 border border-borde"
            style={{ background: b.brand.primary, color: b.brand.onPrimary }}
          >
            {b.brand.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.brand.logoDataUrl} alt="Logo" className="size-full object-contain p-1.5" />
            ) : (
              b.brand.logoText
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="boton boton-principal h-11 px-4 text-sm">
              <IconUpload size={18} /> {b.brand.logoDataUrl ? "Cambiar logo" : "Subir logo"}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {b.brand.logoDataUrl && (
              <button
                onClick={() => up({ brand: { ...b.brand, logoDataUrl: undefined } })}
                className="boton boton-suave h-11 px-4 text-sm"
              >
                Usar iniciales
              </button>
            )}
          </div>
        </div>
        {err && <p className="text-alerta text-sm mt-2">{err}</p>}
      </section>

      <section>
        <h2 className="titulo-seccion mb-3">Color principal</h2>
        <div className="flex flex-wrap gap-2.5">
          {suggested && (
            <Swatch color={suggested} selected={b.brand.primary === suggested} onClick={() => setPrimary(suggested)} label="Del logo" />
          )}
          {[GIROS[b.giro].colors.primary, ...SWATCHES.filter((s) => s !== GIROS[b.giro].colors.primary)].map((c) => (
            <Swatch key={c} color={c} selected={b.brand.primary.toUpperCase() === c.toUpperCase()} onClick={() => setPrimary(c)} />
          ))}
          {/* El "otro color". Antes se quedaba siempre como un "+" con borde
              punteado: elegías un color de la rueda, se aplicaba, y ninguna
              bolita se veía elegida. Ahora, cuando el color no es de la fila,
              esta misma bolita se pinta de ese color y lleva su palomita. */}
          <label
            className={`relative size-12 rounded-full grid place-items-center cursor-pointer ring-offset-2 ring-offset-crema ${
              propio ? "ring-2 ring-noche" : "border-2 border-dashed border-borde text-tinta-2"
            }`}
            title={propio ? `Tu color ${b.brand.primary}` : "Otro color"}
            style={propio ? { background: b.brand.primary, color: b.brand.onPrimary } : undefined}
          >
            {propio ? <IconCheck size={18} /> : <IconPlus size={18} />}
            <input type="color" value={b.brand.primary} onChange={(e) => setPrimary(e.target.value.toUpperCase())} className="sr-only" aria-label="Elegir otro color principal" />
          </label>
        </div>
      </section>

      <section>
        <h2 className="titulo-seccion mb-3">Color de acento</h2>
        <div className="flex flex-wrap gap-2.5">
          {ACCENTS.map((c) => (
            <Swatch key={c} color={c} selected={b.brand.accent.toUpperCase() === c.toUpperCase()} onClick={() => up({ brand: { ...b.brand, accent: c } })} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="titulo-seccion mb-1">Tu sello</h2>
        <p className="text-tinta-2 text-sm mb-3">
          Es el dibujo que ve tu cliente cada vez que le sumas una visita.
          {b.loyalty.mecanica === "puntos" || b.loyalty.mecanica === "cashback"
            ? " Tu programa va por barra, así que solo se usa si cambias a sellos o paquetes."
            : ""}
        </p>
        <div className="flex flex-wrap gap-2.5">
          {SELLOS.map(({ id, label }) => {
            const elegido = !b.brand.selloDataUrl && selloDe(b) === id;
            return (
              <button
                key={id}
                onClick={() => up({ brand: { ...b.brand, sello: id, selloDataUrl: undefined } })}
                aria-label={label}
                aria-pressed={elegido}
                title={label}
                className={`size-12 rounded-full grid place-items-center ring-offset-2 ring-offset-crema ${elegido ? "ring-2 ring-noche" : ""}`}
                style={{ background: b.brand.primary, color: b.brand.onPrimary }}
              >
                <SelloIcon id={id} size={24} />
              </button>
            );
          })}

          {/* La imagen propia del negocio */}
          {b.brand.selloDataUrl && (
            <button
              aria-label="Tu imagen"
              aria-pressed
              title="Tu imagen"
              className="size-12 rounded-full grid place-items-center ring-2 ring-noche ring-offset-2 ring-offset-crema overflow-hidden"
              style={{ background: b.brand.primary }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.brand.selloDataUrl} alt="" className="size-9 object-contain" />
            </button>
          )}
          <label
            className="size-12 rounded-full border-2 border-dashed border-borde grid place-items-center cursor-pointer text-tinta-2"
            title={b.brand.selloDataUrl ? "Cambiar tu imagen" : "Subir una imagen"}
          >
            <IconUpload size={18} />
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label="Subir una imagen para el sello"
              onChange={(e) => onSello(e.target.files?.[0])}
            />
          </label>
        </div>
        {selloErr && <p className="text-alerta text-sm mt-2">{selloErr}</p>}
        {b.brand.selloDataUrl && (
          <p className="text-sm text-tinta-2 mt-2">
            Estás usando tu propia imagen.{" "}
            <button onClick={() => up({ brand: { ...b.brand, selloDataUrl: undefined } })} className="underline font-semibold">
              Quitarla
            </button>{" "}
            para volver a los dibujos. Un PNG con fondo transparente se ve mejor.
          </p>
        )}

        {/* El color del sello ya puesto.
            Se calculaba solo a partir del color de la marca, y en un negocio
            de fondo claro salía azul noche —el azul de cadencia, no el suyo—,
            con el dibujo encima sin contraste. La cuenta no puede mirar un
            logo; el dueño sí. */}
        <h3 className="font-semibold text-[15px] mt-6">Color del sello ya puesto</h3>
        <p className="text-tinta-2 text-sm mb-3">
          El redondel de las visitas que ya sumó. Elige uno que haga contraste con tu sello.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => setFondoSello(undefined)}
            aria-pressed={!b.brand.selloFondo}
            className={`h-12 px-4 rounded-full text-sm font-semibold ring-offset-2 ring-offset-crema border border-borde ${
              !b.brand.selloFondo ? "ring-2 ring-noche bg-superficie-2" : "bg-superficie"
            }`}
          >
            Automático
          </button>
          {fondosSello.map((c) => (
            <Swatch
              key={c}
              color={c}
              selected={(b.brand.selloFondo ?? "").toUpperCase() === c}
              onClick={() => setFondoSello(c)}
            />
          ))}
          <label
            className={`relative size-12 rounded-full grid place-items-center cursor-pointer ring-offset-2 ring-offset-crema ${
              b.brand.selloFondo && !fondosSello.includes(b.brand.selloFondo.toUpperCase())
                ? "ring-2 ring-noche"
                : "border-2 border-dashed border-borde text-tinta-2"
            }`}
            title="Otro color para el sello"
            style={
              b.brand.selloFondo && !fondosSello.includes(b.brand.selloFondo.toUpperCase())
                ? { background: b.brand.selloFondo, color: onColor(b.brand.selloFondo) }
                : undefined
            }
          >
            {b.brand.selloFondo && !fondosSello.includes(b.brand.selloFondo.toUpperCase()) ? (
              <IconCheck size={18} />
            ) : (
              <IconPlus size={18} />
            )}
            <input
              type="color"
              value={b.brand.selloFondo ?? b.brand.onPrimary}
              onChange={(e) => setFondoSello(e.target.value.toUpperCase())}
              className="sr-only"
              aria-label="Elegir otro color para el sello ya puesto"
            />
          </label>
        </div>
      </section>

      {/* El dibujo del premio, la celebración, la franja y las tres vistas:
          todo lo que tiene estado propio vive en su propio componente. */}
      <TarjetaEditor b={b} up={up} />
    </div>
  );
}

export function Swatch({ color, selected, onClick, label }: { color: string; selected: boolean; onClick: () => void; label?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label ?? `Color ${color}`}
      aria-pressed={selected}
      className={`relative size-12 rounded-full grid place-items-center ring-offset-2 ring-offset-crema ${selected ? "ring-2 ring-noche" : ""}`}
      style={{ background: color, color: onColor(color) }}
    >
      {selected && <IconCheck size={18} />}
      {label && <span className="absolute -bottom-5 text-[10px] text-tinta-2 whitespace-nowrap">{label}</span>}
    </button>
  );
}

export function StepMenu({ b, up, errors = {} }: StepProps) {
  const t = GIROS[b.giro];
  const [fileErr, setFileErr] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const mode: "link" | "archivo" | "ninguno" = b.menu.kind;

  // El archivo se guarda aparte y del negocio solo cuelga su dirección: si
  // viajara dentro, cada cliente que abre la página se lo descargaría entero
  // aunque no lo abra.
  const onFile = async (f?: File) => {
    if (!f) return;
    setFileErr("");
    if (!(f.type === "application/pdf" || f.type.startsWith("image/"))) return setFileErr("Sube un PDF o una imagen.");
    if (f.size > 8 * 1024 * 1024) return setFileErr("El archivo pesa más de 8 MB. Prueba con una versión más ligera.");
    setSubiendo(true);
    const r = await subirMenu(f);
    setSubiendo(false);
    if (!r.ok) return setFileErr(r.reason);
    up({ menu: { kind: "archivo", url: r.url, mime: f.type, name: f.name }, blocks: { ...b.blocks, menu: true } });
  };

  const setServices = (services: Business["services"]) => up({ services, blocks: { ...b.blocks, servicios: services.length > 0 } });

  return (
    <div className="space-y-8 max-w-xl">
      {t.usaMenu && (
        <section>
          <h2 className="titulo-seccion mb-1">{t.standLabel}</h2>
          <p className="text-tinta-2 text-sm mb-3">Usa lo que ya tenga el negocio.</p>
          <div className="grid sm:grid-cols-3 gap-2">
            <Option
              icon={<IconLink />}
              title="Ya tengo link"
              hint="Web, Rappi, Uber Eats"
              selected={mode === "link"}
              onClick={() => up({ menu: { kind: "link", url: b.menu.kind === "link" ? b.menu.url : "" }, blocks: { ...b.blocks, menu: true } })}
            />
            <Option
              icon={<IconUpload />}
              title={subiendo ? "Subiendo…" : "Subir PDF o foto"}
              hint="Hasta 8 MB"
              selected={mode === "archivo"}
              onClick={() => document.getElementById("menu-file")?.click()}
            />
            <Option icon={<IconCamera />} title="Foto y la IA lo arma" hint="Próximamente" disabled />
          </div>
          <input id="menu-file" type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          {mode === "link" && b.menu.kind === "link" && (
            <div className="mt-4">
              <Field
                label="Link del menú"
                hint="Sirve cualquiera: su página, un PDF en Drive, Rappi, Uber Eats o Instagram."
                error={errors.menu}
                htmlFor="f-menu"
              >
                <input
                  id="f-menu"
                  value={b.menu.url}
                  onChange={(e) => up({ menu: { kind: "link", url: e.target.value.trim() } })}
                  placeholder="https://…"
                  className="input"
                  inputMode="url"
                />
              </Field>
            </div>
          )}
          {b.menu.kind === "archivo" && (
            <div className="mt-4 tarjeta p-4 flex items-center gap-3">
              <IconCheck className="text-exito" />
              <span className="flex-1 min-w-0 truncate">{b.menu.name}</span>
              <button onClick={() => up({ menu: { kind: "ninguno" }, blocks: { ...b.blocks, menu: false } })} className="text-sm underline text-tinta-2">
                Quitar
              </button>
            </div>
          )}
          {fileErr && <p className="text-alerta text-sm mt-2">{fileErr}</p>}
        </section>
      )}

      <section>
        <h2 className="titulo-seccion mb-1">{t.usaMenu ? "Productos destacados" : t.standLabel}</h2>
        <p className="text-tinta-2 text-sm mb-3">
          {t.usaMenu ? "Opcional: lo que quieran presumir en la página." : "Ya viene la lista típica del giro; ajústala a sus precios."}
        </p>
        <ServicesEditor items={b.services} onChange={setServices} giro={b.giro} />
      </section>

      <section>
        <h2 className="titulo-seccion mb-1">¿Qué abre el stand?</h2>
        <p className="text-tinta-2 text-sm mb-3">Lo que ve el cliente al acercar su celular o escanear el QR.</p>
        <div className="grid sm:grid-cols-2 gap-2">
          {(
            [
              ["pagina", "La página del local", "Menú o servicios, Wi-Fi y la invitación a la tarjeta. Es el pretexto para que toquen el stand."],
              ["tarjeta", "Directo a la tarjeta", "Se salta la portada: registro si es nuevo, su tarjeta si ya la tiene. Para negocios sin menú ni Wi-Fi."],
            ] as const
          ).map(([id, title, hint]) => {
            const sel = (b.standAbre ?? "pagina") === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => up({ standAbre: id })}
                aria-pressed={sel}
                className={`opcion text-left p-4 ${sel ? "elegida" : ""}`}
              >
                <span className="font-semibold block">{title}</span>
                <span className="text-sm text-tinta-2">{hint}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="titulo-seccion">Botones de la página</h2>
        <Toggle
          label={b.giro === "gimnasio" ? "Reservar clase por WhatsApp" : "Agendar cita por WhatsApp"}
          hint={b.phoneWhatsApp ? `Abre el WhatsApp ${b.phoneWhatsApp.replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3")}` : "Agrega el WhatsApp en el paso 2."}
          checked={b.blocks.agendar}
          onChange={(v) => up({ blocks: { ...b.blocks, agendar: v } })}
        />
        <Toggle label="Ubicación" checked={b.blocks.ubicacion} onChange={(v) => up({ blocks: { ...b.blocks, ubicacion: v } })} />
        <Toggle label="Instagram" checked={b.blocks.redes} onChange={(v) => up({ blocks: { ...b.blocks, redes: v } })} />
      </section>

      <section className="space-y-3">
        <h2 className="titulo-seccion">Fechas especiales</h2>
        <Toggle
          label="Guardar fechas de tus clientes"
          hint="El cumpleaños de su mamá, su aniversario. Tú ves cuáles se acercan."
          checked={!!b.blocks.fechas}
          onChange={(v) => up({ blocks: { ...b.blocks, fechas: v } })}
        />
        {b.blocks.fechas ? (
          <p className="text-sm text-tinta-2">
            Tus clientes guardan sus fechas desde su tarjeta, y tú también puedes capturarlas en el mostrador. En
            Hoy te aparecen las de los próximos 15 días, con un botón para avisarle a cada quien. De la otra
            persona solo se guarda cómo le dice tu cliente y el día: nunca su teléfono ni su nombre completo.
          </p>
        ) : (
          <p className="text-sm text-tinta-2">
            Sirve sobre todo en florerías, pastelerías, joyerías y regalos: el negocio no vive del cumpleaños del
            cliente, sino del de la gente a la que le regala.
          </p>
        )}
      </section>
    </div>
  );
}

export function Option({
  icon, title, hint, selected, onClick, disabled,
}: { icon: React.ReactNode; title: string; hint: string; selected?: boolean; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={`opcion text-left p-4 flex flex-col gap-2 min-h-[110px] ${
        selected ? "elegida" : ""
      } disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <span className="text-tinta">{icon}</span>
      <span className="font-semibold leading-tight">{title}</span>
      <span className="text-sm text-tinta-2">{hint}</span>
    </button>
  );
}

export function ServicesEditor({ items, onChange, giro }: { items: Business["services"]; onChange: (s: Business["services"]) => void; giro: Giro }) {
  const upd = (id: string, patch: Partial<Business["services"][number]>) => onChange(items.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  return (
    <div className="space-y-2">
      {items.map((s) => (
        <div key={s.id} className="tarjeta p-3 grid grid-cols-[1fr_auto] gap-2">
          <input
            value={s.name}
            onChange={(e) => upd(s.id, { name: e.target.value })}
            placeholder="Nombre"
            aria-label="Nombre del servicio"
            className="h-11 rounded-xl border border-borde px-3 min-w-0"
          />
          <button onClick={() => onChange(items.filter((x) => x.id !== s.id))} className="size-11 grid place-items-center text-tinta-2" aria-label={`Quitar ${s.name}`}>
            <IconTrash size={20} />
          </button>
          <div className="col-span-2 grid grid-cols-[120px_1fr] gap-2">
            <div className="flex items-center h-11 rounded-xl border border-borde px-3">
              <span className="text-tinta-2 mr-1">$</span>
              <input
                value={s.price ?? ""}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^\d]/g, "");
                  upd(s.id, { price: v ? Number(v) : undefined });
                }}
                inputMode="numeric"
                placeholder="Precio"
                aria-label="Precio"
                className="w-full bg-transparent outline-none tabular min-w-0"
              />
            </div>
            <input
              value={s.note ?? ""}
              onChange={(e) => upd(s.id, { note: e.target.value || undefined })}
              placeholder={giro === "gimnasio" ? "Días y horas" : "Duración o nota"}
              aria-label="Nota"
              className="h-11 rounded-xl border border-borde px-3 min-w-0"
            />
          </div>
        </div>
      ))}
      <button
        onClick={() => onChange([...items, { id: newId("s"), name: "" }])}
        className="h-12 w-full rounded-[var(--r-tarjeta)] border-2 border-dashed border-borde text-tinta-2 font-semibold flex items-center justify-center gap-2 transition-colors hover:border-tinta-3 hover:text-tinta"
      >
        <IconPlus size={18} /> Agregar {giro === "gimnasio" ? "clase" : "servicio"}
      </button>
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 tarjeta p-4 cursor-pointer">
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-tinta-2">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-7 accent-[var(--noche)] shrink-0" />
    </label>
  );
}

export function StepWifi({ b, up }: StepProps) {
  const on = b.blocks.wifi;
  return (
    <div className="space-y-5 max-w-xl">
      <Toggle
        label="Ofrecer Wi-Fi a los clientes"
        hint="Se conectan con un toque desde su página."
        checked={on}
        onChange={(v) => up({ blocks: { ...b.blocks, wifi: v }, wifi: v ? b.wifi ?? { ssid: "", password: "" } : b.wifi })}
      />
      {on && (
        <>
          <Field label="Nombre de la red" htmlFor="f-ssid">
            <input
              id="f-ssid"
              value={b.wifi?.ssid ?? ""}
              onChange={(e) => up({ wifi: { ssid: e.target.value, password: b.wifi?.password ?? "" } })}
              placeholder="MiNegocio_Clientes"
              className="input"
            />
          </Field>
          <Field label="Contraseña" hint="Recomendado: una red solo para clientes." htmlFor="f-pass">
            <input
              id="f-pass"
              value={b.wifi?.password ?? ""}
              onChange={(e) => up({ wifi: { ssid: b.wifi?.ssid ?? "", password: e.target.value } })}
              className="input"
              autoComplete="off"
            />
          </Field>
        </>
      )}
    </div>
  );
}

export function PackagesEditor({ b, up }: StepProps) {
  const set = (packages: Business["packages"]) => up({ packages });
  const upd = (id: string, patch: Partial<Business["packages"][number]>) => set(b.packages.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const num = (v: string) => Number(v.replace(/\D/g, "")) || 0;
  return (
    <div className="space-y-2">
      {b.packages.map((p) => (
        <div key={p.id} className="tarjeta p-3 grid grid-cols-3 gap-2">
          <input
            value={p.name}
            onChange={(e) => upd(p.id, { name: e.target.value })}
            aria-label="Nombre del paquete"
            className="col-span-2 h-11 rounded-xl border border-borde px-3 min-w-0"
          />
          <button onClick={() => set(b.packages.filter((x) => x.id !== p.id))} className="h-11 grid place-items-center text-tinta-2 justify-self-end px-2" aria-label="Quitar paquete">
            <IconTrash size={20} />
          </button>
          <label className="text-xs text-tinta-2">
            Sesiones
            <input value={p.sessions} onChange={(e) => upd(p.id, { sessions: Math.max(1, num(e.target.value)) })} inputMode="numeric" className="mt-1 w-full h-11 rounded-xl border border-borde bg-superficie px-3 text-base text-tinta tabular" />
          </label>
          <label className="text-xs text-tinta-2">
            Precio
            <input value={p.price} onChange={(e) => upd(p.id, { price: num(e.target.value) })} inputMode="numeric" className="mt-1 w-full h-11 rounded-xl border border-borde bg-superficie px-3 text-base text-tinta tabular" />
          </label>
          <label className="text-xs text-tinta-2">
            Vigencia (días)
            <input value={p.validDays} onChange={(e) => upd(p.id, { validDays: Math.max(1, num(e.target.value)) })} inputMode="numeric" className="mt-1 w-full h-11 rounded-xl border border-borde bg-superficie px-3 text-base text-tinta tabular" />
          </label>
        </div>
      ))}
      <button
        onClick={() => set([...b.packages, { id: newId("pk"), name: "Nuevo paquete", sessions: 5, price: 1000, validDays: 90 }])}
        className="h-12 w-full rounded-[var(--r-tarjeta)] border-2 border-dashed border-borde text-tinta-2 font-semibold flex items-center justify-center gap-2 transition-colors hover:border-tinta-3 hover:text-tinta"
      >
        <IconPlus size={18} /> Agregar paquete
      </button>
    </div>
  );
}


// ---------- Números editables (aceptan decimales sin pelear con el cursor) ----------

export function NumField({
  id,
  value,
  onChange,
  decimals,
  prefix,
  suffix,
  min = 0,
  className = "",
  ariaLabel,
}: {
  id?: string;
  value: number;
  onChange: (n: number) => void;
  decimals?: boolean;
  prefix?: string;
  suffix?: string;
  min?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(String(value));
  const [lastValue, setLastValue] = useState(value);
  // Si el valor cambia desde fuera (otra mecánica, plantilla), refleja el nuevo.
  if (value !== lastValue) {
    setLastValue(value);
    if (Number(text.replace(",", ".")) !== value) setText(String(value));
  }
  return (
    <div className={`flex items-center input min-w-0 ${className}`}>
      {prefix && <span className="text-tinta-2 mr-1.5 shrink-0">{prefix}</span>}
      <input
        id={id}
        aria-label={ariaLabel}
        value={text}
        inputMode={decimals ? "decimal" : "numeric"}
        onChange={(e) => {
          const raw = decimals ? e.target.value.replace(/[^\d.,]/g, "") : e.target.value.replace(/\D/g, "");
          setText(raw);
          const n = Number(raw.replace(",", "."));
          if (raw !== "" && !Number.isNaN(n)) {
            const v = Math.max(min, n);
            setLastValue(v);
            onChange(v);
          }
        }}
        onBlur={() => {
          if (text === "" || Number.isNaN(Number(text.replace(",", ".")))) setText(String(value));
        }}
        className="flex-1 bg-transparent outline-none tabular min-w-0"
      />
      {suffix && <span className="text-tinta-2 ml-1.5 shrink-0">{suffix}</span>}
    </div>
  );
}

// ---------- Programa de lealtad ----------

const MECANICAS: { id: Mecanica; hint: string }[] = [
  { id: "sellos", hint: "Cada visita suma 1; al completar la meta, premio." },
  { id: "puntos", hint: "Gana puntos según lo que gasta; premio fijo o descuento en pesos." },
  { id: "cashback", hint: "Un porcentaje de cada compra se guarda como saldo en pesos." },
  { id: "paquetes", hint: "Sesiones prepagadas con saldo y vencimiento, más sellos por visita." },
];

/** La tarjeta nace con sellos puestos.
 *
 *  Cuesta más empezar de cero que seguir: una tarjeta que nace en 2 de 12 se
 *  siente empezada. El tope es un sello menos que la meta —con el regalo igual
 *  a la meta, el cliente se inscribiría con el premio ya ganado— y abajo se
 *  dice en voz alta lo que el número hace, con los valores de verdad. */
function SellosDeRegalo({ L, setL }: { L: LoyaltyConfig; setL: (p: Partial<LoyaltyConfig>) => void }) {
  const puesto = sellosDeBienvenida(L);
  const tope = Math.max(0, L.goal - 1);
  // Las opciones de siempre, más la que ya tenga si alguien puso una mayor.
  const opciones = Array.from(new Set([0, 1, 2, 3].filter((n) => n <= tope).concat(puesto))).sort((a, b) => a - b);
  const unidad = (n: number) => (n === 1 ? L.unidad : unidadPlural(L.unidad));

  return (
    <div>
      <div className="font-semibold">Sellos de regalo al inscribirse</div>
      <p className="text-sm text-tinta-2 mb-3">
        Opcional. La tarjeta nace con unos cuantos puestos: cuesta más empezar de cero que seguir.
      </p>
      <div className="flex flex-wrap gap-2">
        {opciones.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setL({ sellosBienvenida: n })}
            aria-pressed={puesto === n}
            className={`h-11 px-4 rounded-full border font-semibold ${
              puesto === n ? "border-noche bg-noche text-white" : "border-borde text-tinta hover:bg-superficie-2"
            }`}
          >
            {n === 0 ? "Ninguno" : `${n} ${unidad(n)}`}
          </button>
        ))}
      </div>
      <p className="text-tinta-2 text-sm mt-2.5">
        {puesto === 0 ? (
          <>Cada tarjeta nueva empieza en 0 de {L.goal}.</>
        ) : (
          <>
            Cada tarjeta nueva nace con{" "}
            <b>
              {puesto} de {L.goal}
            </b>
            , así que le faltar{L.goal - puesto === 1 ? "á" : "án"} {L.goal - puesto} {unidad(L.goal - puesto)} para{" "}
            {L.reward.trim() ? <>«{L.reward.trim()}»</> : "el premio"}.{" "}
            <b className="text-tinta">A quien ya está inscrito no le cambia nada</b>, y el regalo no cuenta como visita
            en tus reportes.
          </>
        )}
      </p>
    </div>
  );
}

/** Premios antes de la meta: "a la 3, un descuento; a la 5, un pan". No gastan
 *  sellos, así que el cliente sigue avanzando hacia el premio grande. */
function PremiosEnElCamino({ L, setL }: { L: LoyaltyConfig; setL: (p: Partial<LoyaltyConfig>) => void }) {
  const premios = L.premios ?? [];
  const cambiar = (i: number, patch: Partial<{ en: number; que: string }>) =>
    setL({ premios: premios.map((p, j) => (j === i ? { ...p, ...patch } : p)) });

  // La siguiente visita libre, para que el premio nuevo no choque con otro.
  const siguienteLibre = () => {
    for (let n = 2; n < L.goal; n++) if (!premios.some((p) => p.en === n)) return n;
    return 2;
  };

  return (
    <div>
      <div className="font-semibold">Premios en el camino</div>
      <p className="text-sm text-tinta-2 mb-3">
        Opcional. Algo chico antes de la meta, para que no se le haga larga. No le gasta{" "}
        {unidadPlural(L.unidad)}: su tarjeta sigue avanzando igual.
      </p>

      {premios.length > 0 && (
        <ul className="space-y-2 mb-3">
          {premios.map((p, i) => (
            <li key={i} className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
              <span className="flex items-center gap-1.5 text-sm text-tinta-2 whitespace-nowrap">
                A la
                <NumField
                  ariaLabel={`Visita del premio ${i + 1}`}
                  value={p.en}
                  min={1}
                  onChange={(n) => cambiar(i, { en: Math.min(Math.max(1, Math.round(n)), L.goal - 1) })}
                />
              </span>
              <input
                value={p.que}
                onChange={(e) => cambiar(i, { que: e.target.value })}
                placeholder="20% de descuento"
                aria-label={`Qué se gana en el premio ${i + 1}`}
                className="input"
              />
              <button
                onClick={() => setL({ premios: premios.filter((_, j) => j !== i) })}
                className="h-11 px-3 text-sm font-semibold underline text-tinta-2"
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}

      {premios.length < 4 && L.goal > 2 && (
        <button
          onClick={() => setL({ premios: [...premios, { en: siguienteLibre(), que: "" }] })}
          className="boton boton-suave h-11 px-4 text-sm"
        >
          + Agregar un premio en el camino
        </button>
      )}
      {premios.some((p) => p.en >= L.goal) && (
        <p className="text-alerta text-sm mt-2">
          Un premio del camino tiene que caer antes de la meta ({L.goal}); los que no, no se muestran.
        </p>
      )}
    </div>
  );
}

export function LoyaltyEditor({ b, up, errors = {}, suggested, expiryImpact }: StepProps & { suggested?: Mecanica; expiryImpact?: number }) {
  const L = b.loyalty;
  const setL = (p: Partial<LoyaltyConfig>) => up({ loyalty: { ...L, ...p } });
  const [ejemplo, setEjemplo] = useState(250);

  const setMec = (m: Mecanica) => {
    const patch: Partial<LoyaltyConfig> = { mecanica: m };
    if ((m === "sellos" || m === "paquetes") && (L.unidad === "punto" || L.goal > 30)) Object.assign(patch, { unidad: "sello", goal: 8 });
    if (m === "puntos" && L.goal < 30) Object.assign(patch, { goal: 300 });
    up({
      loyalty: { ...L, ...patch },
      packages: m === "paquetes" && b.packages.length === 0 ? [{ id: newId("pk"), name: "5 sesiones", sessions: 5, price: 1000, validDays: 90 }] : b.packages,
    });
  };

  const earn = earnFor(L, ejemplo);
  const valorPesos =
    L.mecanica === "cashback" ? earn : L.mecanica === "puntos" && L.canje === "descuento" ? earn * L.valorPuntoCentavos : 0;
  const pctReal = ejemplo > 0 && valorPesos > 0 ? ((valorPesos / 100 / ejemplo) * 100).toFixed(1) : null;

  return (
    <div className="space-y-8 max-w-xl">
      <section>
        <h2 className="titulo-seccion mb-3">¿Cómo gana el cliente?</h2>
        <div className="space-y-2">
          {MECANICAS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMec(m.id)}
              aria-pressed={L.mecanica === m.id}
              className={`opcion w-full text-left p-4 flex items-center gap-3 ${L.mecanica === m.id ? "elegida" : ""}`}
            >
              <span className={`size-6 rounded-full border-2 grid place-items-center shrink-0 ${L.mecanica === m.id ? "border-noche bg-noche text-white" : "border-borde"}`}>
                {L.mecanica === m.id && <IconCheck size={14} />}
              </span>
              <span className="flex-1">
                <span className="font-semibold">{MECANICA_LABEL[m.id]}</span>
                {suggested === m.id && <span className="ml-2 text-xs font-semibold bg-ambar-soft rounded-full px-2 py-0.5">Sugerida para el giro</span>}
                <span className="block text-sm text-tinta-2">{m.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {(L.mecanica === "sellos" || L.mecanica === "paquetes") && (
        <section className="grid sm:grid-cols-2 gap-5">
          <Field label={`${unidadPlural(L.unidad).replace(/^./, (c) => c.toUpperCase())} para el premio`} error={errors.goal} htmlFor="f-goal">
            <NumField id="f-goal" value={L.goal} min={2} onChange={(n) => setL({ goal: Math.round(n) })} />
            {/* La meta es "cuántas paga", no "en cuál se la regalan", y eso se
                entiende al revés con una facilidad pasmosa: la última casilla
                lleva el dibujo del premio, así que parece que esa es la
                gratis. Lo de abajo dice en voz alta lo que el número hace,
                con los valores de verdad, en el momento de escribirlo. */}
            <p className="text-tinta-2 text-sm mt-1.5">
              Paga <b>{L.goal}</b> y el premio cae en <b>{L.goal + 1}</b>
              {L.reward.trim() ? <>: «{L.reward.trim()}»</> : null}.
              {L.goal > 2 && (
                <>
                  {" "}
                  ¿Lo quieres en {L.goal}? Pon la meta en <b>{L.goal - 1}</b>.
                </>
              )}
            </p>
          </Field>
          <Field label="Cada visita suma 1…" hint="Cómo se llama en la tarjeta: sello, corte, lavado…" error={errors.unidad} htmlFor="f-uni">
            <input
              id="f-uni"
              value={L.unidad}
              onChange={(e) => setL({ unidad: e.target.value.toLowerCase().replace(/^\s+/, "") })}
              onBlur={() => setL({ unidad: L.unidad.trim() })}
              placeholder="sello"
              className="input"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Premio" error={errors.reward} htmlFor="f-rew">
              <input id="f-rew" value={L.reward} onChange={(e) => setL({ reward: e.target.value })} className="input" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <PremiosEnElCamino L={L} setL={setL} />
          </div>
          <div className="sm:col-span-2">
            <SellosDeRegalo L={L} setL={setL} />
          </div>
        </section>
      )}

      {L.mecanica === "puntos" && (
        <section className="space-y-5">
          <div>
            <div className="font-semibold mb-1.5">Cuántos puntos gana</div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <NumField ariaLabel="Puntos que gana" value={L.puntosPorBloque} min={1} onChange={(n) => setL({ puntosPorBloque: Math.round(n) || 1 })} suffix="puntos" />
              <span className="text-tinta-2 text-sm">por cada</span>
              <NumField ariaLabel="Pesos gastados" value={L.pesosPorBloque} min={1} decimals onChange={(n) => setL({ pesosPorBloque: n || 1 })} prefix="$" />
            </div>
            <p className="text-sm text-tinta-2 mt-1.5">Se redondea hacia abajo: con 1 por cada $10, una compra de $95 da 9 puntos.</p>
          </div>

          <div>
            <div className="font-semibold mb-1.5">¿Para qué sirven los puntos?</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {(["premio", "descuento"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setL({ canje: c })}
                  aria-pressed={L.canje === c}
                  className={`opcion text-left p-4 ${L.canje === c ? "elegida" : ""}`}
                >
                  <span className="font-semibold block">{c === "premio" ? "Premio al llegar a una meta" : "Descuento en pesos"}</span>
                  <span className="text-sm text-tinta-2">{c === "premio" ? "Ej. 300 puntos = postre gratis" : "Ej. cada punto vale 50 centavos"}</span>
                </button>
              ))}
            </div>
          </div>

          {L.canje === "premio" ? (
            <div className="grid sm:grid-cols-2 gap-5">
              <Field label="Puntos para el premio" error={errors.goal} htmlFor="f-goalp">
                <NumField id="f-goalp" value={L.goal} min={1} onChange={(n) => setL({ goal: Math.round(n) })} />
              </Field>
              <Field label="Premio" error={errors.reward} htmlFor="f-rewp">
                <input id="f-rewp" value={L.reward} onChange={(e) => setL({ reward: e.target.value })} className="input" />
              </Field>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-5">
              <Field label="Cada punto vale" hint={`= ${mxnC(L.valorPuntoCentavos)} por punto`} htmlFor="f-val">
                <NumField id="f-val" value={L.valorPuntoCentavos} min={1} onChange={(n) => setL({ valorPuntoCentavos: Math.round(n) || 1 })} suffix="centavos" />
              </Field>
              <Field label="Mínimo para usarlos" hint={`= ${mxnC(L.minPuntosCanje * L.valorPuntoCentavos)} de descuento`} htmlFor="f-minp">
                <NumField id="f-minp" value={L.minPuntosCanje} min={1} onChange={(n) => setL({ minPuntosCanje: Math.round(n) || 1 })} suffix="puntos" />
              </Field>
            </div>
          )}
        </section>
      )}

      {L.mecanica === "cashback" && (
        <section className="grid sm:grid-cols-2 gap-5">
          <Field label="Porcentaje que regresa" hint="Se guarda como saldo en pesos." htmlFor="f-pct">
            <NumField id="f-pct" value={L.cashbackPct} decimals min={0.1} onChange={(n) => setL({ cashbackPct: Math.min(100, n) })} suffix="%" />
          </Field>
          <Field label="Saldo mínimo para usarlo" hint="0 = lo puede usar desde el primer peso." htmlFor="f-mins">
            <NumField id="f-mins" value={L.minSaldoUsoCentavos / 100} decimals prefix="$" onChange={(n) => setL({ minSaldoUsoCentavos: Math.round(n * 100) })} />
          </Field>
        </section>
      )}

      {L.mecanica === "paquetes" && (
        <section>
          <h2 className="titulo-seccion mb-1">Paquetes</h2>
          <p className="text-tinta-2 text-sm mb-3">Se descuenta una sesión en cada visita y avisa cuando quedan 2 o está por vencer.</p>
          <PackagesEditor b={b} up={up} />
        </section>
      )}

      <ExpiryEditor b={b} up={up} impact={expiryImpact} />

      {/* Simulador: así se ve en una compra real */}
      {(L.mecanica === "puntos" || L.mecanica === "cashback") && (
        <section className="realce-azul luz-cabecera grano relative overflow-hidden rounded-[var(--r-bloque)] p-5 shadow-[var(--sombra-3)]">
          <div className="text-sm text-white/70 font-semibold">Pruébalo con una compra</div>
          <div className="mt-3 flex items-center gap-3 flex-wrap">
            <div className="w-40 min-w-0">
              <NumField ariaLabel="Compra de ejemplo" value={ejemplo} decimals prefix="$" onChange={setEjemplo} />
            </div>
            <span className="text-lg">
              → <b>{earnLabel(L, earn)}</b>
              {L.mecanica === "puntos" && L.canje === "descuento" && <> = {mxnC(valorPesos)}</>}
            </span>
          </div>
          <p className="text-sm text-white/70 mt-3">
            {pctReal
              ? `Le regresas el ${pctReal}% de lo que gasta.`
              : L.mecanica === "puntos" && L.canje === "premio"
                ? `Necesita gastar unos ${mxnC(Math.ceil(L.goal / Math.max(1, L.puntosPorBloque)) * L.pesosPorBloque * 100)} para ${L.reward}.`
                : ""}
          </p>
        </section>
      )}
    </div>
  );
}

// ---------- Vencimiento ----------

function ExpiryEditor({ b, up, impact }: StepProps & { impact?: number }) {
  const L = b.loyalty;
  const V = L.vence;
  const setV = (p: Partial<typeof V>) => up({ loyalty: { ...L, vence: { ...V, ...p } } });
  const que = L.mecanica === "cashback" ? "el saldo" : L.mecanica === "puntos" ? "los puntos" : `los ${unidadPlural(L.unidad)}`;
  return (
    <section className="space-y-4">
      <h2 className="titulo-seccion">Vencimiento</h2>
      <Toggle
        label={`Que ${que} venzan`}
        hint="Motiva a regresar y evita saldos viejos acumulados. Los paquetes tienen su propia vigencia."
        checked={V.activo}
        onChange={(v) => setV({ activo: v })}
      />
      {V.activo && (
        <>
          <div className="grid sm:grid-cols-2 gap-2">
            {(
              [
                ["inactividad", "Si no viene en un tiempo", "Todo vence si pasa ese tiempo sin visitas. Cada visita lo renueva."],
                ["por-ganancia", "Un tiempo después de ganarlo", "Cada compra vence por separado, aunque siga viniendo."],
              ] as const
            ).map(([id, title, hint]) => (
              <button
                key={id}
                type="button"
                onClick={() => setV({ modo: id })}
                aria-pressed={V.modo === id}
                className={`opcion text-left p-4 ${V.modo === id ? "elegida" : ""}`}
              >
                <span className="font-semibold block">{title}</span>
                <span className="text-sm text-tinta-2">{hint}</span>
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-5">
            <Field label={V.modo === "inactividad" ? "Vence si no viene en" : "Vence después de"} htmlFor="v-dias">
              <NumField id="v-dias" value={V.dias} min={1} suffix="días" onChange={(n) => setV({ dias: Math.round(n) || 1 })} />
            </Field>
            <Field label="Avisarte con" hint="Aparecen en Hoy para escribirles a tiempo." htmlFor="v-aviso">
              <NumField id="v-aviso" value={V.avisoDias} min={1} suffix="días antes" onChange={(n) => setV({ avisoDias: Math.round(n) || 1 })} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            {[30, 60, 90, 180, 365].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setV({ dias: d })}
                aria-pressed={V.dias === d}
                className="pastilla h-9 px-3.5 text-sm"
              >
                {d === 365 ? "1 año" : `${d} días`}
              </button>
            ))}
          </div>
          <p className="tarjeta-honda text-sm p-3.5">
            Así lo verá el cliente: <b>{expiryRuleText(L)}</b>
          </p>
          {!!impact && impact > 0 && (
            <p className="nota nota-alerta text-sm p-3.5 font-semibold">
              Al guardar, a {impact} {impact === 1 ? "cliente se le vence" : "clientes se les vence"} su saldo hoy mismo porque ya
              pasaron el plazo. Si no quieres eso, alarga los días antes de guardar.
            </p>
          )}
        </>
      )}
    </section>
  );
}

// ---------- Reglas contra trampas ----------

export function RulesEditor({ b, up }: StepProps) {
  const R = b.rules;
  const setR = (p: Partial<AntiFraudRules>) => up({ rules: { ...R, ...p } });
  const L = b.loyalty;
  const gananciaUnidad = L.mecanica === "cashback" ? "$ de saldo" : "puntos";
  return (
    <div className="space-y-6 max-w-xl">
      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="Visitas que suman por día" hint="Por cliente. Lo normal es 1." htmlFor="r-dia">
          <NumField id="r-dia" value={R.maxVisitasDia} min={1} onChange={(n) => setR({ maxVisitasDia: Math.round(n) || 1 })} />
        </Field>
        <Field label="Compra mínima para sumar" hint="0 = sin mínimo. Si hay mínimo, se pide el monto." htmlFor="r-min">
          <NumField id="r-min" value={R.montoMinimo} decimals prefix="$" onChange={(n) => setR({ montoMinimo: n })} />
        </Field>
        <Field label="Monto máximo por visita" hint="0 = sin tope. Arriba de esto se bloquea y se revisa." htmlFor="r-max">
          <NumField id="r-max" value={R.montoMaximo} decimals prefix="$" onChange={(n) => setR({ montoMaximo: n })} />
        </Field>
        {(L.mecanica === "puntos" || L.mecanica === "cashback") && (
          <Field label="Lo máximo que gana por visita" hint={`0 = sin tope. En ${gananciaUnidad}.`} htmlFor="r-tope">
            {L.mecanica === "cashback" ? (
              <NumField id="r-tope" value={R.topeGananciaVisita / 100} decimals prefix="$" onChange={(n) => setR({ topeGananciaVisita: Math.round(n * 100) })} />
            ) : (
              <NumField id="r-tope" value={R.topeGananciaVisita} suffix="puntos" onChange={(n) => setR({ topeGananciaVisita: Math.round(n) })} />
            )}
          </Field>
        )}
      </div>

      <div>
        <div className="font-semibold mb-1.5">Número de ticket</div>
        <div className="flex gap-2 flex-wrap">
          {(["no", "opcional", "obligatorio"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setR({ ticket: t })}
              aria-pressed={R.ticket === t}
              className="pastilla h-11 px-5 capitalize"
            >
              {t === "no" ? "No pedir" : t}
            </button>
          ))}
        </div>
        <p className="text-sm text-tinta-2 mt-1.5">Obligatorio evita que se sume sin compra real.</p>
      </div>
      {R.ticket !== "no" && (
        <Toggle label="No aceptar el mismo ticket dos veces" checked={R.ticketUnico} onChange={(v) => setR({ ticketUnico: v })} />
      )}


      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="Tiempo para deshacer" hint="Para corregir errores; queda en el historial." htmlFor="r-undo">
          <NumField id="r-undo" value={R.deshacerMinutos} suffix="minutos" onChange={(n) => setR({ deshacerMinutos: Math.round(n) })} />
        </Field>
        <Field label="Alerta por empleado" hint="Avisa si alguien registra más de esto contra su promedio diario." htmlFor="r-alert">
          <NumField id="r-alert" value={R.alertaFactor} decimals min={1.5} prefix="×" onChange={(n) => setR({ alertaFactor: n })} />
        </Field>
      </div>

      <div className="space-y-2">
        <Toggle
          label="Pedir el PIN del empleado"
          hint="Lo escribe una vez al empezar su turno."
          checked={R.pinObligatorio}
          onChange={(v) => setR({ pinObligatorio: v })}
        />
        {!R.pinObligatorio && (
          <p className="nota nota-alerta text-sm p-3.5">
            Sin PIN, quien tenga abierto el panel en el celular del negocio puede sellar a nombre de cualquier
            empleado. Se sigue guardando quién atendió, así que el reporte por persona y la alerta por empleado
            no cambian.
          </p>
        )}
      </div>
    </div>
  );
}

// ---------- Mensajes ----------

const MSG_FIELDS: { key: keyof MessageTemplates; label: string }[] = [
  { key: "teExtranamos", label: "Te echamos de menos" },
  { key: "cercaPremio", label: "Cerca del premio" },
  { key: "cumpleanos", label: "Cumpleaños" },
  { key: "bienvenida", label: "Bienvenida" },
  { key: "paqueteBajo", label: "Paquete por terminarse" },
  { key: "paqueteVence", label: "Paquete por vencer" },
  { key: "saldoVence", label: "Saldo por vencer" },
];

export function MessagesEditor({ b, up }: StepProps) {
  const [sel, setSel] = useState<keyof MessageTemplates>("teExtranamos");
  const t = GIROS[b.giro];
  const sample = fillTemplate(b.messages[sel], {
    nombre: "Ana",
    negocio: b.name || "tu negocio",
    premio: b.loyalty.reward,
    faltan: "faltan 2",
    saldo: sel.startsWith("paquete")
      ? "2 sesiones"
      : sel === "saldoVence"
        ? earnLabel(b.loyalty, b.loyalty.mecanica === "cashback" ? 4550 : 40)
        : balanceText(b, { stamps: 3, saldoCentavos: 4550 }),
    dias: 5,
  });
  const cerca = (b.textoCerca ?? "").trim();
  const recado = (b.avisoFijo ?? "").trim();
  return (
    <div className="space-y-6 max-w-xl">
      {/* Los dos textos de la tarjeta guardada. El de arriba lo dispara la
          ubicación y el de abajo solo se lee: ninguno gasta avisos del mes. */}
      <section className="tarjeta p-4 space-y-5">
        <div>
          <div className="font-semibold">En la tarjeta de la cartera</div>
          <p className="text-sm text-tinta-2 mt-0.5">
            Esto no son avisos: no suenan solos ni gastan los seis del mes. Se quedan puestos hasta que los cambies.
          </p>
        </div>

        <Field
          label="Al pasar cerca del local"
          hint={
            b.coords
              ? "Lo que se lee en la pantalla de bloqueo cuando el cliente pasa a menos de 150 metros. Si lo dejas vacío se usa la promo que tengas puesta, y si no hay, “Tu tarjeta de " +
                (b.name || "tu negocio") +
                "”. En Android el texto lo pone Google y no se puede cambiar."
              : "Para que esto funcione falta poner la ubicación del local, en Ajustes → Negocio."
          }
          htmlFor="m-cerca"
        >
          <input
            id="m-cerca"
            className="input w-full"
            maxLength={120}
            value={b.textoCerca ?? ""}
            onChange={(e) => up({ textoCerca: e.target.value })}
            placeholder={`Pasa por tu café, ya casi completas tu tarjeta`}
          />
          <span className="text-sm text-tinta-2">{120 - cerca.length} letras disponibles</span>
        </Field>

        <Field
          label="Recado de siempre"
          hint="Se queda escrito en la tarjeta, junto a la recompensa. Para lo que no cambia: el horario, la promo de siempre, el teléfono. Déjalo vacío si no quieres ninguno."
          htmlFor="m-recado"
        >
          <input
            id="m-recado"
            className="input w-full"
            maxLength={60}
            value={b.avisoFijo ?? ""}
            onChange={(e) => up({ avisoFijo: e.target.value })}
            placeholder="Lun a sáb 9 a 7 · Cita por WhatsApp"
          />
          <span className="text-sm text-tinta-2">{60 - recado.length} letras disponibles · corto, para que quepa</span>
        </Field>
      </section>

      <Field
        label="Avisar “te echamos de menos” si no viene en"
        hint={`Punto de partida para ${t.label.toLowerCase()}: ${t.missLabel}. Con más visitas se usa la frecuencia real de cada cliente.`}
        htmlFor="m-miss"
      >
        <NumField id="m-miss" className="max-w-48" value={b.missDays} min={1} suffix="días" onChange={(n) => up({ missDays: Math.round(n) || 1 })} />
      </Field>

      <div>
        <div className="font-semibold mb-2">Tono</div>
        <div className="flex gap-2 flex-wrap">
          {(["cercano", "formal", "divertido"] as Tono[]).map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => up({ tono: x, messages: { ...messagesFor(t, x), teExtranamos: b.messages.teExtranamos } })}
              aria-pressed={b.tono === x}
              className="pastilla h-11 px-5 capitalize"
            >
              {x}
            </button>
          ))}
        </div>
        <p className="text-sm text-tinta-2 mt-1.5">Cambiar el tono reescribe los mensajes, menos “te echamos de menos”, que es el del giro.</p>
      </div>

      <div>
        <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1">
          {MSG_FIELDS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setSel(f.key)}
              aria-pressed={sel === f.key}
              className="pastilla h-9 px-3.5 text-sm"
            >
              {f.label}
            </button>
          ))}
        </div>
        <textarea
          id="m-text"
          aria-label="Texto del mensaje"
          rows={3}
          value={b.messages[sel]}
          onChange={(e) => up({ messages: { ...b.messages, [sel]: e.target.value } })}
          className="input mt-3 resize-none"
        />
        <p className="text-sm text-tinta-2 mt-1.5">Variables: {"{nombre} {negocio} {saldo} {premio} {faltan} {dias}"}</p>
        <div className="mt-3 rounded-2xl bg-[#dcf8c6] text-[#111] p-3 text-[15px] max-w-sm ml-auto shadow-sm">{sample}</div>
      </div>
    </div>
  );
}

// ---------- Personal ----------

export function StaffEditor({ b, up }: StepProps) {
  const [name, setName] = useState("");
  const add = () => {
    const n = name.trim();
    if (!n || b.staff.includes(n)) return;
    up({ staff: [...b.staff, n] });
    setName("");
  };
  return (
    <div className="space-y-4 max-w-xl">
      <p className="text-tinta-2 text-[15px]">Cada sello, canje o descuento queda registrado con quién lo hizo.</p>
      <ul className="tarjeta divide-y divide-borde">
        {b.staff.map((s) => (
          <li key={s} className="flex items-center gap-3 px-4 h-14">
            <span className="flex-1 font-semibold">{s}</span>
            <button
              type="button"
              disabled={b.staff.length <= 1}
              onClick={() => up({ staff: b.staff.filter((x) => x !== s) })}
              className="size-11 grid place-items-center text-tinta-2 disabled:opacity-30"
              aria-label={`Quitar a ${s}`}
            >
              <IconTrash size={20} />
            </button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="flex gap-2"
      >
        <input id="st-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" className="input" aria-label="Nombre del empleado" />
        <button type="submit" className="boton boton-principal h-14 px-5 shrink-0">
          Agregar
        </button>
      </form>
    </div>
  );
}
