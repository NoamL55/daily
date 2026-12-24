"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import { useState } from "react";

export function LoginForm({ next = "/" }: { next?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ password }) });
      if (res.ok) {
        window.location.assign(next);
        return;
      }
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "Connexion impossible.");
    } catch {
      setError("Pas de réponse du serveur. Vérifie ta connexion.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-3 text-left">
      <label htmlFor="password" className="label block">Mot de passe</label>
      <div className="well flex items-center pr-1.5 focus-within:outline-2 focus-within:outline-accent">
        <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus className="h-12 min-w-0 flex-1 bg-transparent px-4 text-[16px] outline-none" aria-describedby={error ? "login-error" : undefined} aria-invalid={!!error} />
        <button type="submit" disabled={busy} aria-label="Se connecter" className="pressable grid size-9 place-items-center rounded-full bg-accent text-white disabled:opacity-60">
          {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <ArrowRight size={18} aria-hidden />}
        </button>
      </div>
      {error ? <p id="login-error" role="alert" className="text-[13.5px] text-bad">{error}</p> : null}
      <p className="pt-1 text-center text-[12.5px] text-fg3">Tu restes connecté 180 jours sur cet appareil.</p>
    </form>
  );
}
