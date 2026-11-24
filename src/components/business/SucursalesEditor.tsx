"use client";

// Las sucursales de un negocio, y cómo trabajan entre ellas.
//
// La decisión que importa no es cuántos locales hay: es si comparten tarjeta.
// Por eso al agregar la primera se pregunta eso y nada más, con las dos
// consecuencias escritas. Lo demás —nombre, dirección, mapa— se contesta solo.
//
// Las dos reglas de abajo existen porque no hay una respuesta buena para
// todos: una cadena propia y una franquicia con dueños distintos quieren lo
// contrario, y las dos tienen razón.

import { useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import type { Business, Sucursal } from "@/lib/types";
import { Sheet } from "@/components/ui/Sheet";
import { IconPlus, IconTrash } from "@/components/ui/icons";

export function SucursalesEditor({ b, up }: { b: Business; up: (p: Partial<Business>) => void }) {
  const { db, guardarSucursal, cerrarSucursal, asignarPersonal } = useStore();
  // Las sucursales y el personal viven en sus propias tablas y se guardan al
  // momento; las dos reglas son del negocio y viajan en el borrador, con el
  // botón de guardar de la pantalla.
  const sucursales = (db.business.sucursales ?? []).filter((s) => s.activa);
  const personal = db.business.staffMembers ?? [];
  const regla = b.sucursal ?? { sellar: "todas" as const, cliente: "ambas" as const };

  const [abierta, setAbierta] = useState<Sucursal | "nueva" | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState("");

  const ponRegla = (p: Partial<NonNullable<Business["sucursal"]>>) =>
    up({ sucursal: { ...regla, ...p } });

  const abrir = (x: Sucursal | "nueva") => {
    setVuelta((v) => v + 1);
    setAbierta(x);
  };

  return (
    <div className="space-y-6 max-w-xl">
      <section>
        <h2 className="font-semibold mb-1">Tus locales</h2>
        <p className="text-pizarra text-sm mb-3">
          {sucursales.length === 0
            ? "Hoy tienes un solo local, y así está bien. Agrega sucursales solo si de verdad son varios puntos de venta."
            : "La tarjeta es una sola: tus clientes juntan en cualquiera y canjean en cualquiera."}
        </p>

        {sucursales.length > 0 && (
          <ul className="rounded-2xl bg-white border border-linea divide-y divide-linea mb-3">
            {sucursales.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <button type="button" onClick={() => abrir(s)} className="flex-1 min-w-0 text-left">
                  <span className="font-semibold block truncate">{s.name}</span>
                  <span className="text-sm text-pizarra block truncate">
                    {s.address || "Sin dirección"}
                    {s.coords ? " · con ubicación" : " · sin ubicación en el mapa"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(`¿Cerrar ${s.name}? Sus visitas y canjes se quedan en los números del negocio.`)) return;
                    const r = await cerrarSucursal(s.id);
                    if (!r.ok) setError(r.reason);
                  }}
                  aria-label={`Cerrar ${s.name}`}
                  className="size-11 grid place-items-center text-pizarra hover:text-alerta"
                >
                  <IconTrash size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => abrir("nueva")}
          className="inline-flex items-center gap-2 h-11 px-4 rounded-full border border-linea bg-white font-semibold text-sm"
        >
          <IconPlus size={18} /> Agregar una sucursal
        </button>
        {error && <p className="text-alerta text-sm mt-2">{error}</p>}
      </section>

      {sucursales.length > 0 && (
        <>
          <section>
            <h2 className="font-semibold mb-1">Cómo trabajan entre ellas</h2>
            <p className="text-pizarra text-sm mb-3">
              No hay una respuesta buena para todos. Una cadena propia y una franquicia con dueños distintos quieren lo
              contrario, y las dos tienen razón.
            </p>

            <Opcion
              titulo="¿Quién puede sellar?"
              valor={regla.sellar}
              onChange={(v) => ponRegla({ sellar: v as "todas" | "propias" })}
              opciones={[
                ["todas", "Cualquier sucursal, a cualquier cliente", "Como una sola tienda con varias puertas."],
                ["propias", "Cada sucursal, solo a los suyos", "A quien atendió primero. Para locales con dueños distintos."],
              ]}
            />

            <Opcion
              titulo="Un cliente que va a las dos, ¿de quién es?"
              valor={regla.cliente}
              onChange={(v) => ponRegla({ cliente: v as "ambas" | "primera" })}
              opciones={[
                ["ambas", "De las dos", "Sale en las listas de ambas. Si las dos le avisan el mismo día, solo le llega uno."],
                ["primera", "De donde lo atendieron primero", "Una sola sucursal lo ve en su lista."],
              ]}
            />
          </section>

          <section>
            <h2 className="font-semibold mb-1">Quién trabaja dónde</h2>
            <p className="text-pizarra text-sm mb-3">
              De aquí sale en qué sucursal pasó cada visita y cada canje. Se toma de quien atiende, no de un botón en la
              caja: así no se puede equivocar ni cambiar desde el mostrador.
            </p>
            <ul className="rounded-2xl bg-white border border-linea divide-y divide-linea">
              {personal.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex-1 font-semibold truncate">{m.name}</span>
                  <select
                    value={m.sucursalId ?? ""}
                    onChange={(e) => asignarPersonal(m.id, e.target.value || null)}
                    aria-label={`Sucursal de ${m.name}`}
                    className="h-11 rounded-xl border border-linea bg-white px-3 text-sm max-w-[11rem]"
                  >
                    <option value="">En todas</option>
                    {sucursales.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
              {personal.length === 0 && (
                <li className="px-4 py-3 text-pizarra text-sm">
                  Todavía no das de alta a nadie. Se hace en{" "}
                  <Link href="/panel/ajustes?tab=personal" className="underline font-semibold">
                    Ajustes → Personal
                  </Link>
                  .
                </li>
              )}
            </ul>
          </section>
        </>
      )}

      <HojaSucursal
        vuelta={vuelta}
        abierta={abierta}
        primera={sucursales.length === 0}
        onClose={() => setAbierta(null)}
        onGuardar={async (x) => {
          const r = await guardarSucursal(x);
          if (!r.ok) return setError(r.reason);
          setAbierta(null);
        }}
      />
    </div>
  );
}

function Opcion({
  titulo,
  valor,
  onChange,
  opciones,
}: {
  titulo: string;
  valor: string;
  onChange: (v: string) => void;
  opciones: [string, string, string][];
}) {
  return (
    <div className="mb-4">
      <div className="font-semibold mb-2 text-[15px]">{titulo}</div>
      <div className="grid sm:grid-cols-2 gap-2">
        {opciones.map(([id, titulo2, pista]) => (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={valor === id}
            className={`text-left rounded-2xl border-2 bg-white p-4 ${valor === id ? "border-noche" : "border-transparent"}`}
          >
            <span className="font-semibold block">{titulo2}</span>
            <span className="text-sm text-pizarra">{pista}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Al agregar la primera, antes que nada: ¿comparten tarjeta o no? De esa
 *  respuesta cuelga todo lo demás, y la otra salida no es una sucursal sino
 *  un negocio aparte, que se da de alta por su cuenta. */
function HojaSucursal({
  vuelta,
  abierta,
  primera,
  onClose,
  onGuardar,
}: {
  vuelta: number;
  abierta: Sucursal | "nueva" | null;
  primera: boolean;
  onClose: () => void;
  onGuardar: (x: { id?: string; name: string; address?: string; coords?: { lat: number; lng: number } }) => void;
}) {
  const s = abierta && abierta !== "nueva" ? abierta : null;
  const [paso, setPaso] = useState<"que" | "datos">("que");

  return (
    <Sheet
      open={abierta !== null}
      onClose={onClose}
      title={s ? s.name : "Agregar una sucursal"}
    >
      {!s && primera && paso === "que" ? (
        <div className="space-y-3">
          <p className="text-[15px] text-pizarra">Antes de nada, lo que decide todo lo demás:</p>
          <button
            type="button"
            onClick={() => setPaso("datos")}
            className="w-full text-left rounded-2xl border-2 border-noche bg-white p-4"
          >
            <span className="font-semibold block">Otra sucursal del mismo negocio</span>
            <span className="text-sm text-pizarra">
              Una sola tarjeta: el cliente junta sellos en todas y canjea en cualquiera. Un solo cobro.
            </span>
          </button>
          <Link
            href="/alta"
            className="block rounded-2xl border-2 border-transparent bg-white p-4 hover:border-linea"
          >
            <span className="font-semibold block">Un negocio aparte</span>
            <span className="text-sm text-pizarra">
              Su propia tarjeta y sus propios clientes, sin relación con este. Se da de alta por separado y se cobra
              aparte. Pídele el código a cadencia.
            </span>
          </Link>
        </div>
      ) : (
        // La llave cambia en cada apertura: así React le da campos nuevos en
        // vez de dejar los de la sucursal anterior.
        <Datos key={`${s?.id ?? "nueva"}-${vuelta}`} inicial={s} onGuardar={onGuardar} />
      )}
    </Sheet>
  );
}

function Datos({
  inicial,
  onGuardar,
}: {
  inicial: Sucursal | null;
  onGuardar: (x: { id?: string; name: string; address?: string; coords?: { lat: number; lng: number } }) => void;
}) {
  const [name, setName] = useState(inicial?.name ?? "");
  const [address, setAddress] = useState(inicial?.address ?? "");
  const [lat, setLat] = useState(inicial?.coords ? String(inicial.coords.lat) : "");
  const [lng, setLng] = useState(inicial?.coords ? String(inicial.coords.lng) : "");

  const nums = { lat: Number(lat), lng: Number(lng) };
  const hayPunto = lat !== "" && lng !== "" && Number.isFinite(nums.lat) && Number.isFinite(nums.lng);
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="block font-semibold mb-1.5">Cómo se llama</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 40))}
          placeholder="Centro"
          className="input"
          autoFocus
        />
        <span className="text-sm text-pizarra">Como le dicen tus clientes: Centro, Norte, Plaza Girasol.</span>
      </label>

      <label className="block">
        <span className="block font-semibold mb-1.5">Dirección</span>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Av. Serdán 120, Centro"
          className="input"
        />
      </label>

      <div>
        <span className="block font-semibold mb-1.5">Dónde está</span>
        <p className="text-sm text-pizarra mb-2">
          Con esto, la tarjeta de tus clientes aparece en su pantalla al pasar cerca de esta sucursal. Sin esto, esa
          parte no se activa aquí.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <input value={lat} onChange={(e) => setLat(e.target.value.trim())} placeholder="Latitud" className="input" inputMode="decimal" />
          <input value={lng} onChange={(e) => setLng(e.target.value.trim())} placeholder="Longitud" className="input" inputMode="decimal" />
        </div>
        <p className="text-sm text-pizarra mt-1.5">
          En Google Maps: mantén apretado el punto del local y copia los dos números que salen.
        </p>
      </div>

      <button
        type="button"
        disabled={name.trim().length < 1}
        onClick={() =>
          onGuardar({
            id: inicial?.id,
            name: name.trim(),
            address: address.trim() || undefined,
            coords: hayPunto ? nums : undefined,
          })
        }
        className="w-full h-14 rounded-full bg-noche text-white text-lg font-semibold disabled:opacity-50"
      >
        {inicial ? "Guardar" : "Agregar sucursal"}
      </button>
    </div>
  );
}
