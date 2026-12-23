"use client";

// Lector de QR con la cámara. Usa el lector nativo del navegador cuando existe
// (Chrome en Android) y, si no, decodifica con jsQR, que funciona en cualquier
// navegador con cámara, incluido Safari en iPhone.

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { IconExternal } from "@/components/ui/icons";

type Falla = { titulo: string; detalle: string; abrirAparte?: boolean };

const enMarco = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export function CameraScanner({ onResult, onClose }: { onResult: (v: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cb = useRef(onResult);
  const [falla, setFalla] = useState<Falla | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    cb.current = onResult;
  }, [onResult]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let reloj = 0;
    let vivo = true;
    let lienzo: HTMLCanvasElement | null = null;

    // Se mira el video 10 veces por segundo, no 60. Descifrar un QR en cada
    // cuadro calienta el teléfono y come memoria, y cuando a un iPhone se le
    // acaba, Safari tira la pestaña y la recarga: ahí se perdía el turno del
    // mostrador a media venta. Con 10 se lee igual de rápido a ojo.
    const CADA_MS = 100;

    type BD = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
    const W = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BD };

    const leerConLienzo = (v: HTMLVideoElement): string | null => {
      if (!v.videoWidth) return null;
      lienzo ??= document.createElement("canvas");
      const escala = Math.min(1, 640 / v.videoWidth);
      lienzo.width = Math.round(v.videoWidth * escala);
      lienzo.height = Math.round(v.videoHeight * escala);
      const ctx = lienzo.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height);
      const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
      return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null;
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setFalla({
          titulo: "Este navegador no puede usar la cámara",
          detalle: "Abre el escáner en Chrome o Safari, o busca al cliente por su código o celular.",
        });
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
      } catch (e) {
        const nombre = (e as DOMException)?.name ?? "";
        if (nombre === "NotAllowedError" || nombre === "SecurityError") {
          setFalla(
            enMarco()
              ? {
                  titulo: "La cámara está bloqueada aquí",
                  detalle: "Estás viendo el escáner dentro de la demo. Ábrelo en su propia pestaña para usar la cámara.",
                  abrirAparte: true,
                }
              : {
                  titulo: "Tu navegador bloqueó la cámara",
                  detalle:
                    "Toca el candado junto a la dirección, permite la cámara y vuelve a intentar. En iPhone: Ajustes › Safari › Cámara › Preguntar.",
                },
          );
        } else if (nombre === "NotFoundError" || nombre === "OverconstrainedError") {
          setFalla({ titulo: "No encontramos una cámara", detalle: "Busca al cliente por su código o su celular." });
        } else if (nombre === "NotReadableError") {
          setFalla({ titulo: "Otra aplicación está usando la cámara", detalle: "Ciérrala e inténtalo de nuevo." });
        } else {
          setFalla({ titulo: "No pudimos abrir la cámara", detalle: "Busca al cliente por su código o su celular." });
        }
        return;
      }

      const v = videoRef.current;
      if (!v || !vivo) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      v.srcObject = stream;
      try {
        await v.play();
      } catch {}
      setListo(true);

      const nativo = W.BarcodeDetector ? new W.BarcodeDetector({ formats: ["qr_code"] }) : null;
      const vuelta = async () => {
        if (!vivo || !videoRef.current) return;
        try {
          let texto: string | null = null;
          if (nativo) {
            const codigos = await nativo.detect(videoRef.current);
            texto = codigos[0]?.rawValue ?? null;
          } else {
            texto = leerConLienzo(videoRef.current);
          }
          if (texto) {
            vivo = false;
            return cb.current(texto);
          }
        } catch {
          // un cuadro ilegible no detiene la lectura
        }
        reloj = window.setTimeout(() => {
          raf = requestAnimationFrame(vuelta);
        }, CADA_MS);
      };
      vuelta();
    })();

    return () => {
      vivo = false;
      clearTimeout(reloj);
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="rounded-3xl overflow-hidden bg-noche text-white">
      {falla ? (
        <div className="p-5">
          <p className="font-semibold text-[17px]">{falla.titulo}</p>
          <p className="text-white/75 text-[15px] mt-1">{falla.detalle}</p>
          {falla.abrirAparte && (
            <a
              href="/panel/escaner"
              target="_blank"
              rel="noopener noreferrer"
              className="boton boton-ambar mt-4 h-12 px-5"
            >
              <IconExternal size={18} /> Abrir en una pestaña
            </a>
          )}
        </div>
      ) : (
        <div className="relative aspect-square">
          <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-[18%] border-4 border-ambar rounded-3xl" aria-hidden />
          {!listo && <p className="absolute inset-x-0 bottom-4 text-center text-[15px] text-white/80">Abriendo la cámara…</p>}
        </div>
      )}
      <button onClick={onClose} className="w-full h-12 font-semibold bg-noche-2">
        Cerrar cámara
      </button>
    </div>
  );
}
