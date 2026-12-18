"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { PackageCard, StampCard } from "@/components/loyalty/StampCard";
import { Celebracion, useCelebracion } from "@/components/loyalty/Celebracion";
import { QR } from "@/components/ui/QR";
import { Sheet } from "@/components/ui/Sheet";
import { PasePreview } from "@/components/loyalty/PasePreview";
import { MisFechas } from "@/components/loyalty/MisFechas";
import { IconBack, IconCard, IconStar } from "@/components/ui/icons";
import { relDays } from "@/lib/analytics";
import { amountText, balanceText, canRedeem, earnLabel, expiryInfo, expiryRuleText, mxnC } from "@/lib/loyalty";

type Platform = "ios" | "android" | "otro";

export default function TarjetaPage({ searchParams }: PageProps<"/l/[slug]/tarjeta">) {
  const sp = use(searchParams);
  const isNew = sp.nuevo === "1";
  const { db, meId, setMe, serverVence, googleWalletUrl, appleWalletUrl, usarToken, mode } = useStore();
  const [now] = useState(() => Date.now());
  const b = db.business;
  const me = db.customers.find((c) => c.id === meId);

  // Detecta un sello nuevo (p. ej. el personal escaneó desde otra pestaña).
  const prev = useRef<number | null>(null);
  const [stamped, setStamped] = useState(false);
  useEffect(() => {
    if (!me) return;
    const bal = me.stamps + (me.saldoCentavos ?? 0);
    if (prev.current != null && bal > prev.current) {
      setStamped(true);
      const t = setTimeout(() => setStamped(false), 3500);
      prev.current = bal;
      return () => clearTimeout(t);
    }
    prev.current = bal;
  }, [me]);

  // Quien llega desde el pase de su cartera trae su sesión en la dirección:
  // entra directo, sin celular ni código, y la dirección se limpia enseguida.
  const deLaCartera = typeof sp.t === "string" ? sp.t : "";
  useEffect(() => {
    if (!deLaCartera) return;
    let vivo = true;
    usarToken(deLaCartera).then(() => {
      if (!vivo || typeof window === "undefined") return;
      window.history.replaceState(null, "", window.location.pathname);
    });
    return () => {
      vivo = false;
    };
  }, [deLaCartera, usarToken]);

  const [platform, setPlatform] = useState<Platform>("otro");
  useEffect(() => {
    const ua = navigator.userAgent;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(/iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "otro");
  }, []);
  const [walletOpen, setWalletOpen] = useState<null | "apple" | "google">(null);

  // El bloque de fechas se arma una vez y se pinta en uno de dos lugares,
  // según si la persona acaba de registrarse.
  const fechas = b.blocks.fechas ? (
    <div className="mt-6">
      <MisFechas titulo={isNew ? "¿Te recordamos alguna fecha?" : "Fechas que no quieres olvidar"} />
    </div>
  ) : null;

  // Google Wallet solo se ofrece de verdad si ya está configurada la cuenta
  // de emisor; mientras tanto el botón explica que viene en camino.
  const [googleListo, setGoogleListo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    let vivo = true;
    const revisar = () => {
      fetch("/api/wallet/google")
        .then((r) => r.json())
        .then((d: { listo?: boolean }) => {
          if (vivo && d.listo) setGoogleListo(true);
        })
        .catch(() => {});
    };
    revisar();
    // Al volver de la cartera, la pestaña se reactiva: preguntar de nuevo.
    const alVolver = () => document.visibilityState === "visible" && revisar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, []);

  // Siempre se intenta de verdad: `googleListo` solo decide qué botón se pinta,
  // y si esa consulta falló (p. ej. al volver de la cartera) no debe dejar al
  // cliente sin poder guardar su tarjeta.
  const guardarEnGoogle = async () => {
    setGuardando(true);
    const url = await googleWalletUrl();
    setGuardando(false);
    if (url) window.location.href = url;
    else setWalletOpen("google");
  };

  // En Apple el pase es un archivo: el servidor lo arma, lo firma y el iPhone
  // lo abre en la cartera. Se pregunta antes para no mandarlo a un error.
  const [guardandoApple, setGuardandoApple] = useState(false);
  const guardarEnApple = async () => {
    setGuardandoApple(true);
    const url = await appleWalletUrl();
    setGuardandoApple(false);
    if (url) window.location.href = url;
    else setWalletOpen("apple");
  };

  // ¿Toca celebrar? Antes del primer `return`: los ganchos no se saltan.
  const fiesta = useCelebracion(b, me);

  if (!me) {
    return (
      <div className="px-6 py-12 text-center">
        <span className="icono-caja icono-caja-ambar mx-auto mb-5" style={{ width: 56, height: 56 }}>
          <IconCard size={26} />
        </span>
        <h1 className="text-[24px] font-bold leading-tight">Aún no tienes tarjeta aquí</h1>
        <p className="text-tinta-2 mt-2 max-w-xs mx-auto">Únete en 3 toques y empieza a juntar sellos.</p>
        <Link href={`/l/${b.slug}/unirme`} className="boton boton-principal mt-7 h-14 px-8">
          Unirme
        </Link>
        <Link href={`/l/${b.slug}/entrar`} className="mt-3 flex h-11 items-center justify-center font-semibold underline">
          Ya tengo tarjeta
        </Link>
      </div>
    );
  }

  const visits = db.visits.filter((v) => v.customerId === me.id).sort((a, b) => b.at.localeCompare(a.at));
  const ready = canRedeem(b, me);
  const myPackages = db.packages
    .filter((p) => p.customerId === me.id && p.remaining > 0 && new Date(p.expiresAt).getTime() > now)
    .sort((x, y) => x.expiresAt.localeCompare(y.expiresAt));

  return (
    <div className="px-5 pt-5">
      {/* La flecha solo donde hay a dónde volver: los locales cuyo stand abre
          su página (menú, servicios, Wi-Fi). Si el stand manda directo a la
          tarjeta, esa página el cliente no la ha visto nunca. */}
      {(b.standAbre ?? "pagina") === "pagina" && (
        <Link href={`/l/${b.slug}`} className="inline-flex items-center gap-2 text-tinta-2 h-11 -ml-1 px-1 max-w-full">
          <IconBack size={20} />
          <span className="truncate">{b.name}</span>
        </Link>
      )}

      {isNew && visits.length === 0 && (
        <div className="mt-3 rounded-2xl bg-ambar-soft p-4 anim-sube">
          <div className="font-bold text-lg">¡Listo, {me.name.split(" ")[0]}! Ya tienes tu tarjeta.</div>
          <div className="text-[15px] mt-0.5">Muestra tu código al pagar en tu próxima visita para empezar a sumar.</div>
        </div>
      )}

      {stamped && (
        <div className="mt-3 rounded-2xl bg-exito text-white p-4 anim-sube" role="status">
          <div className="font-bold text-lg">
            {ready ? "¡Ya puedes canjear! 🎉" : `¡Listo! Ahora tienes ${balanceText(b, me)}`}
          </div>
          <div className="text-[15px] opacity-90">{ready ? "Pídelo al pagar." : "Gracias por tu visita."}</div>
        </div>
      )}

      <div className="mt-4">
        {/* La celebración va encima de la tarjeta y se quita sola. El recado
            de que el premio está listo lo dice la tarjeta, no ella. */}
        <div className="relative rounded-[28px]">
          <StampCard business={b} customer={me} justStamped={stamped} />
          {fiesta && <Celebracion tipo={fiesta} acento={b.brand.accent} marca={b.brand.primary} />}
        </div>
        {(() => {
          const next = serverVence
            ? { amount: serverVence.monto, at: new Date(serverVence.en).getTime(), inDays: Math.max(0, Math.ceil((new Date(serverVence.en).getTime() - now) / 86_400_000)) }
            : expiryInfo(b, me, db.visits, now).next;
          if (!b.loyalty.vence.activo) return null;
          if (next && next.inDays <= b.loyalty.vence.avisoDias)
            return (
              <p className="mt-3 rounded-2xl bg-alerta-soft text-alerta p-3 text-[15px] font-semibold" role="status">
                {next.inDays === 0 ? "Hoy" : next.inDays === 1 ? "Mañana" : `En ${next.inDays} días`} vencen {amountText(b.loyalty, next.amount)}.
                {b.loyalty.vence.modo === "inactividad" ? " Con tu próxima visita se renuevan." : " Úsalos antes."}
              </p>
            );
          return (
            <p className="mt-3 text-sm text-tinta-2">
              {expiryRuleText(b.loyalty)}
              {next && ` Próximo vencimiento: ${new Date(next.at).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}.`}
            </p>
          );
        })()}
      </div>

      {myPackages.length > 0 && (
        <section className="mt-4 space-y-2">
          <h2 className="font-semibold">Tus paquetes</h2>
          {myPackages.map((p) => (
            <PackageCard key={p.id} pkg={p} accent={b.brand.primary} />
          ))}
        </section>
      )}

      {/* Agregar a la cartera del celular: cada teléfono en su mejor versión */}
      <div className="mt-4 space-y-2">
        {(platform === "ios" || platform === "otro") && (
          <button
            onClick={guardarEnApple}
            disabled={guardandoApple}
            className="anim-destello relative overflow-hidden w-full h-14 rounded-2xl bg-black text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <WalletGlyph /> {guardandoApple ? "Preparando tu tarjeta…" : "Agregar a Apple Wallet"}
          </button>
        )}
        {(platform === "android" || platform === "otro") &&
          (googleListo ? (
            // El botón oficial de Google. Sus lineamientos piden usar este
            // dibujo tal cual, sin recolorear ni deformar, y solo cuando de
            // verdad guarda el pase.
            <button onClick={guardarEnGoogle} disabled={guardando} className="w-full flex justify-center disabled:opacity-60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/agregar-a-billetera-google.svg"
                alt={guardando ? "Preparando tu tarjeta…" : "Agregar a la Billetera de Google"}
                width={239}
                height={55}
              />
            </button>
          ) : (
            <button
              onClick={guardarEnGoogle}
              disabled={guardando}
              className="anim-destello relative overflow-hidden w-full h-14 rounded-2xl bg-[#1f1f1f] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <WalletGlyph /> Agregar a Google Wallet
            </button>
          ))}
      </div>

      <div className="mt-6 rounded-3xl border border-borde p-5 flex flex-col items-center text-center">
        <div className="font-semibold">Tu código</div>
        <div className="text-sm text-tinta-2">Muéstralo al pagar</div>
        <div className="mt-3">
          <QR value={`cadencia:${b.slug}:${me.code}`} size={176} />
        </div>
        <div className="mt-2 text-2xl font-bold tracking-[.2em] tabular">{me.code}</div>
        <div className="text-sm text-tinta-2 mt-1">O dicta tu celular terminación {me.phone.slice(-4)}</div>
      </div>

      {/* Recién registrado, las fechas van aquí arriba: es el "paso opcional del
          registro" y abajo del todo nadie lo encontraba. Para quien ya es
          cliente van después, que entró a ver su saldo, no a capturar fechas. */}
      {isNew && fechas}

      <Link
        href={`/l/${b.slug}/opinar`}
        className="tarjeta-honda tarjeta-toca mt-4 flex items-center gap-3 p-4 min-h-[68px]"
      >
        <IconStar className="text-ambar" />
        <span className="flex-1 font-semibold">¿Cómo estuvo tu visita?</span>
      </Link>

      {!isNew && fechas}

      {visits.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold mb-2">Tus visitas</h2>
          <ul className="divide-y divide-borde rounded-3xl border border-borde overflow-hidden">
            {visits.slice(0, 5).map((v) => (
              <li key={v.id} className="px-4 py-3 flex justify-between text-[15px]">
                <span>{new Date(v.at).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" })}</span>
                <span className="text-tinta-2">
                  {v.packageId ? "Sesión de paquete" : b.loyalty.mecanica === "cashback" ? `+${mxnC(v.stamps)}` : `+${earnLabel(b.loyalty, v.stamps)}`} · {relDays(new Date(v.at))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button onClick={() => setMe(null)} className="mt-6 w-full text-center text-sm text-tinta-2 underline h-11">
        No soy {me.name.split(" ")[0]}
      </button>

      <Sheet
        open={walletOpen !== null}
        onClose={() => setWalletOpen(null)}
        title={walletOpen === "apple" ? "Apple Wallet" : "Google Wallet"}
      >
        <p className="text-[15px] text-tinta-2">
          Tu tarjeta se guarda en la cartera de tu celular y se actualiza sola con cada sello.
        </p>
        {/* En la demo el negocio no existe en la base, así que no hay pase que
            firmar. Decir "vuelve a intentarlo en un minuto" sería mentir: no
            va a funcionar nunca aquí. Mejor enseñar el pase tal como queda y
            decir la verdad. */}
        {mode === "demo" ? (
          <>
            <p className="text-[15px] mt-3 rounded-2xl bg-ambar-soft p-3">
              Estás en la demo, y una cartera de verdad necesita un negocio dado de alta. Así quedaría la
              tarjeta de {b.name} en el celular de tu cliente:
            </p>
            <div className="mt-4">
              <PasePreview b={b} saldo={me.stamps} titular={me.name} />
            </div>
          </>
        ) : (
          <p className="text-[15px] mt-3 rounded-2xl bg-ambar-soft p-3">
            {walletOpen === "google" && googleListo
              ? "No pudimos preparar tu tarjeta en este momento. Vuelve a intentarlo en un minuto."
              : walletOpen === "google"
                ? "La cartera de Google todavía no está conectada en este local."
                : "No pudimos preparar tu tarjeta para Apple Wallet. Vuelve a intentarlo en un minuto."}
          </p>
        )}
      </Sheet>
    </div>
  );
}

function WalletGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="3" fill="#fff" opacity=".25" />
      <rect x="3" y="8" width="18" height="3" fill="#E39B2E" />
      <rect x="3" y="11" width="18" height="3" fill="#2f7d5b" />
      <rect x="3" y="14" width="18" height="5" rx="2" fill="#fff" />
    </svg>
  );
}
