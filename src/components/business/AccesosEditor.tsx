"use client";

// Quién puede entrar al panel de este negocio.
//
// Es distinto del personal con PIN, y conviene no confundirlos: el PIN no es
// una cuenta, solo firma quién selló en la caja. Esto es una cuenta de
// verdad, con su correo y su contraseña, para quien necesita el panel.
//
// Sin esto, darle el panel al encargado era prestarle la contraseña del
// dueño: con ella podía cambiar el premio, ver todas las sucursales y el
// cobro, y al irse del trabajo había que cambiarla para todos.

import { useEffect, useState } from "react";
import { useStore, type Acceso } from "@/lib/store";
import { Sheet } from "@/components/ui/Sheet";
import { IconPlus, IconTrash } from "@/components/ui/icons";

export function AccesosEditor() {
  const { db, accesos, invitar, quitarAcceso, mode } = useStore();
  const b = db.business;
  const sucursales = (b.sucursales ?? []).filter((s) => s.activa);
  const [lista, setLista] = useState<Acceso[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [correo, setCorreo] = useState("");
  const [sucursal, setSucursal] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");

  const recargar = () => {
    Promise.resolve(accesos())
      .then(setLista)
      .catch(() => {});
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(recargar, [b.id, mode]);

  const nombreSuc = (id?: string) => sucursales.find((s) => s.id === id)?.name ?? "Todo el negocio";

  return (
    <div className="space-y-5 max-w-xl">
      <p className="text-pizarra text-[15px]">
        Esto no es el personal de la caja. Quien tiene acceso aquí entra al panel con su propio correo y su propia
        contraseña; quien solo sella usa su PIN y no necesita cuenta.
      </p>

      <ul className="rounded-2xl bg-white border border-linea divide-y divide-linea">
        {lista.map((a) => (
          <li key={a.userId} className="flex items-center gap-3 px-4 py-3">
            <div className="flex-1 min-w-0">
              <div className="font-semibold truncate">{a.name || a.email}</div>
              <div className="text-sm text-pizarra truncate">
                {a.rol === "dueno" ? "Dueño · ve y cambia todo" : `Encargado · ${nombreSuc(a.sucursalId)}`}
                {a.email && a.name ? ` · ${a.email}` : ""}
              </div>
            </div>
            {a.rol !== "dueno" && (
              <button
                type="button"
                onClick={async () => {
                  if (!confirm(`¿Quitarle el acceso a ${a.name || a.email}? Deja de ver el panel al instante.`)) return;
                  const r = await quitarAcceso(a.userId);
                  if (!r.ok) setError(r.reason);
                  recargar();
                }}
                aria-label={`Quitar el acceso a ${a.name || a.email}`}
                className="size-11 grid place-items-center text-pizarra hover:text-alerta"
              >
                <IconTrash size={18} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="text-alerta text-sm">{error}</p>}

      <button
        type="button"
        onClick={() => {
          setCodigo("");
          setError("");
          setAbierto(true);
        }}
        className="inline-flex items-center gap-2 h-11 px-4 rounded-full border border-linea bg-white font-semibold text-sm"
      >
        <IconPlus size={18} /> Dar acceso a alguien
      </button>

      <Sheet open={abierto} onClose={() => setAbierto(false)} title="Dar acceso a alguien">
        {codigo ? (
          <div>
            <p className="text-[15px]">Pásale este código. Entra a cadencia, crea su cuenta y lo escribe.</p>
            <div className="mt-3 rounded-2xl bg-crema p-5 text-center">
              <div className="text-3xl font-bold tracking-[.3em] tabular">{codigo}</div>
              <div className="text-sm text-pizarra mt-1">Sirve una vez y dura 48 horas.</div>
            </div>
            <p className="text-sm text-pizarra mt-3">
              El código es la llave: quien lo tenga entra. Mándaselo directo, no lo pegues en un grupo.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <label className="block">
              <span className="block font-semibold mb-1.5">Su correo</span>
              <input
                value={correo}
                onChange={(e) => setCorreo(e.target.value.trim())}
                placeholder="caro@correo.com"
                inputMode="email"
                className="input"
              />
              <span className="text-sm text-pizarra">Para acordarte de a quién se lo diste. No le llega nada todavía.</span>
            </label>

            {sucursales.length > 0 && (
              <label className="block">
                <span className="block font-semibold mb-1.5">¿Qué va a ver?</span>
                <select value={sucursal} onChange={(e) => setSucursal(e.target.value)} className="input">
                  <option value="">Todo el negocio</option>
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      Solo {s.name}
                    </option>
                  ))}
                </select>
                <span className="text-sm text-pizarra">
                  Un encargado de sucursal ve los clientes, las visitas y los canjes de la suya. Nunca cambia el
                  programa, ni abre sucursales, ni ve lo que le pagas a cadencia.
                </span>
              </label>
            )}

            <button
              type="button"
              onClick={async () => {
                const r = await invitar(correo, sucursal || null);
                if (!r.ok) return setError(r.reason);
                setCodigo(r.codigo);
                recargar();
              }}
              className="w-full h-14 rounded-full bg-noche text-white text-lg font-semibold"
            >
              Generar el código
            </button>
            {error && <p className="text-alerta text-sm">{error}</p>}
          </div>
        )}
      </Sheet>
    </div>
  );
}
