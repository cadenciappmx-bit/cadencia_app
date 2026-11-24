"use client";

import Link from "next/link";
import { useClaridad } from "@/components/loyalty/useClaridad";
import { marcaPreferida, placaDeLogo } from "@/lib/color";
import { useState } from "react";
import { GIROS } from "@/lib/giros";
import { mxn } from "@/lib/analytics";
import { telWhatsApp } from "@/lib/telefono";
import { balanceText, expiryRuleText, programPromise } from "@/lib/loyalty";
import type { Business, Customer, TapButton } from "@/lib/types";
import { Sheet } from "@/components/ui/Sheet";
import { Onda } from "@/components/ui/Cabecera";
import {
  IconArrow, IconCalendar, IconCard, IconCheck, IconClock, IconCopy, IconInsta, IconMenu, IconPin, IconStar, IconWifi,
} from "@/components/ui/icons";

// La dirección con la ciudad al final, salvo que el negocio ya la haya escrito
// (quedaba "…, Hermosillo, Son., Hermosillo, Son.").
function conCiudad(address: string, city: string): string {
  const pueblo = (city ?? "").split(",")[0].trim();
  if (!pueblo || address.toLowerCase().includes(pueblo.toLowerCase())) return address;
  return `${address}, ${city}`;
}

export function BizLogo({
  b,
  size = 64,
  radius = 16,
  fondo,
}: {
  b: Business;
  size?: number;
  radius?: number;
  /** El color sobre el que va. Sirve para saber si el logo se perdería ahí. */
  fondo?: string;
}) {
  // El logo entra entero (nunca recortado) y, si se confundiera con el fondo,
  // se le pone una placa detrás. Es la misma regla del pase de la cartera.
  const logo = marcaPreferida(b.brand.logoDataUrl, b.brand.selloDataUrl);
  const claridad = useClaridad(logo || undefined);
  const placa = logo ? placaDeLogo(claridad, fondo ?? b.brand.primary) : "";

  if (logo) {
    return (
      <span
        className="grid place-items-center overflow-hidden shrink-0"
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background: placa || "transparent",
          padding: placa ? size * 0.08 : 0,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt={`Logo de ${b.name}`} className="size-full object-contain" />
      </span>
    );
  }
  return (
    <div
      className="grid place-items-center font-bold shadow-lg shrink-0"
      style={{ width: size, height: size, borderRadius: radius, background: b.brand.onPrimary, color: b.brand.primary, fontSize: size * 0.32 }}
    >
      {b.brand.logoText}
    </div>
  );
}

