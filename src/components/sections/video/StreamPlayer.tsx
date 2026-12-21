"use client";

import { AlertTriangle, Maximize, PictureInPicture2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Props = {
  src: string;
  kind: "hls" | "dash";
  label: string;
  /** Description de l'autorisation de diffusion, affichée sous le lecteur. */
  rights: string;
  poster?: string;
};

type Failure = "network" | "format" | "drm" | "unsupported-dash" | "unsupported-hls";

const MESSAGES: Record<Failure, string> = {
  network: "Le flux ne répond pas (erreur réseau). Réessayez plus tard ou utilisez le diffuseur officiel.",
  format: "Ce flux est dans un format que ce navigateur ne sait pas lire.",
  drm: "Ce flux est protégé (DRM) : lecture impossible ici, utilisez le diffuseur officiel.",
  "unsupported-dash": "Ce navigateur ne lit pas le format DASH sans lecteur dédié. Utilisez le diffuseur officiel ou un autre navigateur.",
  "unsupported-hls": "Ce navigateur ne sait pas lire ce flux HLS.",
};

const noop = () => () => {};

/** Capacités du navigateur, lues côté client seulement (null au rendu serveur). */
function useNative(kind: "hls" | "dash") {
  const pip = useSyncExternalStore(noop, () => document.pictureInPictureEnabled === true, () => false);
  const support = useSyncExternalStore(
    noop,
    () => {
      const probe = document.createElement("video");
      return kind === "dash" ? (probe.canPlayType("application/dash+xml") ? "native" : "none") : probe.canPlayType("application/vnd.apple.mpegurl") ? "native" : "mse";
    },
    () => null,
  );
  return { pip, support };
}

type IosVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitSupportsFullscreen?: boolean };

/**
 * Lecteur des flux AUTORISÉS (déclarés par le propriétaire de DAILY). HLS natif quand le navigateur
 * le permet (Safari, iPhone), sinon hls.js chargé à la demande ; DASH seulement si le navigateur
 * le lit nativement. Aucune tentative de contourner une protection : un flux chiffré s'arrête net.
 */
export function StreamPlayer({ src, kind, label, rights, poster }: Props) {
  const video = useRef<IosVideo>(null);
  const shell = useRef<HTMLDivElement>(null);
  const { pip, support } = useNative(kind);
  const key = `${kind}:${src}`;
  // L'échec est rattaché au flux : changer de flux efface l'erreur sans effet supplémentaire.
  const [failed, setFailed] = useState<{ key: string; failure: Failure } | null>(null);
  const failure: Failure | null = support === "none" ? "unsupported-dash" : failed?.key === key ? failed.failure : null;

  useEffect(() => {
    const el = video.current;
    if (!el || !support || support === "none") return;
    let destroyed = false;
    let hls: { destroy(): void } | null = null;
    const setFailure = (f: Failure) => {
      if (!destroyed) setFailed({ key, failure: f });
    };

    const onError = () => {
      const code = el.error?.code;
      setFailure(code === MediaError.MEDIA_ERR_NETWORK ? "network" : "format");
    };
    const onEncrypted = () => {
      setFailure("drm");
      el.removeAttribute("src");
      el.load();
    };
    el.addEventListener("error", onError);
    el.addEventListener("encrypted", onEncrypted);

    if (support === "native") {
      el.src = src;
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (destroyed) return;
        if (!Hls.isSupported()) {
          setFailure("unsupported-hls");
          return;
        }
        // Pas de worker (CSP worker-src 'self'), pas de système de clés : un flux chiffré échoue.
        const instance = new Hls({ enableWorker: false, emeEnabled: false, lowLatencyMode: true });
        hls = instance;
        let retried = false;
        instance.on(Hls.Events.ERROR, (_event, data) => {
          if (data.type === Hls.ErrorTypes.KEY_SYSTEM_ERROR || /key|drm|decrypt/i.test(String(data.details))) {
            setFailure("drm");
            instance.destroy();
            return;
          }
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !retried) {
            retried = true;
            instance.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !retried) {
            retried = true;
            instance.recoverMediaError();
          } else {
            setFailure(data.type === Hls.ErrorTypes.NETWORK_ERROR ? "network" : "format");
            instance.destroy();
          }
        });
        instance.loadSource(src);
        instance.attachMedia(el);
      }, () => setFailure("unsupported-hls"));
    }

    return () => {
      destroyed = true;
      el.removeEventListener("error", onError);
      el.removeEventListener("encrypted", onEncrypted);
      hls?.destroy();
    };
  }, [src, kind, key, support]);

  const fullscreen = () => {
    const el = video.current;
    const box = shell.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (box?.requestFullscreen) {
      box.requestFullscreen().catch(() => el.webkitEnterFullscreen?.());
    } else {
      // iPhone : pas d'API Fullscreen sur les éléments, seulement le plein écran natif de la vidéo.
      el.webkitEnterFullscreen?.();
    }
  };

  const pictureInPicture = async () => {
    const el = video.current;
    if (!el) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await el.requestPictureInPicture();
    } catch {
      // Refus du navigateur (geste requis, vidéo pas prête) : rien à faire.
    }
  };

  return (
    <figure className="m-0">
      <div ref={shell} className="relative aspect-video w-full overflow-hidden rounded-[var(--radius-sm)] bg-black">
        <video ref={video} className="absolute inset-0 size-full" controls playsInline preload="metadata" poster={poster} aria-label={label} />
      </div>
      {failure ? (
        <p role="alert" className="mt-2 flex items-start gap-2 text-[13.5px] text-fg2">
          <AlertTriangle size={16} className="mt-0.5 flex-none" style={{ color: "var(--tone)" }} aria-hidden />
          {MESSAGES[failure]}
        </p>
      ) : null}
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 text-[12.5px] text-fg3">
          <span className="font-semibold text-fg2">{label}</span> · Diffusion autorisée : {rights}
        </span>
        <span className="flex flex-none gap-2">
          <button type="button" onClick={fullscreen} className="pressable glass-clear inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold text-fg2">
            <Maximize size={14} aria-hidden /> Plein écran
          </button>
          {pip ? (
            <button type="button" onClick={() => void pictureInPicture()} className="pressable glass-clear inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold text-fg2">
              <PictureInPicture2 size={14} aria-hidden /> Image dans l&apos;image
            </button>
          ) : null}
        </span>
      </figcaption>
    </figure>
  );
}
