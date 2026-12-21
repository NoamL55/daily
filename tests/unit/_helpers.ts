import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const EXAMPLE_PATH = path.join(process.cwd(), "examples", "briefing.example.json");
export const DATE = "2026-12-21";
/** Lundi 21 décembre 2026, 09:00 à Paris. */
export const NOW = new Date("2026-12-21T09:00:00+01:00");

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function loadExample(): Json {
  return JSON.parse(readFileSync(EXAMPLE_PATH, "utf8"));
}

/** Briefing minimal valide. */
export function minimalBriefing(date: string = DATE, overrides: Json = {}): Json {
  return { schemaVersion: "1.0", date, generatedAt: `${date}T08:00:00+01:00`, updatedAt: `${date}T08:00:00+01:00`, ...overrides };
}

export function article(id: string, overrides: Json = {}): Json {
  return { id, title: `[DÉMO] Article ${id}`, summary: "Résumé de test.", sources: [{ name: "Source de démonstration", url: "https://example.com/demo" }], ...overrides };
}

/** Dossier de données temporaire et isolé ; renvoie son chemin et une fonction de nettoyage. */
export function useTempData(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(path.join(os.tmpdir(), "daily-test-"));
  process.env.DAILY_DATA_DIR = dir;
  process.env.DAILY_DISABLE_LIVE = "1";
  delete process.env.DAILY_GITHUB_REPO;
  delete process.env.DAILY_GITHUB_TOKEN;
  delete process.env.DAILY_GITHUB_BRANCH;
  delete process.env.DAILY_RETENTION_DAYS;
  return {
    dir,
    cleanup: () => {
      delete process.env.DAILY_DATA_DIR;
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function writeBriefingFile(dir: string, date: string, content: unknown): string {
  const file = path.join(dir, "briefings", `${date}.json`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content, null, 2), "utf8");
  return file;
}

export function writeUpdateFile(dir: string, date: string, name: string, content: unknown): string {
  const file = path.join(dir, "updates", date, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content, null, 2), "utf8");
  return file;
}
