import { decodeEntities } from "@/lib/html-entities";

/** Actualité MyGES telle que stockée après synchronisation (voir client.ts). */
export type NewsItem = { id: string; title: string; date: string; text: string };

/** Au-delà, une actualité est repliée sous « Données anciennes ». */
export const NEWS_MAX_AGE_DAYS = 60;

/**
 * Prépare les actualités pour l'affichage : entités décodées (y compris dans les données déjà
 * stockées avant la correction), plus récentes d'abord, séparées entre récentes et anciennes.
 * Une date illisible est rangée avec les anciennes : on ne la présente pas comme récente.
 */
export function prepareNews<T extends NewsItem>(news: readonly T[], now: Date = new Date(), maxAgeDays = NEWS_MAX_AGE_DAYS): { recent: T[]; old: T[] } {
  const limit = now.getTime() - maxAgeDays * 86_400_000;
  const clean = news
    .map((n) => ({ ...n, title: decodeEntities(n.title).trim() || "Actualité", text: decodeEntities(n.text).replace(/\u00a0/g, " ") }))
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
  const recent: T[] = [];
  const old: T[] = [];
  for (const n of clean) {
    const t = Date.parse(n.date);
    (Number.isFinite(t) && t >= limit ? recent : old).push(n);
  }
  return { recent, old };
}
