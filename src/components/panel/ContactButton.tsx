"use client";

import { useStore } from "@/lib/store";
import { contactedRecently, daysBetween, waLink, whatsappMessage, type CustomerStats } from "@/lib/analytics";
import type { ContactReason, CustomerPackage } from "@/lib/types";
import { IconWhats } from "@/components/ui/icons";

// Botón de WhatsApp personal: abre el WhatsApp del negocio con el mensaje
// ya escrito y registra el contacto. Uno por uno, sin envíos masivos.
export function ContactButton({
  stats,
  reason,
  compact,
  pkg,
}: {
  stats: CustomerStats;
  reason: ContactReason;
  compact?: boolean;
  pkg?: CustomerPackage;
}) {
  const { db, logContact, undoContact } = useStore();
  const recent = contactedRecently(stats);
  const text = whatsappMessage(db.business, stats, reason, pkg);

  if (recent && stats.lastContact) {
    const d = daysBetween(new Date(stats.lastContact.at), new Date());
    return (
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs text-exito bg-exito/10 rounded-full px-2.5 py-1 font-semibold whitespace-nowrap">
          Contactado {d === 0 ? "hoy" : `hace ${d} ${d === 1 ? "día" : "días"}`}
        </span>
        {d === 0 && (
          <button
            onClick={() => undoContact(stats.customer.id)}
            className="text-xs text-pizarra underline h-8"
            title="Si al final no enviaste el mensaje"
          >
            No se envió
          </button>
        )}
      </div>
    );
  }

  return (
    <a
      href={waLink(stats.customer.phone, text)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => logContact({ customerId: stats.customer.id, channel: "whatsapp", reason, by: "Dueño" })}
      className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1f8f4e] text-white font-semibold ${
        compact ? "size-11" : "h-11 px-4"
      }`}
      aria-label={`Escribir por WhatsApp a ${stats.customer.name}`}
    >
      <IconWhats size={20} />
      {!compact && <span className="text-sm">WhatsApp</span>}
    </a>
  );
}
