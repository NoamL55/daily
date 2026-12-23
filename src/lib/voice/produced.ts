import "server-only";
import { z } from "zod";
import { getStore } from "../store";
import type { Mark } from "./layout";
import type { VoiceChapter, VoiceCue } from "./script";

/**
 * Enregistrement préproduit associé à une édition : data/audio/<date>/manifest.json et un fichier par chapitre.
 * Les temps viennent du manifeste, donc du vrai fichier son. Sans manifeste valide, la voix de DAILY est utilisée.
 */
const time = z.number().min(0).max(7200);
export const ManifestSchema = z.object({
  version: z.literal(1),
  voice: z.string().min(1).max(120),
  chapters: z.array(z.object({
    title: z.string().min(1).max(120),
    file: z.string().regex(/^[a-z0-9][a-z0-9-]{0,60}\.(mp3|m4a)$/),
    sentences: z.array(z.object({ text: z.string().min(1).max(1000), start: time, end: time, articleId: z.string().max(120).optional() })).min(1).max(400),
  })).min(1).max(30),
}).superRefine((m, ctx) => {
  m.chapters.forEach((c, i) => c.sentences.forEach((s, j) => {
    if (s.end <= s.start || (j > 0 && s.start < c.sentences[j - 1].start)) ctx.addIssue({ code: "custom", path: ["chapters", i, "sentences", j], message: "Temps incohérents" });
  }));
});
export type ProducedTrack = { id: string; title: string; sentences: string[]; key: string; src: string; marks: Mark[]; cues: VoiceCue[] };

export async function producedTracks(date: string, script: VoiceChapter[]): Promise<{ voice: string; tracks: ProducedTrack[] } | null> {
  const raw = await getStore().readAudio(date, "manifest.json").catch(() => null);
  if (!raw) return null;
  let parsed;
  try {
    parsed = ManifestSchema.safeParse(JSON.parse(raw.toString("utf8").replace(/^\uFEFF/, "")));
  } catch {
    return null;
  }
  if (!parsed.success) return null;
  // Les visuels sont ceux de l'édition, retrouvés par l'identifiant de l'article.
  const visuals = new Map(script.flatMap((c) => c.cues ?? []).flatMap((c) => (c.href?.startsWith("/article/") ? [[decodeURIComponent(c.href.split("/").pop()!), c] as const] : [])));
  return {
    voice: parsed.data.voice,
    tracks: parsed.data.chapters.map((c, i) => {
      const cues: VoiceCue[] = [];
      let last: string | undefined;
      c.sentences.forEach((s, at) => {
        if (s.articleId === last && at > 0) return;
        last = s.articleId;
        const v = s.articleId ? visuals.get(s.articleId) : undefined;
        cues.push(v ? { ...v, at } : { at, title: c.title });
      });
      return { id: `enregistrement-${i}`, title: c.title, sentences: c.sentences.map((s) => s.text), key: `p-${date}-${i}`, src: `/api/v1/voice/produced?date=${date}&fichier=${encodeURIComponent(c.file)}`, marks: c.sentences.map(({ start, end }) => ({ start, end })), cues };
    }),
  };
}
