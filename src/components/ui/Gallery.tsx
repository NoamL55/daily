"use client";

import { ChevronLeft, ChevronRight, Expand, ExternalLink, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { focusPosition, licenseUrl, wikimediaSrcSet } from "@/lib/media/keys";
import type { ImageRef } from "@/lib/schema/briefing";
import { Photo } from "./Photo";

type Props = {
  images: ImageRef[];
  /** Nom accessible de la galerie (« Images de l'article »). */
  label?: string;
  className?: string;
};

/**
 * Galerie de vignettes avec visionneuse plein écran.
 * - <dialog> natif en mode modal : focus piégé dans la visionneuse, Échap ferme, le focus revient sur la vignette ;
 * - navigation : flèches du clavier, boutons, glisser du doigt (swipe horizontal) ;
 * - crédit, licence et page d'origine toujours visibles en plein écran.
 */
export function Gallery({ images, label = "Galerie d'images", className = "" }: Props) {
  const list = useMemo(() => images.filter((i) => i?.url), [images]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [index, setIndex] = useState<number | null>(null);
  const indexRef = useRef<number | null>(null);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const count = list.length;

  const open = (i: number) => {
    setIndex(i);
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  };
  const close = () => dialogRef.current?.close();
  const go = useCallback((delta: number) => setIndex((i) => (i === null ? i : (i + delta + count) % count)), [count]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const onClose = () => {
      const i = indexRef.current;
      setIndex(null);
      if (i !== null) triggerRefs.current[i]?.focus();
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  // Précharge les images voisines pour une navigation instantanée.
  useEffect(() => {
    if (index === null || count < 2) return;
    for (const n of [index + 1, index - 1]) {
      const img = list[(n + count) % count];
      const src = wikimediaSrcSet(img.url)?.src ?? img.url;
      const pre = new Image();
      pre.referrerPolicy = "no-referrer";
      pre.src = src;
    }
  }, [index, count, list]);

  if (!count) return null;
  const current = index === null ? null : list[index];
  const thumbs = current ? wikimediaSrcSet(current.url) : null;
  const license = current ? licenseUrl(current.license) : null;
  const source = current?.source && /^https:\/\//i.test(current.source) ? current.source : null;

  return (
    <section aria-label={label} className={className}>
      <ul className={`grid gap-2 ${count === 1 ? "grid-cols-1" : count === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
        {list.map((img, i) => (
          <li key={`${img.url}-${i}`}>
            <button
              type="button"
              ref={(el) => {
                triggerRefs.current[i] = el;
              }}
              onClick={() => open(i)}
              className="pressable group relative block w-full overflow-hidden rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-offset-2"
              aria-label={`Agrandir l'image ${i + 1} sur ${count} : ${img.alt}`}
            >
              <Photo image={img} credit={false} sizes="(min-width: 640px) 33vw, 50vw" className="aspect-[4/3]" />
              <span className="absolute bottom-2 right-2 grid size-7 place-items-center rounded-full bg-black/50 text-white backdrop-blur-sm" aria-hidden>
                <Expand size={14} />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={label}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            go(1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            go(-1);
          }
        }}
        onClick={(e) => {
          // Clic sur le fond (hors image et commandes) : fermeture.
          if (e.target === e.currentTarget) close();
        }}
      >
        {current ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))]">
              <span className="num text-[13px] text-white/75" aria-live="polite">{index! + 1} / {count}</span>
              <button type="button" onClick={close} autoFocus className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Fermer la visionneuse">
                <X size={22} aria-hidden />
              </button>
            </div>

            <div
              className="relative min-h-0 flex-1 touch-pan-y select-none"
              onPointerDown={(e) => {
                swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
              }}
              onPointerUp={(e) => {
                const s = swipe.current;
                swipe.current = null;
                if (!s || s.id !== e.pointerId) return;
                const dx = e.clientX - s.x;
                const dy = e.clientY - s.y;
                if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
              }}
              onPointerCancel={() => {
                swipe.current = null;
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- image distante sous licence, affichée telle quelle */}
              <img
                key={current.url}
                src={thumbs?.src ?? current.url}
                srcSet={thumbs?.srcSet}
                sizes="100vw"
                alt={current.alt}
                referrerPolicy="no-referrer"
                draggable={false}
                style={{ objectPosition: focusPosition(current.focus) }}
                className="absolute inset-0 size-full object-contain"
              />
              {count > 1 ? (
                <>
                  <button type="button" onClick={() => go(-1)} className="absolute left-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 hover:bg-black/65" aria-label="Image précédente">
                    <ChevronLeft size={24} aria-hidden />
                  </button>
                  <button type="button" onClick={() => go(1)} className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 hover:bg-black/65" aria-label="Image suivante">
                    <ChevronRight size={24} aria-hidden />
                  </button>
                </>
              ) : null}
            </div>

            <div className="space-y-1 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 text-[13px] leading-snug">
              {current.caption ? <p className="text-white/90">{current.caption}</p> : null}
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-white/70">
                {current.kind === "illustration" ? <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white">Illustration</span> : null}
                {current.credit ? <span>Crédit : {current.credit}</span> : null}
                {current.license ? (
                  license ? (
                    <a href={license} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Licence : {current.license}</a>
                  ) : (
                    <span>Licence : {current.license}</span>
                  )
                ) : null}
                {source ? (
                  <a href={source} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
                    Source de l&apos;image <ExternalLink size={11} aria-hidden />
                  </a>
                ) : null}
              </p>
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
