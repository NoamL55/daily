import { PGlite } from "@electric-sql/pglite";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadBriefing } from "@/lib/briefings";
import { setDatabase } from "@/lib/db/client";
import { noteRepoSync } from "@/lib/notifications/scheduler";
import { publishBriefing, publishUpdate, restoreVersion } from "@/lib/publish";
import { FsStore } from "@/lib/store/fs";
import { gitSha, LiveStore } from "@/lib/store/live";
import { getLiveStore, StoreError, type BriefingStore } from "@/lib/store";
import { DATE, article, minimalBriefing, useTempData as tempData, writeBriefingFile, writeUpdateFile } from "./_helpers";

let pg: PGlite;
let data: ReturnType<typeof tempData>;
beforeAll(async () => {
  pg = new PGlite();
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
});
afterAll(async () => {
  setDatabase(null);
  await pg.close();
});
beforeEach(async () => {
  data?.cleanup();
  data = tempData();
  await getLiveStore()!.copyState();
  await pg.exec("DELETE FROM edition_files");
  getLiveStore()!.refresh();
});
const edition = (at: string, greeting: string, more = {}) => minimalBriefing(DATE, { generatedAt: at, updatedAt: at, greeting, ...more });
const text = (o: unknown) => JSON.stringify(o);
const T = (h: string) => `${DATE}T${h}:00+01:00`;
const shown = async () => { const r = await loadBriefing(DATE); return r?.ok ? r.value.briefing.greeting : null; };

/** Dépôt coupé : toute lecture et toute écriture échouent. */
const down = (): BriefingStore => new Proxy({ kind: "github" } as BriefingStore, { get: (t, k) => (k === "kind" ? "github" : k === "then" ? undefined : async () => { throw new StoreError("GitHub est injoignable", "unavailable"); }) });

