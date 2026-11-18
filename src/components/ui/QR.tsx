"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QR({ value, size = 180, dark = "#16233A", light = "#FFFFFF" }: { value: string; size?: number; dark?: string; light?: string }) {
  const [svg, setSvg] = useState<string>("");
  useEffect(() => {
    QRCode.toString(value, { type: "svg", margin: 1, color: { dark, light }, errorCorrectionLevel: "M" })
      .then(setSvg)
      .catch(() => setSvg(""));
  }, [value, dark, light]);
  if (!svg) return <div className="skeleton" style={{ width: size, height: size }} />;
  return (
    <div
      role="img"
      aria-label={`Código QR: ${value}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
