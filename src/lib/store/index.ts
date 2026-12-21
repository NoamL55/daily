import path from "node:path";
import { FsStore } from "./fs";
import { GithubStore } from "./github";
import type { BriefingStore } from "./types";

let cached: { key: string; store: BriefingStore } | null = null;

/** Choisit le stockage selon l'environnement. GitHub en production, fichiers locaux sinon. */
export function getStore(): BriefingStore {
  const { DAILY_GITHUB_REPO, DAILY_GITHUB_TOKEN, DAILY_GITHUB_BRANCH, DAILY_DATA_DIR } = process.env;
  const key = [DAILY_GITHUB_REPO, DAILY_GITHUB_BRANCH, DAILY_GITHUB_TOKEN ? "t" : "", DAILY_DATA_DIR].join("|");
  if (cached?.key === key) return cached.store;
  const store: BriefingStore =
    DAILY_GITHUB_REPO && DAILY_GITHUB_TOKEN
      ? new GithubStore(DAILY_GITHUB_REPO, DAILY_GITHUB_BRANCH || "main", DAILY_GITHUB_TOKEN)
      : new FsStore(path.resolve(/* turbopackIgnore: true */ process.cwd(), DAILY_DATA_DIR || "data"));
  cached = { key, store };
  return store;
}

export * from "./types";
