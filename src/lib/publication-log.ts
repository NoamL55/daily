import "server-only";
import { databaseConfigured, db } from "./db/client";
import { sanitizeRunText } from "./service-runs";

/** D'où vient une publication. */
export const CHANNELS = { connecteur: "ChatGPT sur l'ordinateur", cloud: "ChatGPT dans le cloud", boite: "ChatGPT par la boîte de dépôt", api: "API", admin: "Administration", github: "Dépôt GitHub" } as const;
export type Channel = keyof typeof CHANNELS;
export type PublicationEvent = { at: string; channel: Channel; action: string; edition: string | null; ok: boolean; visible: boolean | null; ms: number | null; errors: string[] };
/** Action notée pour un simple contrôle, à ne pas confondre avec une publication. */
export const CHECK = "contrôle d'affichage";
const KEEP_DAYS = 90;

/** Note une publication ou un contrôle. Ne fait jamais échouer l'action. Les messages sont nettoyés et limités. */
export async function logPublication(e: Omit<PublicationEvent, "at">): Promise<void> {
  if (!databaseConfigured()) return;
  try {
    const d = await db();
    const errors = e.errors.slice(0, 8).map((x) => sanitizeRunText(x) ?? "").filter(Boolean);
    await d.query(`INSERT INTO publication_events (channel, action, edition, ok, visible, ms, errors) VALUES ($1, $2, $3, $4, $5, $6, $7)`, [e.channel, e.action, e.edition, e.ok, e.visible, e.ms === null ? null : Math.round(e.ms), JSON.stringify(errors)]);
    await d.query(`DELETE FROM publication_events WHERE at < now() - ($1 || ' days')::interval`, [String(KEEP_DAYS)]);
  } catch {
    // Journal indisponible : la publication, elle, est déjà enregistrée.
  }
}

export async function recentPublications(limit = 15): Promise<PublicationEvent[]> {
  const rows = await (await db()).query(`SELECT at, channel, action, edition, ok, visible, ms, errors FROM publication_events ORDER BY id DESC LIMIT $1`, [limit]);
  return rows.map((r) => ({
    at: new Date(r.at as string).toISOString(), channel: r.channel as Channel, action: String(r.action), edition: (r.edition as string | null) ?? null, ok: Boolean(r.ok), visible: (r.visible as boolean | null) ?? null, ms: (r.ms as number | null) ?? null,
    errors: (typeof r.errors === "string" ? JSON.parse(r.errors) : (r.errors ?? [])) as string[],
  }));
}
