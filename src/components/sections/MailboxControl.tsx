"use client";

import { ExternalLink, Inbox, MailCheck, Power, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { BoxState } from "@/lib/mailbox/box";

const BUTTON = "pressable inline-flex h-11 items-center justify-center gap-2 rounded-full bg-fill2 px-4 text-[14px] font-medium disabled:opacity-50";
type Action = "ouvrir" | "fermer" | "lire" | "contexte";

/** Boîte de dépôt : la voie de secours d'un ChatGPT qui n'a pas les outils de DAILY. */
export function MailboxControl({ box }: { box: BoxState }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: Action) {
    setBusy(action);
    setMessage(null);
    const res = await fetch("/api/v1/mailbox", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { read?: number; error?: string } | null;
    setBusy(null);
    if (!res?.ok) setMessage(data?.error ?? "Pas de réponse. Réessaie.");
    else setMessage({ ouvrir: "Boîte en service.", fermer: "Boîte arrêtée. Plus rien n'est lu.", contexte: "Contexte déposé dans la discussion.", lire: data?.read ? `${data.read} message${data.read > 1 ? "s" : ""} traité${data.read > 1 ? "s" : ""}. La réponse est dans la discussion.` : "Rien de nouveau dans la boîte." }[action]);
    router.refresh();
  }

  return (
    <div className="well px-3.5 py-3">
      <p className="text-[14.5px] font-semibold">Boîte de dépôt</p>
      <p className="mt-0.5 text-[13.5px] text-fg2">Pour un ChatGPT dans le cloud qui ne voit pas DAILY. Il répond à un mail de GitHub, DAILY publie. Le matin à 7 h 15, ta mémoire et les sujets déjà traités y sont envoyés : ils passent par ton dépôt privé et ta boîte mail.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {box.on ? (
          <>
            <button type="button" disabled={busy !== null} onClick={() => void run("lire")} className={BUTTON}><MailCheck size={15} aria-hidden />Lire maintenant</button>
            <button type="button" disabled={busy !== null} onClick={() => void run("contexte")} className={BUTTON}><Send size={15} aria-hidden />Envoyer le contexte</button>
            {box.url ? <a href={box.url} target="_blank" rel="noreferrer" className={BUTTON}><ExternalLink size={15} aria-hidden />Voir la discussion</a> : null}
            <button type="button" disabled={busy !== null} onClick={() => void run("fermer")} className={BUTTON}><Power size={15} aria-hidden />Arrêter</button>
          </>
        ) : (
          <button type="button" disabled={busy !== null} onClick={() => void run("ouvrir")} className={BUTTON}><Inbox size={15} aria-hidden />Mettre en service</button>
        )}
      </div>
      {message ? <p role="status" className="mt-2 text-[13px] text-fg2">{message}</p> : null}
    </div>
  );
}
