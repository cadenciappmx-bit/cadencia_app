"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { IconBack, IconExternal, IconStar } from "@/components/ui/icons";

const LABELS = ["", "Mala", "Regular", "Bien", "Muy bien", "¡Excelente!"];

export default function OpinarPage() {
  const { db, meId, addReview } = useStore();
  const b = db.business;
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState<null | "google" | "privada">(null);

  // Decisión del documento: buenas → Google; malas → solo al negocio.
  // Ajuste disponible: pedir reseña a todos.
  const good = rating >= b.reviews.threshold || b.reviews.askEveryoneForGoogle;

  const rate = (n: number) => {
    setRating(n);
    if (n >= b.reviews.threshold || b.reviews.askEveryoneForGoogle) {
      addReview({ customerId: meId ?? undefined, rating: n, sentToGoogle: true });
      setDone("google");
    }
  };

  const sendPrivate = (e: React.FormEvent) => {
    e.preventDefault();
    addReview({ customerId: meId ?? undefined, rating, comment: comment.trim() || undefined, sentToGoogle: false });
    setDone("privada");
  };

  return (
    <div className="px-5 pt-5">
      <Link href={`/l/${b.slug}`} className="inline-flex items-center gap-2 text-pizarra h-11 -ml-1 px-1">
        <IconBack size={20} /> {b.name}
      </Link>

      {done === "privada" ? (
        <div className="py-10 text-center anim-sube">
          <div className="text-5xl">🙏</div>
          <h1 className="text-2xl font-bold mt-4">Gracias por decírnoslo</h1>
          <p className="text-pizarra mt-2">
            Tu comentario le llegó directo al equipo de {b.name}. Lo vamos a atender.
          </p>
          <Link href={`/l/${b.slug}`} className="mt-8 inline-flex h-14 px-8 items-center rounded-full bg-noche text-white font-semibold">
            Volver
          </Link>
        </div>
      ) : (
        <>
          <h1 className="text-[26px] font-bold leading-tight mt-3">¿Cómo estuvo tu visita?</h1>
          <p className="text-pizarra mt-1">Un toque y listo.</p>

          <div className="mt-8 flex justify-between" role="radiogroup" aria-label="Calificación">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} ${n === 1 ? "estrella" : "estrellas"}`}
                onClick={() => rate(n)}
                className={`size-14 grid place-items-center rounded-full transition-transform active:scale-90 ${
                  n <= rating ? "text-ambar" : "text-linea"
                }`}
              >
                <IconStar size={44} filled={n <= rating} />
              </button>
            ))}
          </div>
          <div className="text-center h-7 mt-2 font-semibold">{LABELS[rating]}</div>

          {done === "google" && good && (
            <div className="mt-6 rounded-3xl bg-crema p-5 text-center anim-sube">
              <div className="font-bold text-lg">¡Qué gusto! ¿Nos ayudas con una reseña?</div>
              <p className="text-pizarra text-[15px] mt-1">Así más personas conocen {b.name}.</p>
              <a
                href={b.googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 h-14 rounded-full bg-noche text-white font-semibold flex items-center justify-center gap-2"
              >
                Califícanos en Google <IconExternal size={18} />
              </a>
              <Link href={`/l/${b.slug}`} className="mt-2 h-12 flex items-center justify-center text-pizarra">
                Ahora no
              </Link>
            </div>
          )}

          {rating > 0 && !good && (
            <form onSubmit={sendPrivate} className="mt-6 anim-sube">
              <label htmlFor="mejorar" className="block font-semibold mb-2">
                ¿Qué podemos mejorar?
              </label>
              <textarea
                id="mejorar"
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Cuéntanos qué pasó"
                className="input resize-none"
              />
              <p className="text-sm text-pizarra mt-2">Solo lo verá el equipo de {b.name}.</p>
              <button type="submit" className="mt-4 w-full h-14 rounded-full bg-noche text-white font-semibold">
                Enviar
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
