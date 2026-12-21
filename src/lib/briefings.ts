import "server-only";
import type { Briefing } from "./schema/briefing";
import { mergePatch, sanitizePatch } from "./schema/merge";
import { parseJson, validateBriefing, validateUpdate } from "./schema/validate";
import { getStore, StoreError, DATE_RE } from "./store";
import { addDays, todayParis } from "./time";

export type AppliedUpdate = { name: string; updatedAt: string; note?: string };
export type LoadedBriefing = { briefing: Briefing; appliedUpdates: AppliedUpdate[]; rejectedUpdates: Array<{ name: string; errors: string[] }> };
export type LoadOutcome = { ok: true; value: LoadedBriefing } | { ok: false; errors: string[] } | null;

export async function loadBriefing(date: string, updateNames?: string[]): Promise<LoadOutcome> {
  const store = getStore();
  const raw = await store.readBriefing(date);
  if (raw === null) return null;
  const parsed = parseJson(raw);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const base = validateBriefing(parsed.data);
  if (!base.ok) return { ok: false, errors: base.errors };
  if (base.data.date !== date) return { ok: false, errors: [`Le champ date (${base.data.date}) ne correspond pas au nom du fichier (${date})`] };

  let current: Briefing = base.data;
  const appliedUpdates: AppliedUpdate[] = [];
  const rejectedUpdates: Array<{ name: string; errors: string[] }> = [];
  const names = updateNames ?? (await store.index()).updates[date] ?? [];
  const baseTime = Date.parse(base.data.updatedAt);

  const updates: Array<{ name: string; updatedAt: string; note?: string; patch: Record<string, unknown> }> = [];
  for (const name of names) {
    const text = await store.readUpdate(date, name);
    if (text === null) continue;
    const json = parseJson(text);
    const update = json.ok ? validateUpdate(json.data) : json;
    if (!update.ok) {
      rejectedUpdates.push({ name, errors: update.errors });
      continue;
    }
    if (update.data.date !== date) {
      rejectedUpdates.push({ name, errors: ["Le champ date ne correspond pas au dossier"] });
      continue;
    }
    // Une publication complète plus récente remplace les actualisations antérieures.
    if (Date.parse(update.data.updatedAt) <= baseTime) continue;
    updates.push({ name, updatedAt: update.data.updatedAt, note: update.data.note, patch: update.data.patch });
  }
  updates.sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt) || a.name.localeCompare(b.name));

  for (const update of updates) {
    const merged = mergePatch(current, { ...sanitizePatch(update.patch), updatedAt: update.updatedAt });
    const check = validateBriefing(merged);
    if (!check.ok) {
      rejectedUpdates.push({ name: update.name, errors: check.errors });
      continue;
    }
    current = check.data;
    appliedUpdates.push({ name: update.name, updatedAt: update.updatedAt, note: update.note });
  }
  return { ok: true, value: { briefing: current, appliedUpdates, rejectedUpdates } };
}

export type Edition = {
  today: string;
  /** Édition affichée, ou null s'il n'existe aucun briefing valide. */
  loaded: LoadedBriefing | null;
  /** true si l'édition affichée est celle du jour. */
  isToday: boolean;
  /** true si l'utilisateur consulte explicitement une ancienne édition. */
  isArchive: boolean;
  /** Publications plus récentes mais invalides : le dernier briefing valide reste affiché. */
  failures: Array<{ date: string; errors: string[] }>;
  storeError: string | null;
  editions: string[];
};

function retentionFilter(dates: string[], today: string): string[] {
  const days = Number(process.env.DAILY_RETENTION_DAYS || 0);
  if (!days || days < 1) return dates;
  const limit = addDays(today, -days);
  return dates.filter((d) => d >= limit);
}

export async function listEditions(): Promise<string[]> {
  const today = todayParis();
  const index = await getStore().index();
  return retentionFilter(index.briefings, today).filter((d) => d <= today);
}

export async function getEdition(requested?: string | null): Promise<Edition> {
  const today = todayParis();
  const empty: Edition = { today, loaded: null, isToday: false, isArchive: false, failures: [], storeError: null, editions: [] };
  let editions: string[];
  let updates: Record<string, string[]>;
  try {
    const index = await getStore().index();
    editions = retentionFilter(index.briefings, today).filter((d) => d <= today);
    updates = index.updates;
  } catch (error) {
    return { ...empty, storeError: error instanceof StoreError ? error.message : "Stockage des briefings indisponible" };
  }

  const failures: Edition["failures"] = [];
  try {
    if (requested && DATE_RE.test(requested) && requested !== today) {
      const outcome = editions.includes(requested) ? await loadBriefing(requested, updates[requested] ?? []) : null;
      if (outcome?.ok) return { ...empty, loaded: outcome.value, isArchive: true, editions };
      if (outcome && !outcome.ok) failures.push({ date: requested, errors: outcome.errors });
      return { ...empty, isArchive: true, failures, editions };
    }
    for (const date of editions.slice(0, 15)) {
      const outcome = await loadBriefing(date, updates[date] ?? []);
      if (outcome?.ok) {
        if (outcome.value.briefing.status === "draft") continue;
        return { ...empty, loaded: outcome.value, isToday: date === today, failures, editions };
      }
      if (outcome && !outcome.ok) failures.push({ date, errors: outcome.errors });
    }
  } catch (error) {
    return { ...empty, failures, editions, storeError: error instanceof StoreError ? error.message : "Stockage des briefings indisponible" };
  }
  return { ...empty, failures, editions };
}

/** Tous les articles d'un briefing avec leur rubrique d'appartenance. */
export function allArticles(b: Briefing) {
  return [
    ...b.news.world.map((article) => ({ article, section: "monde" as const })),
    ...b.news.france.map((article) => ({ article, section: "france" as const })),
    ...b.news.paris.map((article) => ({ article, section: "paris" as const })),
    ...b.technology.articles.map((article) => ({ article, section: "tech" as const })),
    ...b.psg.news.map((article) => ({ article, section: "psg" as const })),
    ...b.gaming.articles.map((article) => ({ article, section: "jeux" as const })),
    ...b.gameDevelopment.articles.map((article) => ({ article, section: "gamedev" as const })),
  ];
}
export type ArticleSection = ReturnType<typeof allArticles>[number]["section"];
