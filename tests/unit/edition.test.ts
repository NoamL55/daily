import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allArticles, getEdition, listEditions, loadBriefing } from "@/lib/briefings";
import { NOW, article, loadExample, minimalBriefing, useTempData, writeBriefingFile, writeUpdateFile } from "./_helpers";

let dir: string;
let cleanup: () => void;

beforeEach(() => {
  ({ dir, cleanup } = useTempData());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW); // lundi 21 décembre 2026, 09:00 à Paris
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.DAILY_RETENTION_DAYS;
  cleanup();
});

describe("getEdition", () => {
  it("dossier vide (ou absent) : aucune édition, aucune erreur", async () => {
    const edition = await getEdition();
    expect(edition).toEqual({ today: "2026-12-21", loaded: null, isToday: false, isArchive: false, failures: [], repeats: [], storeError: null, editions: [] });
    expect(await listEditions()).toEqual([]);
    expect(await loadBriefing("2026-12-21")).toBeNull();
  });

  it("sert l'édition du jour quand elle est valide", async () => {
    writeBriefingFile(dir, "2026-12-21", loadExample());
    writeBriefingFile(dir, "2026-12-20", minimalBriefing("2026-12-20"));
    const edition = await getEdition();
    expect(edition.loaded?.briefing.date).toBe("2026-12-21");
    expect(edition.isToday).toBe(true);
    expect(edition.isArchive).toBe(false);
    expect(edition.failures).toEqual([]);
    expect(edition.editions).toEqual(["2026-12-21", "2026-12-20"]);
  });

  it("récupère le dernier briefing valide quand le plus récent est invalide, et remplit failures", async () => {
    const broken = minimalBriefing("2026-12-21", { news: { world: [article("a1", { sources: [] })] } });
    writeBriefingFile(dir, "2026-12-21", broken);
    writeBriefingFile(dir, "2026-12-20", minimalBriefing("2026-12-20", { greeting: "Édition d'hier" }));
    writeBriefingFile(dir, "2026-12-19", minimalBriefing("2026-12-19"));
    const edition = await getEdition();
    expect(edition.loaded?.briefing.date).toBe("2026-12-20");
    expect(edition.loaded?.briefing.greeting).toBe("Édition d'hier");
    expect(edition.isToday).toBe(false);
    expect(edition.isArchive).toBe(false);
    expect(edition.storeError).toBeNull();
    expect(edition.failures).toHaveLength(1);
    expect(edition.failures[0].date).toBe("2026-12-21");
    expect(edition.failures[0].errors.join("\n")).toMatch(/news\.world\.0\.sources/);
  });

  it("traite de la même façon un JSON cassé, un fichier vide et une date qui ne correspond pas au nom du fichier", async () => {
    writeBriefingFile(dir, "2026-12-21", "{ ceci n'est pas du JSON");
    writeBriefingFile(dir, "2026-12-20", "");
    writeBriefingFile(dir, "2026-12-19", minimalBriefing("2026-12-18"));
    writeBriefingFile(dir, "2026-12-18", minimalBriefing("2026-12-18"));
    const edition = await getEdition();
    expect(edition.loaded?.briefing.date).toBe("2026-12-18");
    expect(edition.failures.map((f) => f.date)).toEqual(["2026-12-21", "2026-12-20", "2026-12-19"]);
    expect(edition.failures[0].errors[0]).toMatch(/^JSON invalide/);
    expect(edition.failures[2].errors[0]).toBe("Le champ date (2026-12-18) ne correspond pas au nom du fichier (2026-12-19)");
  });

  it("ne renvoie rien (sans planter) quand toutes les éditions sont invalides", async () => {
    writeBriefingFile(dir, "2026-12-21", "{}");
    writeBriefingFile(dir, "2026-12-20", "null");
    const edition = await getEdition();
    expect(edition.loaded).toBeNull();
    expect(edition.failures.map((f) => f.date)).toEqual(["2026-12-21", "2026-12-20"]);
    expect(edition.storeError).toBeNull();
  });

  it("ignore un brouillon et sert la dernière édition publiée, sans le compter comme un échec", async () => {
    writeBriefingFile(dir, "2026-12-21", minimalBriefing("2026-12-21", { status: "draft", greeting: "Brouillon" }));
    writeBriefingFile(dir, "2026-12-20", minimalBriefing("2026-12-20", { greeting: "Publié" }));
    const edition = await getEdition();
    expect(edition.loaded?.briefing.greeting).toBe("Publié");
    expect(edition.loaded?.briefing.status).toBe("published");
    expect(edition.isToday).toBe(false);
    expect(edition.failures).toEqual([]);
  });

  it("n'affiche rien si le seul briefing est un brouillon", async () => {
    writeBriefingFile(dir, "2026-12-21", minimalBriefing("2026-12-21", { status: "draft" }));
    expect((await getEdition()).loaded).toBeNull();
  });

  it("ignore une édition datée dans le futur", async () => {
    writeBriefingFile(dir, "2026-12-22", minimalBriefing("2026-12-22", { greeting: "Demain" }));
    writeBriefingFile(dir, "2026-12-21", minimalBriefing("2026-12-21", { greeting: "Aujourd'hui" }));
    const edition = await getEdition();
    expect(edition.loaded?.briefing.greeting).toBe("Aujourd'hui");
    expect(edition.editions).toEqual(["2026-12-21"]);
    expect((await getEdition("2026-12-22")).loaded).toBeNull();
  });

  it("ignore les fichiers qui ne sont pas des briefings datés", async () => {
    writeBriefingFile(dir, "notes", minimalBriefing("2026-12-21"));
    writeBriefingFile(dir, "2026-12-21.backup", minimalBriefing("2026-12-21"));
    expect((await getEdition()).editions).toEqual([]);
  });

  it("consultation d'une ancienne édition", async () => {
    writeBriefingFile(dir, "2026-12-21", minimalBriefing("2026-12-21", { greeting: "Aujourd'hui" }));
    writeBriefingFile(dir, "2026-12-15", minimalBriefing("2026-12-15", { greeting: "Mardi dernier" }));
    const edition = await getEdition("2026-12-15");
    expect(edition.loaded?.briefing.greeting).toBe("Mardi dernier");
    expect(edition.isArchive).toBe(true);
    expect(edition.isToday).toBe(false);
    expect(edition.editions).toEqual(["2026-12-21", "2026-12-15"]);
  });

  it("ancienne édition : les actualisations partielles de ce jour-là sont appliquées", async () => {
    writeBriefingFile(dir, "2026-12-15", minimalBriefing("2026-12-15", { greeting: "Avant" }));
    writeUpdateFile(dir, "2026-12-15", "120000-abc.json", { schemaVersion: "1.0", date: "2026-12-15", updatedAt: "2026-12-15T12:00:00+01:00", patch: { greeting: "Après" } });
    const edition = await getEdition("2026-12-15");
    expect(edition.loaded?.briefing.greeting).toBe("Après");
    expect(edition.loaded?.appliedUpdates.map((u) => u.name)).toEqual(["120000-abc.json"]);
  });

  it("ancienne édition absente ou invalide : rien d'affiché, jamais une autre date à la place", async () => {
    writeBriefingFile(dir, "2026-12-21", minimalBriefing("2026-12-21"));
    writeBriefingFile(dir, "2026-12-14", "{ cassé");
    const missing = await getEdition("2026-12-10");
    expect(missing).toMatchObject({ loaded: null, isArchive: true, failures: [] });
    const broken = await getEdition("2026-12-14");
    expect(broken.loaded).toBeNull();
    expect(broken.isArchive).toBe(true);
    expect(broken.failures.map((f) => f.date)).toEqual(["2026-12-14"]);
  });

  it("une date demandée mal formée ou égale à aujourd'hui revient à l'édition courante", async () => {
    writeBriefingFile(dir, "2026-12-21", minimalBriefing("2026-12-21"));
    for (const requested of ["2026-12-21", "hier", "../2026-12-20", "", null, undefined]) {
      const edition = await getEdition(requested);
      expect(edition.loaded?.briefing.date).toBe("2026-12-21");
      expect(edition.isArchive).toBe(false);
      expect(edition.isToday).toBe(true);
    }
  });

  it("rétention : DAILY_RETENTION_DAYS masque les éditions trop anciennes", async () => {
    for (const date of ["2026-12-21", "2026-12-19", "2026-12-18", "2026-12-10"]) writeBriefingFile(dir, date, minimalBriefing(date));
    expect(await listEditions()).toEqual(["2026-12-21", "2026-12-19", "2026-12-18", "2026-12-10"]);

    process.env.DAILY_RETENTION_DAYS = "2";
    expect(await listEditions()).toEqual(["2026-12-21", "2026-12-19"]);
    expect((await getEdition()).editions).toEqual(["2026-12-21", "2026-12-19"]);
    expect((await getEdition("2026-12-19")).loaded?.briefing.date).toBe("2026-12-19");
    expect(await getEdition("2026-12-18")).toMatchObject({ loaded: null, isArchive: true });
    expect(await getEdition("2026-12-10")).toMatchObject({ loaded: null, isArchive: true });

    process.env.DAILY_RETENTION_DAYS = "30";
    expect(await listEditions()).toHaveLength(4);
    for (const off of ["0", "", "-5", "abc"]) {
      process.env.DAILY_RETENTION_DAYS = off;
      expect(await listEditions()).toHaveLength(4);
    }
  });

  it("rétention : le repli sur le dernier briefing valide ne sort pas de la fenêtre", async () => {
    process.env.DAILY_RETENTION_DAYS = "3";
    writeBriefingFile(dir, "2026-12-21", "{ cassé");
    writeBriefingFile(dir, "2026-12-10", minimalBriefing("2026-12-10"));
    const edition = await getEdition();
    expect(edition.loaded).toBeNull();
    expect(edition.failures.map((f) => f.date)).toEqual(["2026-12-21"]);
  });

  it("le jour change à minuit heure de Paris", async () => {
    writeBriefingFile(dir, "2026-12-21", minimalBriefing("2026-12-21"));
    writeBriefingFile(dir, "2026-12-22", minimalBriefing("2026-12-22"));
    vi.setSystemTime(new Date("2026-12-21T22:59:00Z")); // 23:59 à Paris
    expect((await getEdition()).loaded?.briefing.date).toBe("2026-12-21");
    vi.setSystemTime(new Date("2026-12-21T23:01:00Z")); // 00:01 à Paris, le 22
    const edition = await getEdition();
    expect(edition.today).toBe("2026-12-22");
    expect(edition.loaded?.briefing.date).toBe("2026-12-22");
    expect(edition.isToday).toBe(true);
  });
});

describe("allArticles", () => {
  it("rassemble les articles de toutes les rubriques avec leur section", async () => {
    writeBriefingFile(dir, "2026-12-21", loadExample());
    const { loaded } = await getEdition();
    const all = allArticles(loaded!.briefing);
    expect(all).toHaveLength(19);
    expect([...new Set(all.map((a) => a.section))]).toEqual(["monde", "france", "paris", "tech", "psg", "jeux", "gamedev"]);
    expect(new Set(all.map((a) => a.article.id)).size).toBe(19);
  });
});
