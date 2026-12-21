"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { reloadFootball } from "./actions";

type Result = { ok: boolean; message: string } | null;

function Button({ label, run }: { label: string; run: () => Promise<{ ok: boolean; message: string }> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              setResult(await run());
            } catch {
              setResult({ ok: false, message: "La demande n'a pas abouti." });
            }
            router.refresh();
          })
        }
        className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3 py-1.5 text-[13px] font-semibold disabled:opacity-60"
      >
        <RefreshCw size={13} className={pending ? "animate-spin" : ""} aria-hidden />
        {pending ? "En cours…" : label}
      </button>
      {result ? (
        <span role="status" className="text-[12.5px]" style={{ color: result.ok ? "var(--ok)" : "var(--bad)" }}>{result.message}</span>
      ) : null}
    </div>
  );
}

/** Synchronisation MyGES via la route existante (limitée à une toutes les 2 minutes). */
export function MygesSyncButton() {
  return (
    <Button
      label="Synchroniser MyGES"
      run={async () => {
        const res = await fetch("/api/v1/myges/sync", { method: "POST" });
        const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string; added?: number } | null;
        if (res.ok && body?.ok) return { ok: true, message: "Synchronisation réussie." };
        return { ok: false, message: body?.error ?? body?.message ?? `Échec (code ${res.status}).` };
      }}
    />
  );
}

export function FootballReloadButton() {
  return <Button label="Vider et recharger le cache" run={() => reloadFootball()} />;
}
