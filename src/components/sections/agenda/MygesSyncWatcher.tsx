"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { keepOffline } from "@/lib/offline";

export const SYNC_POLL_MS = 3_000;
export const SYNC_POLL_LIMIT_MS = 60_000;

type Snapshot = { lastSyncAt: string | null; status: string | null; lastError: string | null };

/** Vrai si l'état renvoyé par l'API montre qu'une synchro s'est terminée depuis le rendu (réussie ou non). */
export function syncFinished(before: Snapshot, after: Partial<Snapshot>): boolean {
  if ((after.lastSyncAt ?? null) !== before.lastSyncAt) return true;
  if ((after.status ?? null) !== before.status) return true;
  return (after.lastError ?? null) !== before.lastError;
}

/**
 * Petit indicateur « Synchronisation en cours… » : la synchro MyGES tourne côté serveur après l'envoi de la page.
 * Interroge GET /api/v1/myges toutes les 3 s pendant au plus 60 s, puis rafraîchit la page dès que la synchro est finie.
 */
export function MygesSyncWatcher({ lastSyncAt, status, lastError }: Snapshot) {
  const router = useRouter();
  const [state, setState] = useState<"running" | "done" | "timeout">("running");

  useEffect(() => {
    const before = { lastSyncAt, status, lastError };
    const started = Date.now();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      if (stopped) return;
      try {
        const res = await fetch("/api/v1/myges", { cache: "no-store", headers: { Accept: "application/json" } });
        if (res.ok && syncFinished(before, (await res.json()) as Partial<Snapshot>)) {
          if (stopped) return;
          setState("done");
          router.refresh();
          keepOffline(["/planning", "/agenda", "/ecole?vue=planning"]);
          return;
        }
      } catch {
        // Réseau indisponible : on réessaie au prochain tour.
      }
      if (stopped) return;
      if (Date.now() - started >= SYNC_POLL_LIMIT_MS) {
        setState("timeout");
        return;
      }
      timer = setTimeout(poll, SYNC_POLL_MS);
    }
    timer = setTimeout(poll, SYNC_POLL_MS);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [lastSyncAt, status, lastError, router]);

  if (state === "done") return null;
  return (
    <p role="status" aria-live="polite" className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3 py-1 text-[12.5px] text-fg2">
      <RefreshCw size={13} className={state === "running" ? "animate-spin" : ""} aria-hidden />
      {state === "running" ? "Synchronisation MyGES en cours…" : "Synchronisation MyGES plus longue que prévu : les données affichées sont celles de la dernière synchro."}
    </p>
  );
}
