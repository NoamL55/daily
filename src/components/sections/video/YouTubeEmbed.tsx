"use client";

import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = {
  videoId: string;
  title: string;
  className?: string;
  /** Libellé sous la vignette avant lecture (chaîne, date…). */
  caption?: string;
};

const ORIGIN = "https://www.youtube-nocookie.com";
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Lecteur YouTube officiel en mode « nocookie », conforme aux règles d'intégration :
 * vignette + bouton d'abord, iframe créée seulement au clic, ratio 16:9, 200×200 minimum,
 * rien n'est superposé au lecteur une fois chargé et la vidéo est mise en pause dès qu'elle
 * n'est plus visible. Le lecteur lui-même n'est jamais modifié.
 */
export function YouTubeEmbed({ videoId, title, className = "", caption }: Props) {
  const [active, setActive] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active || !box.current) return;
    const pause = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: [] }), ORIGIN);
    const io = new IntersectionObserver(([entry]) => {
      if (entry && !entry.isIntersecting) pause();
    });
    io.observe(box.current);
    const onHide = () => {
      if (document.visibilityState === "hidden") pause();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [active]);

  if (!VIDEO_ID.test(videoId)) return null;

  const params = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0", enablejsapi: "1" });
  if (typeof window !== "undefined") params.set("origin", window.location.origin);

  return (
    <div ref={box} className={`relative aspect-video w-full min-w-[200px] overflow-hidden rounded-[inherit] bg-black ${className}`} style={{ minHeight: 200 }}>
      {active ? (
        <iframe
          ref={frame}
          src={`${ORIGIN}/embed/${videoId}?${params.toString()}`}
          title={title}
          className="absolute inset-0 size-full border-0"
          allow="encrypted-media; picture-in-picture; fullscreen; autoplay"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button type="button" onClick={() => setActive(true)} className="group absolute inset-0 size-full text-left" aria-label={`Lire la vidéo : ${title}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- vignette officielle YouTube, chargée à la demande */}
          <img src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
          <span className="photo-scrim absolute inset-0" aria-hidden />
          <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white backdrop-blur-sm transition-transform group-hover:scale-105 group-active:scale-95" aria-hidden>
            <Play size={28} fill="currentColor" className="translate-x-[2px]" />
          </span>
          <span className="on-photo absolute inset-x-0 bottom-0 p-3">
            <span className="clamp-2 text-[14px] font-semibold leading-snug">{title}</span>
            {caption ? <span className="muted mt-0.5 block text-[12px]">{caption}</span> : null}
          </span>
        </button>
      )}
    </div>
  );
}
