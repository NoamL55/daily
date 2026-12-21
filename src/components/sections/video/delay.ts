"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Clé localStorage du décalage de diffusion, en secondes. */
export const BROADCAST_DELAY_KEY = "daily.broadcastDelay";
export const MAX_BROADCAST_DELAY = 120;
const EVENT = "daily:broadcast-delay";

function clamp(n: number): number {
  return Number.isFinite(n) ? Math.min(MAX_BROADCAST_DELAY, Math.max(0, Math.round(n))) : 0;
}

function read(): number {
  try {
    return clamp(Number(window.localStorage.getItem(BROADCAST_DELAY_KEY) ?? 0));
  } catch {
    return 0;
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === BROADCAST_DELAY_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, onChange);
  };
}

/**
 * Décalage de diffusion choisi par l'utilisateur (0 à 120 s). Le Match Center peut retarder
 * l'affichage des événements de cette valeur pour rester synchronisé avec une diffusion TV
 * ou en ligne en retard, et ne pas se faire gâcher un but.
 * Partagé entre composants et onglets ; 0 côté serveur.
 */
export function useBroadcastDelay(): { delay: number; setDelay: (seconds: number) => void } {
  const delay = useSyncExternalStore(subscribe, read, () => 0);
  const setDelay = useCallback((seconds: number) => {
    try {
      window.localStorage.setItem(BROADCAST_DELAY_KEY, String(clamp(seconds)));
    } catch {
      // Stockage indisponible (navigation privée stricte) : le réglage ne survit pas au rechargement.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { delay, setDelay };
}

/** Un événement daté n'est montré qu'une fois le décalage écoulé. */
export function isRevealed(eventAt: number | string, delaySeconds: number, now = Date.now()): boolean {
  const t = typeof eventAt === "string" ? Date.parse(eventAt) : eventAt;
  return Number.isNaN(t) || t + delaySeconds * 1000 <= now;
}
