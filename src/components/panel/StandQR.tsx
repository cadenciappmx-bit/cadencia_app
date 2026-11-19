"use client";

// "Tu stand": el QR y el enlace de la página del local, para volver a verlos,
// descargarlos o imprimir un cartelito cuando se pierde o se maltrata un stand.

import { useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { useStore } from "@/lib/store";
import { QR } from "@/components/ui/QR";
import { BizLogo } from "@/components/local/LocalView";
import { programPromise } from "@/lib/loyalty";
import { IconCheck, IconCopy, IconDownload, IconExternal } from "@/components/ui/icons";

export function StandQR() {
  const { db } = useStore();
  const b = db.business;
  const [copiado, setCopiado] = useState(false);
  const [bajando, setBajando] = useState(false);
  // En el servidor no hay dirección; en el navegador es la del sitio.
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );

  const url = `${origin}/l/${b.slug}`;
  const corto = url.replace(/^https?:\/\//, "");

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {}
  };

  const descargar = async () => {
    setBajando(true);
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 1200, margin: 2, color: { dark: "#16233A", light: "#FFFFFF" } });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `qr-${b.slug}.png`;
      a.click();
    } catch {}
    setBajando(false);
  };

  return (
    <div className="space-y-6">
      <p className="text-pizarra text-[15px] max-w-xl print:hidden">
        Este es el código de tus stands. Si pierdes uno o quieres poner el QR en otro lado, aquí lo tienes siempre. El enlace no cambia
        aunque cambies el nombre, los precios o el menú.
      </p>

      <div className="grid lg:grid-cols-[320px_1fr] gap-6 items-start">
        {/* Cartelito imprimible */}
        <div className="print-cartel mx-auto w-[320px] rounded-3xl border border-linea bg-white p-6 text-center">
          <div className="flex justify-center">
            <BizLogo b={b} size={56} radius={14} fondo="#FFFFFF" />
          </div>
          <h3 className="mt-3 text-[22px] font-bold leading-tight">{b.name}</h3>
          <p className="mt-1 text-[15px] text-pizarra leading-snug">{programPromise(b.loyalty)}</p>
          <div className="mt-4 flex justify-center rounded-2xl bg-white p-2">
            {origin ? <QR value={url} size={200} /> : <div className="skeleton size-[200px]" />}
          </div>
          <p className="mt-3 text-[15px] font-semibold">Escanea y únete en 3 toques</p>
          <p className="text-[13px] text-pizarra break-all">{corto}</p>
        </div>

        <div className="space-y-5 print:hidden">
          <div>
            <div className="font-semibold mb-1.5">Enlace de tu página</div>
            <div className="flex flex-wrap gap-2">
              <code className="flex-1 min-w-[220px] rounded-2xl border border-linea bg-white px-4 h-14 flex items-center text-[15px] break-all">
                {corto || "…"}
              </code>
              <button onClick={copiar} className="h-14 px-5 rounded-2xl bg-noche text-white font-semibold inline-flex items-center gap-2 shrink-0">
                {copiado ? <IconCheck size={18} /> : <IconCopy size={18} />}
                {copiado ? "Copiado" : "Copiar"}
              </button>
            </div>
            <p className="text-sm text-pizarra mt-2">Úsalo en tu Instagram, tu Google Maps o en un mensaje de WhatsApp.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={descargar} disabled={!origin || bajando} className="h-12 px-5 rounded-full border border-linea bg-white font-semibold inline-flex items-center gap-2 disabled:opacity-50">
              <IconDownload size={18} /> {bajando ? "Preparando…" : "Descargar el QR"}
            </button>
            <button onClick={() => window.print()} className="h-12 px-5 rounded-full border border-linea bg-white font-semibold">
              Imprimir el cartel
            </button>
            <a href={`/l/${b.slug}`} target="_blank" rel="noopener noreferrer" className="h-12 px-5 rounded-full border border-linea bg-white font-semibold inline-flex items-center gap-2">
              <IconExternal size={18} /> Ver mi página
            </a>
          </div>

          <div className="rounded-2xl bg-crema p-4 text-[15px] space-y-2">
            <p className="font-semibold">Para que funcione el toque con NFC</p>
            <p className="text-pizarra">
              Los stands que te entregamos ya traen el chip grabado con este enlace. El QR es para quien no tenga NFC o prefiera escanear.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
