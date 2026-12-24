import "server-only";
import { signalSecret } from "./github-signal";
import { databaseConfigured } from "./db/client";
import { readScheduler, type RepoSync } from "./notifications/scheduler";
import { getState } from "./notifications/store";
import { connectionState } from "./oauth/server";
import { recentPublications, type PublicationEvent } from "./publication-log";
import { getLiveStore } from "./store";

export type SyncState = {
  signal: boolean;
  connector: Awaited<ReturnType<typeof connectionState>>;
  copy: { pending: number; error: string | null; lastCopyAt: string | null } | null;
  repo: RepoSync | null;
  statusWrittenAt: string | null;
  loop: { lastTickAt: string | null; nextAt: string; lastError: string | null } | null;
  events: PublicationEvent[];
};

/** Tout ce que l'administration montre sur les échanges avec ChatGPT et le dépôt. Null sans base ou si elle ne répond pas. */
export async function syncState(): Promise<SyncState | null> {
  if (!databaseConfigured()) return null;
  try {
    const [connector, copy, repo, status, loop, events] = await Promise.all([
      connectionState(), getLiveStore()?.copyState() ?? null, getState<RepoSync>("depot"), getState<{ at?: string }>("publication-status"), readScheduler(), recentPublications(),
    ]);
    return { signal: signalSecret() !== null, connector, copy, repo, statusWrittenAt: status?.at ?? null, loop: loop && { lastTickAt: loop.lastTickAt, nextAt: loop.nextAt, lastError: loop.lastError }, events };
  } catch {
    return null;
  }
}
