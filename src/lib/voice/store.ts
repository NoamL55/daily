import "server-only";
import { createHash } from "node:crypto";
import { databaseConfigured, db } from "../db/client";
import { VOICE_VERSION, type Mark } from "./layout";
import type { VoiceChapter } from "./script";

export type VoiceTrack = VoiceChapter & { key: string };
const KEEP_DAYS = 3;

export const voiceKey = (sentences: string[]) => createHash("sha256").update(JSON.stringify([VOICE_VERSION, sentences])).digest("hex").slice(0, 40);

/** Enregistre les textes à lire : seule une clé connue peut ensuite être transformée en son. */
export async function registerTracks(chapters: VoiceChapter[]): Promise<VoiceTrack[]> {
  const tracks = chapters.map((c) => ({ ...c, key: voiceKey(c.sentences) }));
  if (!databaseConfigured() || !tracks.length) return tracks;
  const d = await db();
  await d.query(
    `INSERT INTO voice_audio (key, sentences) SELECT k, s::jsonb FROM unnest($1::text[], $2::text[]) AS t(k, s) ON CONFLICT (key) DO UPDATE SET seen_at=now()`,
    [tracks.map((t) => t.key), tracks.map((t) => JSON.stringify(t.sentences))],
  );
  await d.query(`DELETE FROM voice_audio WHERE seen_at < now() - ($1 || ' days')::interval`, [String(KEEP_DAYS)]);
  return tracks;
}

type Speak = (sentences: string[]) => Promise<StoredVoice>;
export type StoredVoice = { mp3: Buffer; marks: Mark[] };
const running = new Map<string, Promise<StoredVoice | null>>();

/** Son d'un chapitre : relu en base, sinon calculé une seule fois puis enregistré. */
export function voiceAudio(key: string, speak: Speak): Promise<StoredVoice | null> {
  let job = running.get(key);
  if (!job) {
    job = make(key, speak).finally(() => running.delete(key));
    running.set(key, job);
  }
  return job;
}

async function make(key: string, speak: Speak): Promise<StoredVoice | null> {
  const d = await db();
  const [row] = await d.query(`SELECT sentences, audio, marks FROM voice_audio WHERE key=$1`, [key]);
  if (!row) return null;
  const json = <T,>(v: unknown) => (typeof v === "string" ? JSON.parse(v) : v) as T;
  if (row.audio) return { mp3: Buffer.from(String(row.audio), "base64"), marks: json<Mark[]>(row.marks) };
  const made = await speak(json<string[]>(row.sentences));
  await d.query(`UPDATE voice_audio SET audio=$2, marks=$3 WHERE key=$1`, [key, made.mp3.toString("base64"), JSON.stringify(made.marks)]);
  return made;
}