// Página del local armada por bloques: el dueño activa solo lo que aplica a su giro.
// Se usa en la página real y como vista previa en vivo dentro del asistente de alta.
export function LocalView({
  b,
  me,
  onTap,
  preview,
}: {
  b: Business;
  me?: Customer;
  onTap?: (button: TapButton) => void;
  preview?: boolean;
}) {
  const t = GIROS[b.giro];
  const [wifiOpen, setWifiOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const tap = (x: TapButton) => onTap?.(x);
  const base = `/l/${b.slug}`;
  // El stand de cada sucursal trae su clave en el enlace. Si el cliente pasa
  // por la página del local antes de registrarse, tiene que seguir viajando:
  // si no, se pierde justo en el paso donde sirve.
  const deStand = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("s") ?? "";
  const cola = deStand ? `?s=${encodeURIComponent(deStand)}` : "";

  const copyPass = async () => {
    try {
      await navigator.clipboard.writeText(b.wifi?.password ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const openFile = () => {
    if (b.menu.kind !== "archivo") return;
    if (b.menu.mime.startsWith("image/")) return setMenuOpen(true);
    // El PDF se abre en otra pestaña. Lo normal es que esté guardado y tenga
    // dirección; los de antes venían dentro del negocio y hay que armarlos.
    if (b.menu.url) return void window.open(b.menu.url, "_blank", "noopener");
    try {
      const [meta, data] = (b.menu.dataUrl ?? "").split(",");
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: meta.slice(5).split(";")[0] }));
      window.open(url, "_blank");
    } catch {}
  };

  const promesa = `${programPromise(b.loyalty)}${b.loyalty.vence.activo ? ` ${expiryRuleText(b.loyalty)}` : ""}`;

  const agendarHref = b.phoneWhatsApp
    ? telWhatsApp(`${b.lada || "52"}${b.phoneWhatsApp}`, `¡Hola ${b.name}! Quiero agendar una cita.`)
    : undefined;

  const showMenu = b.blocks.menu && b.menu.kind !== "ninguno";
  const showServicios = b.blocks.servicios && b.services.length > 0;

  return (
    <div inert={preview || undefined}>
      {/* La misma onda que cierra el azul de cadencia en el panel, aquí en
          el color del negocio: es la forma de la casa, no del color. */}
      <header className="relative px-6 pt-10 pb-16 overflow-x-clip" style={{ background: b.brand.primary, color: b.brand.onPrimary }}>
        <div className="absolute -right-20 -top-24 size-64 rounded-full opacity-20" style={{ background: b.brand.accent }} aria-hidden />
        <div className="absolute right-10 bottom-4 size-24 rounded-full opacity-10" style={{ background: b.brand.accent }} aria-hidden />
        <div className="relative flex items-center gap-4">
          <BizLogo b={b} />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight break-words">{b.name || "Tu negocio"}</h1>
            {b.tagline && <p className="opacity-80 text-[15px]">{b.tagline}</p>}
          </div>
        </div>
        <Onda style={{ color: "#fff" }} />
      </header>

      <div className="px-5 -mt-5 relative z-10 space-y-4">
        {/* La invitación a la tarjeta aparece antes que el menú */}
        {me ? (
          <Link
            href={`${base}/tarjeta`}
            className="tarjeta tarjeta-toca flex items-center gap-4 p-4 !shadow-[var(--sombra-3)] min-h-[76px]"
          >
            <div className="size-12 rounded-full bg-ambar-soft grid place-items-center text-noche">
              <IconCard />
            </div>
            <div className="flex-1">
              <div className="font-semibold">Hola, {me.name.split(" ")[0]}</div>
              <div className="text-tinta-2 text-[15px]">
                {b.loyalty.mecanica === "sellos" || b.loyalty.mecanica === "paquetes" ? "Llevas " : "Tienes "}
                <b className="text-noche tabular">{balanceText(b, me)}</b>
              </div>
            </div>
            <IconArrow className="text-tinta-2" />
          </Link>
        ) : (
          <Link
            href={`${base}/unirme${cola}`}
            onClick={() => tap("unirme")}
            className="tarjeta-toca block rounded-[var(--r-tarjeta)] realce-azul luz-cabecera grano p-5 shadow-[var(--sombra-3)] relative overflow-hidden"
          >
            <div className="sobre-luz flex items-start gap-4">
              <div className="size-12 rounded-full bg-ambar grid place-items-center text-noche shrink-0">
                <IconCard />
              </div>
              <div className="flex-1">
                <div className="font-bold text-lg leading-snug">Únete a la tarjeta</div>
                <div className="text-white/75 text-[15px] mt-0.5">{promesa} Sin descargar nada.</div>
              </div>
            </div>
            <div className="sobre-luz boton boton-ambar mt-4 h-12 w-full">Unirme en 3 toques</div>
          </Link>
        )}
        {!me && (
          <Link href={`${base}/entrar`} className="-mt-1 flex h-11 items-center justify-center text-[15px] font-semibold underline underline-offset-2">
            ¿Ya tienes tarjeta? Entra con tu celular
          </Link>
        )}

        {showMenu &&
          (b.menu.kind === "link" ? (
            <a
              href={b.menu.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => tap("menu")}
              className="flex items-center gap-4 rounded-3xl p-5 min-h-[76px]"
              style={{ background: b.brand.primary, color: b.brand.onPrimary }}
            >
              <IconMenu size={26} />
              <span className="flex-1 text-lg font-semibold">{t.standLabel}</span>
              <IconArrow />
            </a>
          ) : (
            <button
              onClick={() => {
                tap("menu");
                openFile();
              }}
              className="w-full flex items-center gap-4 rounded-3xl p-5 min-h-[76px] text-left"
              style={{ background: b.brand.primary, color: b.brand.onPrimary }}
            >
              <IconMenu size={26} />
              <span className="flex-1 text-lg font-semibold">{t.standLabel}</span>
              <IconArrow />
            </button>
          ))}

        {b.blocks.agendar && agendarHref && (
          <a
            href={agendarHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => tap("agendar")}
            className="flex items-center gap-4 rounded-3xl p-5 min-h-[68px] border-2"
            style={{ borderColor: b.brand.primary, color: b.brand.primary }}
          >
            <IconCalendar size={24} />
            <span className="flex-1 text-lg font-semibold">{b.giro === "gimnasio" ? "Reservar clase" : "Agendar cita"}</span>
            <IconArrow />
          </a>
        )}

        {showServicios && (
          <section className="rounded-3xl border border-borde overflow-hidden">
            <h2 className="px-5 pt-4 pb-2 font-bold">{t.usaMenu ? "Destacados" : t.standLabel}</h2>
            <ul className="divide-y divide-borde">
              {b.services.map((s) => (
                <li key={s.id} className="px-5 py-3 flex items-baseline gap-3">
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold">{s.name}</span>
                    {s.note && <span className="block text-sm text-tinta-2">{s.note}</span>}
                  </span>
                  {s.price != null && <span className="font-semibold tabular">{mxn(s.price)}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {b.packages.length > 0 && (
          <section className="rounded-3xl p-5" style={{ background: `${b.brand.accent}22` }}>
            <h2 className="font-bold">Paquetes</h2>
            <ul className="mt-2 space-y-2">
              {b.packages.map((p) => (
                <li key={p.id} className="flex items-baseline gap-3">
                  <span className="flex-1">
                    <span className="font-semibold">{p.name}</span>
                    <span className="block text-sm text-tinta-2">Vigencia {p.validDays} días · pregunta en recepción</span>
                  </span>
                  <span className="font-semibold tabular">{mxn(p.price)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="grid grid-cols-2 gap-3">
          {b.blocks.wifi && b.wifi?.ssid && (
            <ActionTile
              icon={<IconWifi size={26} />}
              label="Wi-Fi"
              hint="Conéctate"
              onClick={() => {
                tap("wifi");
                setWifiOpen(true);
              }}
            />
          )}
          <ActionTile icon={<IconStar size={26} />} label="Opinar" hint="¿Cómo te fue?" href={`${base}/opinar`} onClick={() => tap("opinar")} />
          {b.blocks.ubicacion && b.address && (
            <ActionTile
              icon={<IconPin size={26} />}
              label="Cómo llegar"
              hint="Mapa"
              href={b.mapsUrl || `https://maps.google.com/?q=${encodeURIComponent(conCiudad(b.address, b.city))}`}
              external
              onClick={() => tap("ubicacion")}
            />
          )}
          {b.blocks.redes && b.instagram && (
            <ActionTile
              icon={<IconInsta size={26} />}
              label="Instagram"
              hint={`@${b.instagram}`}
              href={`https://instagram.com/${b.instagram}`}
              external
              onClick={() => tap("redes")}
            />
          )}
        </div>

        {(b.hours || b.address) && (
          <div className="tarjeta-honda p-5 space-y-3 text-[15px]">
            {b.hours && (
              <div className="flex gap-3">
                <IconClock className="text-tinta-2 shrink-0 mt-0.5" size={20} />
                <span>{b.hours}</span>
              </div>
            )}
            {b.address && (
              <div className="flex gap-3">
                <IconPin className="text-tinta-2 shrink-0 mt-0.5" size={20} />
                <span>{conCiudad(b.address, b.city)}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <Sheet open={wifiOpen} onClose={() => setWifiOpen(false)} title="Wi-Fi para clientes">
        <dl className="tarjeta-honda p-4 space-y-3">
          <div>
            <dt className="text-sm text-tinta-2">Red</dt>
            <dd className="text-lg font-semibold break-all">{b.wifi?.ssid}</dd>
          </div>
          <div>
            <dt className="text-sm text-tinta-2">Contraseña</dt>
            <dd className="text-lg font-semibold break-all tabular">{b.wifi?.password || "Sin contraseña"}</dd>
          </div>
        </dl>
        {b.wifi?.password && (
          <button onClick={copyPass} className="boton boton-principal mt-4 w-full h-14">
            {copied ? <IconCheck /> : <IconCopy />}
            {copied ? "¡Copiada!" : "Copiar contraseña"}
          </button>
        )}
        <p className="text-sm text-tinta-2 mt-3 text-center">Abre los ajustes de Wi-Fi de tu celular, elige la red y pega la contraseña.</p>
      </Sheet>

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={t.standLabel}>
        {b.menu.kind === "archivo" && b.menu.mime.startsWith("image/") && (
          <div className="max-h-[70vh] overflow-auto rounded-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.menu.url || b.menu.dataUrl} alt={t.standLabel} className="w-full" />
          </div>
        )}
      </Sheet>
    </div>
  );
}

function ActionTile({
  icon,
  label,
  hint,
  href,
  external,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  href?: string;
  external?: boolean;
  onClick?: () => void;
}) {
  const cls = "flex flex-col gap-3 rounded-3xl border border-borde bg-white p-4 min-h-[112px] text-left hover:border-noche/30 transition-colors";
  const inner = (
    <>
      <span className="icono-caja size-11">{icon}</span>
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-tinta-2 truncate">{hint}</span>
      </span>
    </>
  );
  if (href && external)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={cls}>
        {inner}
      </a>
    );
  if (href)
    return (
      <Link href={href} onClick={onClick} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}
