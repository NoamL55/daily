"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Dépôt suivi pour un projet. Enregistré dans la base privée. */
export function RepoForm({ project, initial }: { project: string; initial: string | null }) {
  const router = useRouter();
  const [repo, setRepo] = useState(initial ?? "");
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  async function save(value: string | null) {
    setState({ busy: true, error: null });
    const res = await fetch("/api/v1/project-repos", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ project, repo: value }) }).catch(() => null);
    const error = res?.ok ? null : ((await res?.json().catch(() => null))?.error ?? "Enregistrement impossible");
    setState({ busy: false, error });
    if (!error) router.refresh();
  }
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void save(repo.trim().replace(/^https:\/\/github\.com\//i, "").replace(/\/+$/, "") || null); }}>
      <label className="min-w-0 flex-1 basis-56">
        <span className="sr-only">Dépôt GitHub, propriétaire/dépôt</span>
        <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="propriétaire/dépôt" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="h-11 w-full min-w-0 rounded-[var(--radius-xs)] bg-fill px-3.5 text-[16px] shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-fg3 focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] md:text-[15px]" />
      </label>
      <button type="submit" disabled={state.busy} className="pressable min-h-11 rounded-full bg-accent px-4 text-[14px] font-semibold text-white disabled:opacity-60">{state.busy ? "Enregistrement…" : "Suivre"}</button>
      <span role="status" className="basis-full text-[13px] text-bad empty:hidden">{state.error}</span>
    </form>
  );
}
