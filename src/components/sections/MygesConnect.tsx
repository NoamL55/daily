"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { GraduationCap, KeyRound, LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { Card, CardHeader, Chip } from "@/components/ui/Card";
import type { AccountStatus } from "@/lib/myges/sync";
import { formatDateTime, relativeTime } from "@/lib/time";
import { MygesRefreshButton, apiErrorMessage } from "./agenda/MygesBanner";

const STATE: Record<AccountStatus["status"], { label: string; color: string }> = {
  connected: { label: "Connecté", color: "var(--ok)" },
  expired: { label: "Reconnexion nécessaire", color: "var(--bad)" },
  error: { label: "Erreur de synchronisation", color: "var(--warn)" },
  disconnected: { label: "Non connecté", color: "var(--fg-3)" },
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]">
      <dt className="text-fg2">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  );
}

const inputCls = "well w-full px-3 py-2.5 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone)]";

/**
 * Connexion MyGES. Le mot de passe reste dans le champ du formulaire (non contrôlé) :
 * il est lu au moment de l'envoi, transmis en POST à /api/v1/myges, puis le champ est vidé.
 * Il n'est jamais placé dans un état React, ni stocké, ni affiché, ni journalisé.
 */
export function MygesConnect({ initial, encryptionReady }: { initial: AccountStatus; encryptionReady: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<AccountStatus>(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function connect(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const username = String(form.get("username") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (passwordRef.current) passwordRef.current.value = "";
    if (!username || !password) {
      setMessage({ text: "Identifiant et mot de passe requis.", bad: true });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/myges", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
      if (res.ok) {
        const body = (await res.json()) as AccountStatus & { firstSync?: { ok: boolean; added: number; error?: string } };
        setStatus({ status: body.status, username: body.username, tokenExpiresAt: body.tokenExpiresAt, lastSyncAt: body.lastSyncAt, lastError: body.lastError, expiresSoon: body.expiresSoon });
        setMessage({ text: body.firstSync?.ok ? `Connecté. Première synchronisation : ${body.firstSync.added} cours importé${body.firstSync.added > 1 ? "s" : ""}.` : `Connecté, mais la première synchronisation a échoué${body.firstSync?.error ? ` : ${body.firstSync.error}` : ""}.`, bad: !body.firstSync?.ok });
        formRef.current?.reset();
        router.refresh();
      } else {
        const { message: m } = await apiErrorMessage(res, "Connexion impossible");
        const text =
          res.status === 401 ? "Identifiants refusés par MyGES." : res.status === 429 ? `Trop de tentatives : ${m}. Réessaie dans quelques minutes.` : res.status === 503 ? `Service indisponible : ${m}` : m;
        setMessage({ text, bad: true });
      }
    } catch {
      setMessage({ text: "Réseau indisponible : la connexion n'a pas été tentée.", bad: true });
    } finally {
      if (passwordRef.current) passwordRef.current.value = "";
      setBusy(false);
    }
  }

  async function disconnect(purge: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/v1/myges${purge ? "?purge=1" : ""}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await apiErrorMessage(res, "Déconnexion impossible")).message);
      setStatus({ status: "disconnected", username: null, tokenExpiresAt: null, lastSyncAt: purge ? null : status.lastSyncAt, lastError: null, expiresSoon: false });
      setMessage({ text: purge ? "Déconnecté. Le jeton, l'identifiant et les données synchronisées ont été effacés." : "Déconnecté. Le jeton et l'identifiant ont été effacés ; les cours déjà synchronisés restent affichés.", bad: false });
      setConfirmPurge(false);
      router.refresh();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Déconnexion impossible", bad: true });
    } finally {
      setBusy(false);
    }
  }

  const state = STATE[status.status];
  const connected = status.status !== "disconnected";

  return (
    <div className="grid gap-3 lg:grid-cols-2" data-tone="planning">
      <Card className="pb-5" label="Statut MyGES">
        <CardHeader icon={<GraduationCap size={17} />} title="Statut" meta={<Chip color={state.color}>{state.label}</Chip>} />
        <div className="mt-2 px-4">
          <div className="well px-4 py-1">
            <dl className="divide-y divide-line">
              <Row label="Identifiant">{status.username ?? "—"}</Row>
              <Row label="Expiration du jeton">{status.tokenExpiresAt ? `${formatDateTime(status.tokenExpiresAt)}${status.expiresSoon ? " (bientôt)" : ""}` : "—"}</Row>
              <Row label="Dernière synchronisation">{status.lastSyncAt ? `${relativeTime(status.lastSyncAt)} (${formatDateTime(status.lastSyncAt)})` : "Jamais"}</Row>
              <Row label="Dernière erreur">{status.lastError ? <span className="text-warn">{status.lastError}</span> : "Aucune"}</Row>
            </dl>
          </div>
          {status.expiresSoon ? <p role="alert" className="mt-2 px-1 text-[13px] text-warn">Le jeton expire dans moins de 24 h : reconnecte-toi pour ne pas interrompre la synchronisation.</p> : null}
          {status.status === "expired" ? <p role="alert" className="mt-2 px-1 text-[13px] text-bad">Reconnexion MyGES nécessaire : le jeton a expiré.</p> : null}
          {status.status === "connected" || status.status === "error" ? <div className="mt-3"><MygesRefreshButton /></div> : null}
          {connected ? (
            <div className="mt-4 space-y-2">
              <button type="button" onClick={() => void disconnect(false)} disabled={busy} className="pressable well inline-flex h-11 w-full items-center justify-center gap-2 text-[14.5px] font-semibold disabled:opacity-60">
                <LogOut size={16} aria-hidden />Déconnecter
              </button>
              {!confirmPurge ? (
                <button type="button" onClick={() => setConfirmPurge(true)} disabled={busy} className="pressable well inline-flex h-11 w-full items-center justify-center gap-2 text-[14.5px] font-semibold text-bad disabled:opacity-60">
                  <Trash2 size={16} aria-hidden />Déconnecter et effacer les données synchronisées
                </button>
              ) : (
                <div role="alertdialog" aria-label="Confirmer l'effacement" className="rounded-[var(--radius-sm)] px-4 py-3 text-[13.5px]" style={{ background: "color-mix(in srgb, var(--bad) 12%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--bad) 34%, transparent)" }}>
                  <p>Les cours, notes, absences, projets et actualités importés de MyGES seront supprimés de DAILY. Tes tâches et notes manuelles sont conservées. Cette action est définitive.</p>
                  <div className="mt-2.5 flex gap-2">
                    <button type="button" onClick={() => void disconnect(true)} disabled={busy} className="pressable h-10 rounded-full px-4 text-[13.5px] font-semibold text-white disabled:opacity-60" style={{ background: "var(--bad)" }}>Confirmer l&apos;effacement</button>
                    <button type="button" onClick={() => setConfirmPurge(false)} className="pressable h-10 rounded-full bg-fill2 px-4 text-[13.5px] font-semibold">Annuler</button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
          <p role="status" aria-live="polite" className={`mt-3 px-1 text-[13px] ${message?.bad ? "text-bad" : "text-fg2"}`}>{message?.text ?? ""}</p>
        </div>
      </Card>

      <Card className="pb-5" index={1} label="Connexion MyGES">
        <CardHeader icon={<KeyRound size={17} />} title={connected ? "Se reconnecter" : "Se connecter"} />
        <div className="mt-2 px-4">
          <div className="well flex items-start gap-2.5 px-4 py-3 text-[13.5px]">
            <ShieldCheck size={16} className="mt-0.5 flex-none text-ok" aria-hidden />
            <p>Le mot de passe sert une seule fois à obtenir un jeton de session valable environ 6 jours ; il n&apos;est jamais enregistré. Seul le jeton est conservé, chiffré. Il faudra te reconnecter à son expiration : DAILY te prévient la veille.</p>
          </div>
          {!encryptionReady ? <p role="alert" className="mt-3 px-1 text-[13px] text-bad">La clé de chiffrement DAILY_ENCRYPTION_KEY n&apos;est pas configurée : la connexion sera refusée tant qu&apos;elle manque.</p> : null}
          <form ref={formRef} onSubmit={connect} className="mt-3 space-y-3" autoComplete="on">
            <div>
              <label htmlFor="myges-username" className="mb-1 block text-[13px] font-medium text-fg2">Identifiant MyGES</label>
              <input id="myges-username" name="username" className={inputCls} autoComplete="username" autoCapitalize="none" spellCheck={false} defaultValue={status.username ?? ""} required maxLength={200} />
            </div>
            <div>
              <label htmlFor="myges-password" className="mb-1 block text-[13px] font-medium text-fg2">Mot de passe</label>
              <input ref={passwordRef} id="myges-password" name="password" type="password" className={inputCls} autoComplete="current-password" required maxLength={500} />
            </div>
            <button type="submit" disabled={busy} className="pressable inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white disabled:opacity-60" style={{ background: "var(--tone)" }}>
              {busy ? "Connexion en cours" : connected ? "Se reconnecter" : "Se connecter"}
            </button>
          </form>
        </div>
      </Card>
    </div>
  );
}
