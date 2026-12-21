"use client";

import { ImageOff } from "lucide-react";
import { useState } from "react";
import type { ImageRef } from "@/lib/schema/briefing";

type Props = {
  image?: ImageRef | null;
  className?: string;
  /** Affiche le crédit en surimpression (obligatoire pour les images sous licence). */
  credit?: boolean;
  priority?: boolean;
  fit?: "cover" | "contain";
  fallbackLabel?: string;
  /** Petite vignette : le repli n'affiche que le pictogramme. */
  small?: boolean;
  /** Repli sans texte ni pictogramme, pour une image placée derrière du texte. */
  quiet?: boolean;
};

/**
 * Photographie avec chargement différé et repli élégant : si l'image manque ou
 * ne se charge pas, on montre une surface teintée par la rubrique, jamais une icône cassée.
 * Le conteneur impose ses dimensions : aucune image ne décale la page en arrivant.
 */
export function Photo({ image, className = "", credit = true, priority, fit = "cover", fallbackLabel, small, quiet }: Props) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const missing = !image || failed;
  return (
    <div className={`relative overflow-hidden bg-fill ${className}`}>
      {missing ? (
        <div className="absolute inset-0 grid place-items-center" style={{ background: "radial-gradient(120% 120% at 0% 0%, color-mix(in srgb, var(--tone) 42%, transparent), transparent 60%), radial-gradient(100% 100% at 100% 100%, color-mix(in srgb, var(--accent-2) 30%, transparent), transparent 60%), var(--fill)" }} role="img" aria-label={image?.alt ?? fallbackLabel ?? "Aucune photographie disponible"}>
          <span className={`flex-col items-center gap-1.5 px-4 text-center text-[12px] text-fg3 ${quiet ? "hidden" : "flex"}`}>
            <ImageOff size={small ? 18 : 22} aria-hidden />
            {small ? null : failed ? "Photographie indisponible" : (fallbackLabel ?? "Pas de photographie autorisée")}
          </span>
        </div>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- images distantes arbitraires fournies par le briefing : pas d'optimisation payante */}
          <img
            src={image.url}
            alt={image.alt}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            ref={(el) => {
              if (el?.complete && el.naturalWidth > 0) setLoaded(true);
            }}
            className={`absolute inset-0 size-full transition-opacity duration-500 ${fit === "contain" ? "object-contain" : "object-cover"} ${loaded ? "opacity-100" : "opacity-0"}`}
          />
          {image.kind === "illustration" ? (
            <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] font-semibold text-white/95 backdrop-blur-sm" title="Image du sujet, pas une photographie de l'événement">Illustration</span>
          ) : null}
          {credit && image.credit ? (
            <span className="absolute right-2 top-2 max-w-[70%] truncate rounded-full bg-black/45 px-2 py-0.5 text-[10.5px] text-white/90 backdrop-blur-sm" title={[image.credit, image.license].filter(Boolean).join(" — ")}>
              © {image.credit}{image.license ? ` · ${image.license}` : ""}
            </span>
          ) : null}
        </>
      )}
    </div>
  );
}
