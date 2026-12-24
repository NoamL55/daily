"use client";

import { useState } from "react";

export function ConsentForm({ params }: { params: Record<string, string> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(accept: boolean) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/v1/connector/authorize", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accept, params }) }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { redirect?: string; error?: string } | null;
    if (res?.ok && body?.redirect) return window.location.assign(body.redirect);
    setError(body?.error ?? "DAILY ne répond pas. Réessaie.");
    setBusy(false);
  }

  return (
    <div className="mt-5">
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" disabled={busy} onClick={() => void answer(false)} className="pressable h-12 rounded-full bg-fill2 text-[15px] font-medium disabled:opacity-50">Refuser</button>
        <button type="button" disabled={busy} onClick={() => void answer(true)} className="pressable h-12 rounded-full bg-accent text-[15px] font-semibold text-white disabled:opacity-50">{busy ? "Un instant" : "Autoriser"}</button>
      </div>
      {error ? <p role="alert" className="mt-3 text-[13.5px] text-bad">{error}</p> : null}
    </div>
  );
}
