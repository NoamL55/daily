"use client";

import { ImageOff } from "lucide-react";
import { useState } from "react";
import { focusPosition, licenseUrl, wikimediaSrcSet } from "@/lib/media/keys";
import type { ImageRef } from "@/lib/schema/briefing";

type Props = {
  image?: ImageRef | null;
  /** Images de secours essayées dans l'ordre si la précédente ne se charge pas. */
  fallbacks?: Array<ImageRef | null | undefined>;
  className?: string;
  /** Affiche le crédit en surimpression (obligatoire pour les images sous licence). */
  credit?: boolean;
  /**
   * Crédit cliquable (page d'origine et licence). À n'activer que hors d'un lien :
   * une carte entièrement cliquable ne peut pas contenir d'autre lien.
   */
  creditLinks?: boolean;
  priority?: boolean;
  fit?: "cover" | "contain";
  /** Cadrage CSS (object-position). Par défaut : selon image.focus (« face » → visage dans le tiers haut). */
  position?: string;
  /** Tailles d'affichage pour le choix de la vignette (attribut sizes). */
  sizes?: string;
  /** Léger zoom au survol sur ordinateur (désactivé si l'utilisateur limite les animations). */
  hoverZoom?: boolean;
  fallbackLabel?: string;
  /** Petite vignette : le repli n'affiche que le pictogramme. */
  small?: boolean;
  /** Repli sans texte ni pictogramme, pour une image placée derrière du texte. */
  quiet?: boolean;
};

/**
 * Photographie avec chargement différé et repli élégant : si l'image manque ou ne se charge pas, on
 * essaie les images de secours, puis on montre une surface teintée par la rubrique, jamais une icône cassée.
 * Le conteneur impose ses dimensions : aucune image ne décale la page en arrivant.
 */
export function Photo({ image, fallbacks, className = "", credit = true, creditLinks = false, priority, fit = "cover", position, sizes, hoverZoom, fallbackLabel, small, quiet }: Props) {
  const chain = [image, ...(fallbacks ?? [])].filter((i): i is ImageRef => Boolean(i?.url));
  const chainKey = chain.map((i) => i.url).join("\n");
  // L'état suit la liste d'URL : une nouvelle image repart de zéro (pas d'état « échec » hérité).
  const [state, setState] = useState({ chainKey, index: 0, loaded: false });
  const current = state.chainKey === chainKey ? state : { chainKey, index: 0, loaded: false };
  if (current !== state) setState(current);

  const shown = chain[current.index];
  const failed = chain.length > 0 && !shown;
  const missing = !shown;
  const thumbs = shown ? wikimediaSrcSet(shown.url) : null;
  const objectPosition = position ?? focusPosition(shown?.focus);
  const zoom = (hoverZoom ?? (fit === "cover" && !small)) && !missing;
  const license = shown ? licenseUrl(shown.license) : null;
  const sourceLink = shown?.source && /^https:\/\//i.test(shown.source) ? shown.source : null;

  const markLoaded = () => setState((s) => (s.chainKey === chainKey && !s.loaded ? { ...s, loaded: true } : s));
  const next = () => setState((s) => (s.chainKey === chainKey ? { ...s, index: s.index + 1, loaded: false } : s));

  return (
    <div className={`group/photo relative overflow-hidden bg-fill ${className}`}>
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
            key={shown.url}
            src={thumbs?.src ?? shown.url}
            srcSet={thumbs?.srcSet}
            sizes={thumbs ? (sizes ?? (small ? "128px" : "(min-width: 1024px) 50vw, 100vw")) : undefined}
            alt={shown.alt}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={markLoaded}
            onError={next}
            ref={(el) => {
              if (el?.complete && el.naturalWidth > 0) markLoaded();
            }}
            style={objectPosition ? { objectPosition } : undefined}
            className={`absolute inset-0 size-full ${fit === "contain" ? "object-contain" : "object-cover"} transition-[opacity,scale] duration-700 ease-out motion-reduce:transition-none ${current.loaded ? "scale-100 opacity-100" : "scale-[1.02] opacity-0 motion-reduce:scale-100"} ${zoom ? "[@media(hover:hover)_and_(pointer:fine)]:group-hover/photo:scale-[1.035] motion-reduce:group-hover/photo:!scale-100" : ""}`}
          />
          {shown.kind === "illustration" ? (
            <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] font-semibold text-white/95 backdrop-blur-sm" title={shown.caption ?? "Image du sujet, pas une photographie de l'événement"}>Illustration</span>
          ) : null}
          {credit && shown.credit ? (
            creditLinks && (sourceLink || license) ? (
              <span className={`absolute right-2 top-2 flex ${shown.kind === "illustration" ? "max-w-[calc(100%-6.25rem)]" : "max-w-[75%]"} flex-wrap items-center justify-end gap-x-1 break-words rounded-xl bg-black/55 px-2 py-0.5 text-[10.5px] text-white/90 backdrop-blur-sm`}>
                {sourceLink ? (
                  <a href={sourceLink} target="_blank" rel="noopener noreferrer" className="min-w-0 break-words underline-offset-2 hover:underline" aria-label={`Source de l'image : ${shown.credit}`}>© {shown.credit}</a>
                ) : (
                  <span className="min-w-0 break-words">© {shown.credit}</span>
                )}
                {shown.license ? (
                  license ? (
                    <a href={license} target="_blank" rel="noopener noreferrer" className="flex-none underline-offset-2 hover:underline" aria-label={`Licence ${shown.license}`}>· {shown.license}</a>
                  ) : (
                    <span className="flex-none">· {shown.license}</span>
                  )
                ) : null}
              </span>
            ) : (
              <span className={`absolute right-2 top-2 ${shown.kind === "illustration" ? "max-w-[calc(100%-6.25rem)]" : "max-w-[70%]"} break-words rounded-xl bg-black/55 px-2 py-0.5 text-[10.5px] text-white/90 backdrop-blur-sm`} title={[shown.credit, shown.license].filter(Boolean).join(" — ")}>
                © {shown.credit}{shown.license ? ` · ${shown.license}` : ""}
              </span>
            )
          ) : null}
        </>
      )}
    </div>
  );
}
