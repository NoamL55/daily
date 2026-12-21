"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { PauseCircle, RefreshCw } from "lucide-react";

function label(seconds: number): string {
  if (seconds >= 120) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s ? `${m} min ${s} s` : `${m} min`;
  }
  return `${seconds} s`;
}

/**
 * Relit la page côté serveur à intervalle régulier, uniquement quand l'onglet est visible.
 * Le serveur sert le cache partagé : cela ne multiplie pas les appels au fournisseur.
 */
export function LiveRefresher({ intervalMs, className = "" }: { intervalMs: number; className?: string }) {
  const router = useRouter();
  const total = Math.max(15, Math.round(intervalMs / 1000));
  const [remaining, setRemaining] = useState(total);
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();
  const remainingRef = useRef(total);

  const refresh = useCallback(() => {
    remainingRef.current = total;
    setRemaining(total);
    startTransition(() => router.refresh());
  }, [router, total]);

  useEffect(() => {
    remainingRef.current = total;
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const start = () => {
      stop();
      timer = setInterval(() => {
        remainingRef.current -= 1;
        if (remainingRef.current <= 0) refresh();
        else setRemaining(remainingRef.current);
      }, 1000);
    };
    const onVisibility = () => {
      const isHidden = document.visibilityState !== "visible";
      setHidden(isHidden);
      if (isHidden) stop();
      else start();
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh, total]);

  return (
    <div className={`well inline-flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 text-[12.5px] text-fg2 ${className}`} aria-live="off">
      {hidden ? (
        <span className="inline-flex items-center gap-1.5 text-fg3"><PauseCircle size={14} aria-hidden />Actualisation suspendue tant que l'onglet est masqué</span>
      ) : (
        <span className="num" suppressHydrationWarning>{pending ? "Actualisation…" : `Prochaine actualisation dans ${label(remaining)}`}</span>
      )}
      <button type="button" onClick={refresh} disabled={pending} className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-2.5 py-1 font-semibold text-fg disabled:opacity-60">
        <RefreshCw size={13} aria-hidden className={pending ? "animate-spin" : ""} />Actualiser
      </button>
    </div>
  );
}
