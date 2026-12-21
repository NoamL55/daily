"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GraduationCap, RefreshCw, TriangleAlert } from "lucide-react";
import type { AccountStatus } from "@/lib/myges/sync";
import { formatDateTime, relativeTime } from "@/lib/time";

const SETTINGS = "/reglages/integrations/myges";

/** Lit le message d'erreur d'une réponse de l'API (champ `error`, détails éventuels). */
export async function apiErrorMessage(res: Response, fallback: string): Promise<{ message: string; details: string[] }> {
  try {
    const body = (await res.json()) as { error?: unknown; details?: unknown };
    return { message: typeof body.error === "string" ? body.error : fallback, details: Array.isArray(body.details) ? body.details.filter((d): d is string => typeof d === "string") : [] };
  } catch {
    return { message: fallback, details: [] };
  }
}

/** Bouton « Actualiser » : synchro MyGES manuelle, avec gestion du 429 et des erreurs. */
export function MygesRefreshButton({ onDone, className = "" }: { onDone?: (message: string) => void; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);

  async function refresh() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/myges/sync", { method: "POST", headers: { "Content-Type": "application/json" } });
      if (res.ok) {
        const r = (await res.json()) as { added: number; changed: number; cancelled: number; partial: string[] };
        const text = `Synchronisé : ${r.added} ajouté${r.added > 1 ? "s" : ""}, ${r.changed} modifié${r.changed > 1 ? "s" : ""}, ${r.cancelled} annulé${r.cancelled > 1 ? "s" : ""}${r.partial.length ? ` (données partielles : ${r.partial.join(", ")})` : ""}`;
        setMessage({ text, bad: false });
        onDone?.(text);
        router.refresh();
      } else {
        const { message: m } = await apiErrorMessage(res, res.status === 429 ? "Actualisation déjà faite récemment" : "Synchronisation impossible");
        setMessage({ text: res.status === 401 ? "Session DAILY expirée : reconnecte-toi." : m, bad: true });
        if (res.status === 502) router.refresh();
      }
    } catch {
      setMessage({ text: "Réseau indisponible : réessaie plus tard.", bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <button type="button" onClick={refresh} disabled={busy} className="pressable inline-flex h-9 items-center gap-1.5 rounded-full bg-fill2 px-3.5 text-[13.5px] font-semibold disabled:opacity-60">
        <RefreshCw size={14} className={busy ? "animate-spin" : ""} aria-hidden />
        {busy ? "Actualisation" : "Actualiser"}
      </button>
      <span role="status" aria-live="polite" className={`text-[12.5px] ${message?.bad ? "text-bad" : "text-fg3"}`}>{message?.text ?? ""}</span>
    </span>
  );
}

/** Bandeau d'état MyGES affiché en tête de l'agenda. */
export function MygesBanner({ status, databaseReady }: { status: AccountStatus | null; databaseReady: boolean }) {
  if (!databaseReady) return null;
  if (!status || status.status === "disconnected") {
    return (
      <div className="well mb-3 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[14px]">
        <span className="inline-flex items-center gap-2"><GraduationCap size={16} className="text-fg3" aria-hidden /><strong className="font-semibold">MyGES non connecté.</strong> Les cours ne sont pas importés.</span>
        <Link href={SETTINGS} className="pressable rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold">Connecter MyGES</Link>
      </div>
    );
  }
  const alert =
    status.status === "expired"
      ? { color: "var(--bad)", text: "Reconnexion MyGES nécessaire", hint: "Le jeton de session a expiré : les cours affichés datent de la dernière synchronisation." }
      : status.expiresSoon
        ? { color: "var(--warn)", text: "La connexion MyGES expire bientôt", hint: status.tokenExpiresAt ? `Expiration le ${formatDateTime(status.tokenExpiresAt)} : reconnecte-toi pour ne pas interrompre la synchronisation.` : "" }
        : status.status === "error"
          ? { color: "var(--warn)", text: "Dernière synchronisation en échec", hint: status.lastError ?? "" }
          : null;
  return (
    <div className="well mb-3 px-4 py-3 text-[14px]" style={alert ? { boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${alert.color} 45%, transparent)` } : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex min-w-0 items-center gap-2">
          <GraduationCap size={16} className="flex-none text-fg3" aria-hidden />
          <span className="min-w-0">
            MyGES · dernière synchronisation <span className="font-semibold" title={status.lastSyncAt ? formatDateTime(status.lastSyncAt) : undefined}>{status.lastSyncAt ? `${relativeTime(status.lastSyncAt)} (${formatDateTime(status.lastSyncAt)})` : "jamais"}</span>
          </span>
        </span>
        {status.status !== "expired" ? <MygesRefreshButton /> : null}
      </div>
      {alert ? (
        <div role="alert" className="mt-2 flex flex-wrap items-start justify-between gap-2">
          <span className="inline-flex items-start gap-2">
            <TriangleAlert size={15} className="mt-0.5 flex-none" style={{ color: alert.color }} aria-hidden />
            <span><strong className="font-semibold">{alert.text}.</strong> {alert.hint}</span>
          </span>
          {status.status === "expired" || status.expiresSoon ? <Link href={SETTINGS} className="pressable rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold">Se reconnecter</Link> : null}
        </div>
      ) : status.lastError ? (
        <p className="mt-1.5 text-[12.5px] text-warn">{status.lastError}</p>
      ) : null}
    </div>
  );
}
