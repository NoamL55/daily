import path from "node:path";
import { FsStore } from "./fs";
import { GithubStore } from "./github";
import { databaseConfigured } from "@/lib/db/client";
import { LiveStore } from "./live";
import type { BriefingStore } from "./types";

let cached: { key: string; store: BriefingStore; live: LiveStore } | null = null;

/**
 * Stockage des éditions. Avec une base : écriture en base, visible aussitôt, et copie dans le dépôt privé.
 * Sans base : le dépôt (GitHub en production, dossier local sinon) sert seul.
 */
export function getStore(): BriefingStore {
  const base = getBaseStore();
  return databaseConfigured() ? cached!.live : base;
}

/** Le dépôt seul, sans la base : pour les contrôles réguliers, qui ne doivent pas la réveiller. */
export function getBaseStore(): BriefingStore {
  const { DAILY_GITHUB_REPO, DAILY_GITHUB_TOKEN, DAILY_GITHUB_BRANCH, DAILY_DATA_DIR } = process.env;
  const key = [DAILY_GITHUB_REPO, DAILY_GITHUB_BRANCH, DAILY_GITHUB_TOKEN ? "t" : "", DAILY_DATA_DIR].join("|");
  if (cached?.key === key) return cached.store;
  const store: BriefingStore =
    DAILY_GITHUB_REPO && DAILY_GITHUB_TOKEN
      ? new GithubStore(DAILY_GITHUB_REPO, DAILY_GITHUB_BRANCH || "main", DAILY_GITHUB_TOKEN)
      : new FsStore(path.resolve(/* turbopackIgnore: true */ process.cwd(), DAILY_DATA_DIR || "data"));
  cached = { key, store, live: new LiveStore(store) };
  return store;
}

export function getLiveStore(): LiveStore | null {
  getBaseStore();
  return databaseConfigured() ? cached!.live : null;
}

export * from "./types";
