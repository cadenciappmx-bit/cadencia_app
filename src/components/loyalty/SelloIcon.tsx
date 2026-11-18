// Los dibujos que puede llevar cada sello de la tarjeta. Son figuras macizas
// y simples a propósito: se ven a 20 px en el celular del cliente.

import type { SelloId } from "@/lib/sellos";

const P = (props: React.SVGProps<SVGPathElement>) => <path {...props} />;

export function SelloIcon({ id, size = 24, className }: { id: SelloId; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      {FIGURAS[id]}
    </svg>
  );
}

const FIGURAS: Record<SelloId, React.ReactNode> = {
  punto: <circle cx="12" cy="12" r="8" />,
  taza: (
    <>
      <P d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z" />
      <P d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17v-2h1.5a.5.5 0 0 0 0-1H17v-2Z" />
      <rect x="6.6" y="3" width="1.6" height="4" rx=".8" />
      <rect x="11.2" y="3" width="1.6" height="4" rx=".8" />
    </>
  ),
  pan: (
    <>
      <P d="M3.6 16.6C3.6 11.9 7.4 8 12 8s8.4 3.9 8.4 8.6c0 1-.8 1.8-1.8 1.8H5.4c-1 0-1.8-.8-1.8-1.8Z" />
      <P d="M9.2 10.9 7.4 14m6-3.1L11.6 14m6-3.1L15.8 14" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity=".6" />
    </>
  ),
  cubiertos: (
    <>
      <P d="M6 3c-.6 0-1 .4-1 1v4a2.5 2.5 0 0 0 1.7 2.4V20a1.3 1.3 0 0 0 2.6 0v-9.6A2.5 2.5 0 0 0 11 8V4a1 1 0 1 0-2 0v3.2h-.6V4a1 1 0 1 0-2 0v3.2H6V4c0-.6-.4-1-1-1Z" transform="translate(1)" />
      <P d="M17.2 3c1.6 0 2.6 2 2.6 5.2 0 2.4-.7 3.8-1.8 4.3V20a1.3 1.3 0 0 1-2.6 0V3.9c0-.5.5-.9 1.8-.9Z" />
    </>
  ),
  tijeras: (
    <>
      <circle cx="6.5" cy="18" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17.5" cy="18" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <P d="M8 16 18 3.5M16 16 6 3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  flor: (
    <>
      <circle cx="12" cy="5.4" r="3.4" />
      <circle cx="18.3" cy="10" r="3.4" />
      <circle cx="15.9" cy="17.4" r="3.4" />
      <circle cx="8.1" cy="17.4" r="3.4" />
      <circle cx="5.7" cy="10" r="3.4" />
      <circle cx="12" cy="11.6" r="3.2" />
    </>
  ),
  corazon: <P d="M12 20.5S3.5 15 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8C20.5 15 12 20.5 12 20.5Z" />,
  estrella: <P d="m12 2.8 2.8 5.9 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4L2.8 9.6l6.4-.9L12 2.8Z" />,
  huella: (
    <>
      <ellipse cx="7" cy="8.2" rx="2.2" ry="2.9" />
      <ellipse cx="12" cy="6.4" rx="2.3" ry="3" />
      <ellipse cx="17" cy="8.2" rx="2.2" ry="2.9" />
      <P d="M12 11.2c3 0 5.4 2.4 5.4 5 0 2-1.6 3.3-3.4 3.3-1 0-1.4-.4-2-.4s-1 .4-2 .4c-1.8 0-3.4-1.3-3.4-3.3 0-2.6 2.4-5 5.4-5Z" />
    </>
  ),
  pesa: (
    <>
      <rect x="2" y="9" width="3" height="6" rx="1" />
      <rect x="19" y="9" width="3" height="6" rx="1" />
      <rect x="5.5" y="7.2" width="3.2" height="9.6" rx="1.3" />
      <rect x="15.3" y="7.2" width="3.2" height="9.6" rx="1.3" />
      <rect x="8.3" y="10.4" width="7.4" height="3.2" />
    </>
  ),
  auto: (
    <>
      <P d="M3.4 12.6 5.2 7.8A2.6 2.6 0 0 1 7.6 6h8.8a2.6 2.6 0 0 1 2.4 1.8l1.8 4.8v4.2c0 .6-.4 1-1 1h-1.4c-.6 0-1-.4-1-1v-.9H6.8v.9c0 .6-.4 1-1 1H4.4c-.6 0-1-.4-1-1v-4.2Z" />
      <circle cx="7.4" cy="13.6" r="1.5" fill="#fff" opacity=".6" />
      <circle cx="16.6" cy="13.6" r="1.5" fill="#fff" opacity=".6" />
    </>
  ),
  bolsa: (
    <>
      <P d="M4.6 8h14.8l-1.1 11.4a1.8 1.8 0 0 1-1.8 1.6H7.5a1.8 1.8 0 0 1-1.8-1.6L4.6 8Z" />
      <P d="M8.4 8V6.6a3.6 3.6 0 0 1 7.2 0V8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  cruz: <P d="M9.4 2.6h5.2v6.8h6.8v5.2h-6.8v6.8H9.4v-6.8H2.6V9.4h6.8V2.6Z" />,
  pie: (
    <>
      <ellipse cx="11.2" cy="12.4" rx="4.8" ry="3.9" />
      <ellipse cx="12.4" cy="18.4" rx="3" ry="2.6" />
      <P d="M7.6 13.2c.6 2.4 1.6 3.8 3.4 4.6l2.4-1c-1.8-1-3-2.6-3.4-4.6l-2.4 1Z" />
      <ellipse cx="6.6" cy="7.2" rx="1.7" ry="2.1" transform="rotate(-18 6.6 7.2)" />
      <ellipse cx="10.4" cy="5.7" rx="1.5" ry="1.9" />
      <ellipse cx="13.8" cy="5.6" rx="1.3" ry="1.7" />
      <ellipse cx="16.5" cy="6.6" rx="1.1" ry="1.4" />
    </>
  ),
};