describe("éditions en base et dans le dépôt", () => {
  it("empreinte identique à celle de git", () => {
    expect(gitSha("hello\n")).toBe("ce013625030ba8dba906f756967f9e9ca394464a");
  });

  it("publie, affiche aussitôt et copie dans le dépôt", async () => {
    expect((await publishBriefing(edition(T("08:00"), "Bonjour"), "test")).ok).toBe(true);
    expect(await shown()).toBe("Bonjour");
    expect(JSON.parse(readFileSync(path.join(data.dir, "briefings", `${DATE}.json`), "utf8")).greeting).toBe("Bonjour");
    expect(await getLiveStore()!.copyState()).toMatchObject({ pending: 0, error: null });
    // La base seule suffit : la copie peut disparaître.
    rmSync(path.join(data.dir, "briefings"), { recursive: true });
    getLiveStore()!.refresh();
    expect(await shown()).toBe("Bonjour");
  });

  it("GitHub en panne : la publication réussit, s'affiche, et la copie part au retour", async () => {
    const broken = new LiveStore(down());
    await broken.writeBriefing(DATE, text(edition(T("08:00"), "Sans GitHub")), "test");
    expect(JSON.parse((await broken.readBriefing(DATE))!).greeting).toBe("Sans GitHub");
    expect((await broken.index()).briefings).toEqual([DATE]);
    expect(await broken.copyState()).toMatchObject({ pending: 1, error: "GitHub est injoignable" });
    const back = new LiveStore(new FsStore(data.dir));
    expect(await back.copyPending()).toEqual({ copied: 1, failed: 0 });
    expect(JSON.parse(readFileSync(path.join(data.dir, "briefings", `${DATE}.json`), "utf8")).greeting).toBe("Sans GitHub");
  });

  it("base en panne : le dépôt prend le relais, en lecture et en écriture", async () => {
    const store = new LiveStore(new FsStore(data.dir));
    setDatabase({ query: async () => { throw new Error("base arrêtée"); } });
    try {
      await store.writeBriefing(DATE, text(edition(T("08:00"), "Sans base")), "test");
      expect(JSON.parse((await store.readBriefing(DATE))!).greeting).toBe("Sans base");
    } finally {
      setDatabase({ query: async (t, params = []) => (await pg.query(t, params as never[])).rows as never });
    }
  });

  it("un fichier déposé dans le dépôt après une publication en base l'emporte ; un plus ancien non", async () => {
    await publishBriefing(edition(T("08:00"), "Base"), "test");
    writeBriefingFile(data.dir, DATE, edition(T("07:00"), "Dépôt ancien"));
    getLiveStore()!.refresh();
    expect(await shown()).toBe("Base");
    writeBriefingFile(data.dir, DATE, edition(T("09:00"), "Dépôt récent"));
    getLiveStore()!.refresh();
    expect(await shown()).toBe("Dépôt récent");
    // La copie en attente n'écrase jamais ce dépôt plus récent.
    await pg.exec("UPDATE edition_files SET copied_at = NULL");
    await getLiveStore()!.copyPending();
    expect(JSON.parse(readFileSync(path.join(data.dir, "briefings", `${DATE}.json`), "utf8")).greeting).toBe("Dépôt récent");
    // Et publier de nouveau en base reprend la main.
    await publishBriefing(edition(T("09:00"), "Base corrigée"), "test");
    expect(await shown()).toBe("Base corrigée");
  });

  it("les rubriques des deux canaux s'additionnent", async () => {
    await publishBriefing(edition(T("08:00"), "Bonjour"), "test");
    writeUpdateFile(data.dir, DATE, "081000-psg.json", { schemaVersion: "1.0", date: DATE, updatedAt: T("08:10"), patch: { psg: { news: [article("depot")] } } });
    getLiveStore()!.refresh();
    expect((await publishUpdate(DATE, { news: { world: [article("base", { title: "Autre sujet" })] } }, "test")).ok).toBe(true);
    const r = await loadBriefing(DATE);
    expect(r?.ok && [r.value.briefing.psg.news.length, r.value.briefing.news.world.length]).toEqual([1, 1]);
    expect((await getLiveStore()!.foreignFiles(DATE)).map((f) => f.split(":")[0])).toEqual(["081000-psg.json"]);
  });

  it("journal : un dépôt extérieur est noté une fois, les copies de DAILY jamais", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<div>", { status: 200 })));
    await pg.exec("DELETE FROM notif_state WHERE key = 'depot'");
    const now = new Date(T("08:30"));
    const note = () => { getLiveStore()!.refresh(); return noteRepoSync(now, "boucle", "https://daily.example"); };
    try {
      writeBriefingFile(data.dir, DATE, edition(T("08:00"), "Déposé"));
      expect(await note()).toBe(true);
      expect(await note()).toBe(false);
      await publishUpdate(DATE, { news: { world: [article("a")] } }, "test");
      expect(await note()).toBe(false);
      writeUpdateFile(data.dir, DATE, "081000-psg.json", { schemaVersion: "1.0", date: DATE, updatedAt: T("08:10"), patch: { psg: { news: [article("depot")] } } });
      expect(await note()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);

  it("une republication complète ne peut pas faire disparaître une rubrique ajoutée ensuite", async () => {
    await publishBriefing(edition(T("08:00"), "Bonjour"), "test");
    await publishUpdate(DATE, { news: { world: [article("a")] } }, "test");
    const r = await publishBriefing(edition(T("23:00"), "Tout court"), "test");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join()).toMatch(/news\.world/);
  });

  it("chaque version reste lisible et se restaure", async () => {
    await publishBriefing(edition(T("08:00"), "Première"), "test");
    await publishBriefing(edition(T("08:30"), "Seconde"), "test");
    const versions = (await getLiveStore()!.history(DATE)).filter((v) => v.version.startsWith("base-"));
    expect(versions).toHaveLength(2);
    expect((await restoreVersion(DATE, versions[1].version, "test")).ok).toBe(true);
    expect(await shown()).toBe("Première");
  });

  it("une publication faite par un autre serveur se voit en deux secondes au plus", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const [a, b] = [new LiveStore(new FsStore(data.dir)), new LiveStore(new FsStore(data.dir))];
      expect(await b.readBriefing(DATE)).toBeNull();
      await a.writeBriefing(DATE, text(edition(T("08:00"), "Autre serveur")), "test");
      vi.setSystemTime(Date.now() + 2000);
      expect(JSON.parse((await b.readBriefing(DATE))!).greeting).toBe("Autre serveur");
    } finally {
      vi.useRealTimers();
    }
  });
});
