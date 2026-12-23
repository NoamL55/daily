import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getEdition, listEditions, loadBriefing } from "@/lib/briefings";
import { publicationReport } from "@/lib/publication";
import { article, minimalBriefing, useTempData, writeBriefingFile, writeUpdateFile } from "./_helpers";

/** Trois publications quotidiennes fictives, sans redéploiement : la même application lit chaque jour la nouvelle édition. */
const DAYS = ["2027-02-01", "2027-02-02", "2027-02-03"];
const item = (id: string, title: string) => article(id, { title, sources: [{ name: "Source", url: `https://example.com/${id}` }] });
const TOPICS = ["Éclipse observée au Chili", "Grève des ports danois", "Nouveau pont inauguré à Lyon"];

let dir: string;
let cleanup: () => void;
beforeEach(() => {
  ({ dir, cleanup } = useTempData());
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("trois journées publiées de suite", () => {
  it("chaque matin remplace la veille, qui reste consultable à l'identique", async () => {
    for (const [i, day] of DAYS.entries()) {
      // Avant la publication : la veille reste affichée et n'est jamais présentée comme l'édition du jour.
      vi.setSystemTime(new Date(`${day}T06:30:00+01:00`));
      const before = await getEdition();
      expect(before.isToday).toBe(false);
      if (i) expect(before.loaded?.briefing.date).toBe(DAYS[i - 1]);

      writeBriefingFile(dir, day, minimalBriefing(day, { news: { world: [item(`sujet-${i}`, TOPICS[i]), ...(i ? [item(`sujet-${i - 1}`, TOPICS[i - 1])] : [])] } }));
      vi.setSystemTime(new Date(`${day}T09:00:00+01:00`));
      const after = await getEdition();
      expect(after.isToday).toBe(true);
      expect(after.loaded?.briefing.date).toBe(day);
      // Le sujet de la veille, renvoyé sans évolution, n'est pas remontré.
      expect(after.loaded?.briefing.news.world.map((a) => a.title)).toEqual([TOPICS[i]]);
      expect((await publicationReport(day)).date).toBe(day);
    }
    expect([...(await listEditions())].sort()).toEqual(DAYS);
    for (const [i, day] of DAYS.entries()) {
      const old = await loadBriefing(day);
      expect(old?.ok && old.value.briefing.news.world[0].title).toBe(TOPICS[i]);
    }
  });

  it("une édition illisible ou une actualisation tardive ne touche pas les autres jours", async () => {
    writeBriefingFile(dir, DAYS[0], minimalBriefing(DAYS[0], { news: { world: [item("a", TOPICS[0])] } }));
    writeBriefingFile(dir, DAYS[1], "{ cassé");
    vi.setSystemTime(new Date(`${DAYS[1]}T09:00:00+01:00`));
    const e = await getEdition();
    expect(e.isToday).toBe(false);
    expect(e.loaded?.briefing.date).toBe(DAYS[0]);
    expect(e.failures.map((f) => f.date)).toEqual([DAYS[1]]);
    writeUpdateFile(dir, DAYS[0], "b.json", { schemaVersion: "1.0", date: DAYS[0], updatedAt: `${DAYS[0]}T18:00:00+01:00`, patch: { news: { world: [item("b", TOPICS[1])] } } });
    const first = await loadBriefing(DAYS[0]);
    expect(first?.ok && first.value.briefing.news.world.map((a) => a.id)).toEqual(["a", "b"]);
  });
});
