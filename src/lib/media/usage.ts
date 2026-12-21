import "server-only";
import { databaseConfigured, db } from "../db/client";
import type { ImageRef } from "../schema/briefing";

/**
 * Mémoire des images choisies (table media_usage), une ligne par article d'une édition :
 * - stabilité : une édition garde ses images, même après actualisation ou sur une autre instance ;
 * - anti-répétition : on sait quelles images ont servi les 30 derniers jours.
 * Sans base de données, la même mémoire est tenue dans le processus.
 */

export type Choice = {
  edition: string;
  articleId: string;
  section: string;
  mediaKey: string;
  url: string;
  /** Empreinte des informations de l'article ayant servi au choix : si elles changent, on rechoisit. */
  signature: string;
  tier: string;
  image: ImageRef;
};

const memory = new Map<string, Map<string, Choice>>();

export function choiceKey(section: string, articleId: string) {
  return `${section}/${articleId}`;
}

export function clearUsageMemory() {
  memory.clear();
}

function rowToChoice(r: Record<string, unknown>): Choice {
  const raw = r.image;
  return {
    edition: String(r.edition),
    articleId: String(r.article_id),
    section: String(r.section),
    mediaKey: String(r.media_key),
    url: String(r.url),
    signature: String(r.signature),
    tier: String(r.tier),
    image: (typeof raw === "string" ? JSON.parse(raw) : raw) as ImageRef,
  };
}

/** Choix déjà mémorisés pour une édition. */
export async function loadEditionChoices(edition: string): Promise<Map<string, Choice>> {
  if (databaseConfigured()) {
    try {
      const d = await db();
      const rows = await d.query(`SELECT * FROM media_usage WHERE edition = $1`, [edition]);
      const map = new Map<string, Choice>();
      for (const r of rows) {
        const c = rowToChoice(r);
        map.set(choiceKey(c.section, c.articleId), c);
      }
      return map;
    } catch {
      // Base indisponible : on se replie sur la mémoire du processus.
    }
  }
  return new Map(memory.get(edition) ?? []);
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Nombre d'utilisations de chaque image dans les `days` jours précédant l'édition (édition exclue). */
export async function recentUsage(edition: string, days = 30): Promise<Map<string, number>> {
  const from = shiftDate(edition, -days);
  const counts = new Map<string, number>();
  if (databaseConfigured()) {
    try {
      const d = await db();
      const rows = await d.query(`SELECT media_key, COUNT(*)::int AS n FROM media_usage WHERE edition >= $1 AND edition < $2 GROUP BY media_key`, [from, edition]);
      for (const r of rows) counts.set(String(r.media_key), Number(r.n));
      return counts;
    } catch {
      // repli mémoire
    }
  }
  for (const [ed, map] of memory) {
    if (ed < from || ed >= edition) continue;
    for (const c of map.values()) counts.set(c.mediaKey, (counts.get(c.mediaKey) ?? 0) + 1);
  }
  return counts;
}

/** Enregistre des choix. Un choix existant n'est remplacé que si l'article a changé (empreinte différente). */
export async function saveChoices(choices: Choice[]): Promise<void> {
  if (!choices.length) return;
  for (const c of choices) {
    const map = memory.get(c.edition) ?? new Map<string, Choice>();
    const existing = map.get(choiceKey(c.section, c.articleId));
    if (!existing || existing.signature !== c.signature) map.set(choiceKey(c.section, c.articleId), c);
    memory.set(c.edition, map);
  }
  if (!databaseConfigured()) return;
  try {
    const d = await db();
    await Promise.all(
      choices.map((c) =>
        d.query(
          `INSERT INTO media_usage (edition, section, article_id, media_key, url, signature, tier, image, chosen_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
           ON CONFLICT (edition, section, article_id) DO UPDATE SET media_key = EXCLUDED.media_key, url = EXCLUDED.url, signature = EXCLUDED.signature, tier = EXCLUDED.tier, image = EXCLUDED.image, chosen_at = now()
           WHERE media_usage.signature <> EXCLUDED.signature`,
          [c.edition, c.section, c.articleId, c.mediaKey, c.url, c.signature, c.tier, JSON.stringify(c.image)],
        ),
      ),
    );
  } catch {
    // Mémoire seule : le choix reste stable pour ce processus.
  }
}
