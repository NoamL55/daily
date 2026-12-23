import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BriefingSchema } from "@/lib/schema/briefing";
import { producedTracks } from "@/lib/voice/produced";
import { buildVoiceScript } from "@/lib/voice/script";
import { cueAt, sentenceAt } from "@/lib/voice/sync";
import { article, minimalBriefing, useTempData } from "./_helpers";

const D = "2026-12-22";
const cover = { url: "https://example.com/a.jpg", alt: "Image fictive" };
const briefing = BriefingSchema.parse(JSON.parse(JSON.stringify(minimalBriefing(D, { news: { world: [article("un", { title: "Premier sujet", cover, importance: "lead" }), article("deux", { title: "Deuxième sujet" })] } }))));
const script = buildVoiceScript({ date: D, archive: false, isToday: true, greeting: "Bonjour", briefing, schedule: null, weather: null, psg: { next: null, last: null }, tomorrow: null });

describe("images calées sur la voix", () => {
  it("chaque sujet commence exactement à la phrase de son titre", () => {
    const news = script.find((c) => c.id === "actualites")!;
    expect(news.cues!.map((c) => news.sentences[c.at])).toEqual(["Premier sujet.", "Deuxième sujet."]);
    expect(news.cues![0]).toMatchObject({ image: { url: cover.url }, href: `/article/${D}/un` });
  });
  it("retrouve la phrase et l'image d'après la position, dans les deux sens", () => {
    const marks = [{ start: 0, end: 1 }, { start: 1.3, end: 3 }, { start: 3.3, end: 4 }];
    expect([0, 1.1, 1.3, 3.9, 0.5].map((t) => sentenceAt(marks, t))).toEqual([0, 0, 1, 2, 0]);
    const cues = [{ at: 0, title: "A" }, { at: 2, title: "B" }];
    expect([0, 1, 2, 9].map((s) => cueAt(cues, s)?.title)).toEqual(["A", "A", "B", "B"]);
    // Ancien format, sans repère : rien ne casse.
    expect([sentenceAt(undefined, 5), cueAt(undefined, 3)]).toEqual([-1, null]);
  });
});

describe("enregistrement préproduit", () => {
  let t: ReturnType<typeof useTempData>;
  beforeEach(() => { t = useTempData(); });
  afterEach(() => t.cleanup());
  const put = (m: unknown) => {
    mkdirSync(path.join(t.dir, "audio", D), { recursive: true });
    writeFileSync(path.join(t.dir, "audio", D, "manifest.json"), JSON.stringify(m));
  };
  const s = (text: string, start: number, end: number, articleId?: string) => ({ text, start, end, articleId });
  it("reprend ses temps et retrouve l'image de l'article", async () => {
    put({ version: 1, voice: "Voix fictive", chapters: [{ title: "À la une", file: "une.mp3", sentences: [s("Bonjour.", 0, 1), s("Premier.", 1, 2, "un"), s("Suite.", 2, 3, "un")] }] });
    const r = (await producedTracks(D, script))!;
    expect(r.tracks[0].marks[1]).toEqual({ start: 1, end: 2 });
    expect(r.tracks[0].cues.map((c) => [c.at, c.title])).toEqual([[0, "À la une"], [1, "Premier sujet"]]);
  });
  it("absent, incohérent ou avec un chemin interdit : la voix de DAILY reste utilisée", async () => {
    expect(await producedTracks(D, script)).toBeNull();
    put({ version: 1, voice: "V", chapters: [{ title: "A", file: "a.mp3", sentences: [s("x", 2, 1)] }] });
    expect(await producedTracks(D, script)).toBeNull();
    put({ version: 1, voice: "V", chapters: [{ title: "A", file: "../../secret.mp3", sentences: [s("x", 0, 1)] }] });
    expect(await producedTracks(D, script)).toBeNull();
  });
});
