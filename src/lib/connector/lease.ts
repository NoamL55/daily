import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db/client";
import type { GrantKind } from "@/lib/oauth/server";

/**
 * Une seule rédaction à la fois. Tant qu'un ChatGPT remplit l'édition d'une date, l'autre (cloud ou ordinateur) est refusé :
 * deux tâches lancées en même temps ne peuvent pas doubler les articles. Le verrou tombe seul après un silence.
 */
export const WRITER_MINUTES = 15;
export type Busy = { kind: GrantKind; until: string };

/** Prend ou prolonge un verrou. Null : obtenu. Base muette : la publication passe, elle a son propre secours. */
async function claim(key: string, holder: string, kind: GrantKind, seconds: number, now: Date): Promise<Busy | null> {
  try {
    const d = await db();
    // Une seule instruction : deux demandes simultanées ne peuvent pas réussir toutes les deux.
    const won = await d.query(
      `INSERT INTO writer_leases (key, holder, kind, until) VALUES ($1, $2, $3, $4)
       ON CONFLICT (key) DO UPDATE SET holder = EXCLUDED.holder, kind = EXCLUDED.kind, until = EXCLUDED.until
       WHERE writer_leases.until < $5 OR writer_leases.holder = EXCLUDED.holder RETURNING key`,
      [key, holder, kind, new Date(now.getTime() + seconds * 1000).toISOString(), now.toISOString()],
    );
    return won.length ? null : await busy(key);
  } catch {
    return null;
  }
}

async function busy(key: string): Promise<Busy | null> {
  const [r] = await (await db()).query(`SELECT kind, until FROM writer_leases WHERE key = $1`, [key]);
  return r ? { kind: r.kind === "cloud" ? "cloud" : "bureau", until: new Date(r.until as string).toISOString() } : null;
}

const writerKey = (date: string) => `edition:${date}`;
export const claimWriter = (date: string, grant: string, kind: GrantKind, now = new Date()) => claim(writerKey(date), grant, kind, WRITER_MINUTES * 60, now);

/** Rédaction en cours par quelqu'un d'autre que cet accès. */
export async function otherWriter(date: string, grant: string, now = new Date()): Promise<Busy | null> {
  try {
    const rows = await (await db()).query(`SELECT 1 FROM writer_leases WHERE key = $1 AND holder <> $2 AND until > $3`, [writerKey(date), grant, now.toISOString()]);
    return rows.length ? await busy(writerKey(date)) : null;
  } catch {
    return null;
  }
}

/** Exécute `run` seul pour cette clé, même face à une autre demande du même accès. `null` : une autre est en cours. */
export async function alone<T>(key: string, kind: GrantKind, run: () => Promise<T>): Promise<T | null> {
  const holder = randomUUID();
  if (await claim(key, holder, kind, 90, new Date())) return null;
  try {
    return await run();
  } finally {
    await db().then((d) => d.query(`DELETE FROM writer_leases WHERE key = $1 AND holder = $2`, [key, holder])).catch(() => {});
  }
}
