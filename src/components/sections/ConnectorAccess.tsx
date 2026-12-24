"use client";

import { Copy, Eye, Unplug } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const BUTTON = "pressable inline-flex h-11 items-center justify-center gap-2 rounded-full bg-fill2 px-4 text-[14px] font-medium disabled:opacity-50";

/** Adresse à donner à ChatGPT, et coupure immédiate de son accès. */
export function ConnectorAccess({ url, connected }: { url: string; connected: Array<{ kind: string; label: string }> }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function copy() {
    const ok = await navigator.clipboard.writeText(url).then(() => true, () => false);
    setMessage(ok ? "Adresse copiée." : "Copie impossible : sélectionne l'adresse à la main.");
  }
  async function check() {
    setBusy(true);
    setMessage("Ouverture de la page en cours…");
    const res = await fetch("/api/v1/edition", { method: "POST", credentials: "same-origin" }).catch(() => null);
    const seen = (res?.ok ? await res.json().catch(() => null) : null) as { visible: boolean; reason: string | null } | null;
    setBusy(false);
    setMessage(!seen ? "Le contrôle n'a pas pu être fait. Réessaie." : seen.visible ? "Contrôle fait : l'édition du jour s'affiche sur le site." : `L'édition du jour ne s'affiche pas : ${seen.reason ?? "raison inconnue"}`);
    router.refresh();
  }
  async function cut(kind: string) {
    setBusy(true);
    const res = await fetch(`/api/v1/connector?origine=${kind}`, { method: "DELETE", credentials: "same-origin" }).catch(() => null);
    setBusy(false);
    setConfirming(null);
    setMessage(res?.ok ? "Accès coupé. Ce ChatGPT ne peut plus rien lire ni publier ici." : "L'accès n'a pas pu être coupé. Réessaie.");
    if (res?.ok) router.refresh();
  }

  return (
    <div className="well px-3.5 py-3">
      <p className="text-[13.5px] text-fg2">Adresse du connecteur, à ajouter dans ChatGPT. Elle ne contient aucun secret.</p>
      <p className="mt-1 select-all font-mono text-[13px] [overflow-wrap:anywhere]">{url}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy()} className={BUTTON}><Copy size={15} aria-hidden />Copier l&apos;adresse</button>
        <button type="button" disabled={busy} onClick={() => void check()} className={BUTTON}><Eye size={15} aria-hidden />Vérifier l&apos;affichage</button>
        {confirming ? null : connected.map((c) => <button key={c.kind} type="button" onClick={() => setConfirming(c.kind)} className={BUTTON}><Unplug size={15} aria-hidden />Couper l&apos;accès : {c.label}</button>)}
        {confirming ? (
          <>
            <button type="button" disabled={busy} onClick={() => void cut(confirming)} className={`${BUTTON} !bg-bad font-semibold !text-white`}>Couper maintenant</button>
            <button type="button" disabled={busy} onClick={() => setConfirming(null)} className={BUTTON}>Annuler</button>
          </>
        ) : null}
      </div>
      {message ? <p role="status" className="mt-2 text-[13px] text-fg2">{message}</p> : null}
    </div>
  );
}
