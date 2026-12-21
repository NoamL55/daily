import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DATE, NOW, article, loadExample, minimalBriefing, useTempData, writeBriefingFile } from "./_helpers";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) as string } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

import { GET as getInnovations, PATCH as patchInnovations } from "@/app/api/v1/innovations/[project]/route";
import { SESSION_COOKIE, createSessionToken } from "@/lib/auth/session";
import { allArticles, loadBriefing } from "@/lib/briefings";
import { MARKDOWN_PATHS, renderInnovationsMarkdown } from "@/lib/innovation-markdown";
import { byCategory, innovationStats, overTime } from "@/lib/innovation-meta";
import { loadInnovations, upsertInnovations } from "@/lib/innovations";
import { publishArticle, publishBriefing, publishUpdate } from "@/lib/publish";
import { SECTION_KEYS } from "@/lib/schema/briefing";
import { INNOVATION_PROJECTS, InnovationSchema, innovationKey, isInnovationProject, validateInnovationFile, type Innovation, type InnovationFile } from "@/lib/schema/innovation";
import { validateBriefing } from "@/lib/schema/validate";
import { runInnovationsMarkdown } from "../../scripts/build-innovations-md";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const exampleFile = (project: string): Json => JSON.parse(readFileSync(path.join(process.cwd(), "examples", `innovations.${project}.example.json`), "utf8"));

/** Fiche minimale valide. */
function fiche(id: string, name: string, overrides: Json = {}): Json {
  return {
    id,
    name,
    category: "Catégorie Démo",
    discoveredAt: "2026-11-02",
    description: "Fiche de test fictive.",
    officialSource: { name: "Source de démonstration", url: "https://example.com/demo/source" },
    cost: { kind: "free" },
    hardware: { compatibility: "compatible" },
    difficulty: "low",
    useCase: "Usage de test fictif.",
    priority: "medium",
    maturity: "stable",
    status: "to-study",
    ...overrides,
  };
}
const fileOf = (items: Json[], overrides: Json = {}): Json => ({ schemaVersion: "1.0", project: "dars", updatedAt: "2026-12-21T08:00:00+01:00", items, ...overrides });
const parsed = (items: Json[]): Innovation[] => items.map((i) => InnovationSchema.parse(i));

function expectInvalid(input: unknown, pattern: RegExp) {
  const result = validateInnovationFile(input);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.errors.join("\n")).toMatch(pattern);
}

describe("validation d'une base d'innovations", () => {
  it("accepte une base vide et applique les valeurs par défaut d'une fiche minimale", () => {
    expect(validateInnovationFile(fileOf([]))).toMatchObject({ ok: true, data: { items: [] } });
    const result = validateInnovationFile(fileOf([fiche("a", "Technologie Démo A")]));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.items[0]).toMatchObject({ benefits: [], risks: [], dependencies: [], alternatives: [], history: [] });
  });

  it("accepte les deux projets connus et refuse les autres", () => {
    expect([...INNOVATION_PROJECTS]).toEqual(["dars", "le-dernier-soleil"]);
    for (const project of INNOVATION_PROJECTS) expect(validateInnovationFile(fileOf([], { project })).ok).toBe(true);
    expectInvalid(fileOf([], { project: "autre-projet" }), /^project : /m);
    expect(isInnovationProject("dars")).toBe(true);
    expect(isInnovationProject("DARS")).toBe(false);
    expect(isInnovationProject("../dars")).toBe(false);
    expect(isInnovationProject(undefined)).toBe(false);
  });

  it("refuse deux fiches portant le même identifiant", () => {
    expectInvalid(fileOf([fiche("a", "Technologie Démo A"), fiche("a", "Technologie Démo B")]), /Identifiant en double « a »/);
  });

  it("refuse deux fiches portant le même nom, quels que soient accents, casse, espaces et ponctuation", () => {
    for (const twin of ["Technologie Démo A", "technologie demo a", "  TECHNOLOGIE   DÉMO  A ", "Technologie-Démo_A", "Technologie De\u0301mo A", "TechnologieDémoA"]) {
      expectInvalid(fileOf([fiche("a", "Technologie Démo A"), fiche("b", twin)]), /Doublon : « .* » existe déjà sous l'identifiant « a »/);
    }
    expect(validateInnovationFile(fileOf([fiche("a", "Technologie Démo A"), fiche("b", "Technologie Démo A2")])).ok).toBe(true);
  });

  it("innovationKey ignore l'habillage du nom mais distingue des noms différents", () => {
    expect(innovationKey("Technologie Démo A")).toBe("technologiedemoa");
    expect(innovationKey("  technologie-DEMO_a!  ")).toBe("technologiedemoa");
    expect(innovationKey("Modèle Démo X 2")).not.toBe(innovationKey("Modèle Démo X 3"));
  });

  it.each(["http://example.com/doc", "javascript:alert(1)", "//example.com", "ftp://example.com/x"])("refuse l'URL non https %s", (url) => {
    expectInvalid(fileOf([fiche("a", "A", { documentationUrl: url })]), /items\.0\.documentationUrl : URL https:\/\/ attendue/);
    expectInvalid(fileOf([fiche("a", "A", { githubUrl: url })]), /items\.0\.githubUrl : URL https:\/\/ attendue/);
    expectInvalid(fileOf([fiche("a", "A", { officialSource: { name: "Source", url } })]), /items\.0\.officialSource\.url : URL https:\/\/ attendue/);
    expectInvalid(fileOf([fiche("a", "A", { video: { url, title: "Vidéo" } })]), /items\.0\.video\.url/);
  });

  it("refuse un état, une priorité, une maturité, un coût ou une compatibilité inconnus", () => {
    expectInvalid(fileOf([fiche("a", "A", { status: "adopté" })]), /items\.0\.status/);
    expectInvalid(fileOf([fiche("a", "A", { priority: "urgent" })]), /items\.0\.priority/);
    expectInvalid(fileOf([fiche("a", "A", { maturity: "neuf" })]), /items\.0\.maturity/);
    expectInvalid(fileOf([fiche("a", "A", { cost: { kind: "cher" } })]), /items\.0\.cost\.kind/);
    expectInvalid(fileOf([fiche("a", "A", { hardware: { compatibility: "oui" } })]), /items\.0\.hardware\.compatibility/);
    expectInvalid(fileOf([fiche("a", "A", { history: [{ date: "2026-12-21", status: "adopté", note: "x" }] })]), /items\.0\.history\.0\.status/);
  });

  it("refuse une fiche sans source officielle, une date mal formée, un identifiant instable, une mauvaise version", () => {
    const noSource = fiche("a", "A");
    delete noSource.officialSource;
    expectInvalid(fileOf([noSource]), /items\.0\.officialSource/);
    expectInvalid(fileOf([fiche("a", "A", { discoveredAt: "21/12/2026" })]), /items\.0\.discoveredAt : Date attendue au format AAAA-MM-JJ/);
    expectInvalid(fileOf([fiche("avec espace", "A")]), /items\.0\.id/);
    expectInvalid(fileOf([], { schemaVersion: "2.0" }), /^schemaVersion : /m);
    expectInvalid(fileOf([], { updatedAt: "hier" }), /updatedAt : Date-heure ISO 8601 attendue/);
    for (const input of [null, [], "texte"]) expect(validateInnovationFile(input).ok).toBe(false);
  });
});

describe("exemples et bases réelles", () => {
  const STATUSES = ["integrated", "promising", "rejected", "to-study", "to-test", "validated"];
  it.each(INNOVATION_PROJECTS)("examples/innovations.%s.example.json est valide, fictif et couvre toutes les valeurs", (project) => {
    const raw = exampleFile(project);
    const result = validateInnovationFile(raw);
    if (!result.ok) throw new Error(result.errors.join("\n"));
    const { items } = result.data;
    expect(result.data.demo).toBe(true);
    expect(result.data.project).toBe(project);
    expect(JSON.parse(JSON.stringify(result.data))).toEqual(raw);
    expect(items.length).toBeGreaterThanOrEqual(6);
    expect(items.length).toBeLessThanOrEqual(8);
    const values = (pick: (i: Innovation) => string) => [...new Set(items.map(pick))].sort();
    expect(values((i) => i.status)).toEqual(STATUSES);
    expect(values((i) => i.priority)).toEqual(["critical", "high", "low", "medium"]);
    expect(values((i) => i.maturity)).toEqual(["beta", "experimental", "mature", "research", "stable", "unknown"]);
    expect(values((i) => i.hardware.compatibility)).toEqual(["compatible", "incompatible", "limited", "unknown"]);
    expect(values((i) => i.cost.kind)).toEqual(["free", "freemium", "paid", "unknown"]);
    expect(values((i) => i.category).length).toBeGreaterThanOrEqual(3);
    expect(values((i) => i.discoveredAt.slice(0, 7)).length).toBeGreaterThanOrEqual(4);
    expect(innovationStats(items, "2026-12-21").newThisWeek).toBe(2);
    for (const item of items) {
      expect(item.name).toMatch(/^Technologie Démo [A-H]/);
      expect(item.officialSource.name).toBe("Source de démonstration");
      expect(item.officialSource.url).toMatch(/^https:\/\/example\.com\//);
      expect(item.history.length).toBeGreaterThan(0);
      expect(item.history[item.history.length - 1].status).toBe(item.status);
    }
    if (project === "le-dernier-soleil") {
      for (const item of items) {
        expect(item.engines?.length).toBeGreaterThan(0);
        expect(item.learningTime).toBeTruthy();
      }
      expect(items.filter((i) => i.charts?.length)).toHaveLength(1);
    } else {
      expect(values((i) => i.target ?? "")).toEqual(["both", "dars", "dars-enterprise"]);
    }
  });

  it.each(INNOVATION_PROJECTS)("data/innovations/%s.json est une base réelle vide : aucune innovation inventée", (project) => {
    const raw = JSON.parse(readFileSync(path.join(process.cwd(), "data", "innovations", `${project}.json`), "utf8"));
    expect(raw).toEqual({ schemaVersion: "1.0", project, updatedAt: "2026-12-21T00:00:00.000Z", items: [] });
    expect(validateInnovationFile(raw).ok).toBe(true);
  });

  it("le Markdown versionné dans docs/ est cohérent avec data/innovations (équivalent de --check)", () => {
    const result = runInnovationsMarkdown({ root: process.cwd(), check: true });
    expect(result.lines.join("\n")).not.toMatch(/ERREUR/);
    expect(result.code).toBe(0);
  });
});

describe("briefing : jeux vidéo, développement de jeu et renvois d'innovations", () => {
  const raw = loadExample();
  const result = validateBriefing(raw);
  if (!result.ok) throw new Error(result.errors.join("\n"));
  const b = result.data;

  it("l'exemple remplit gaming et gameDevelopment avec des données manifestement fictives", () => {
    expect(b.gaming.articles.length).toBeGreaterThanOrEqual(4);
    expect(b.gaming.articles.length).toBeLessThanOrEqual(5);
    expect(new Set(b.gaming.articles.map((a) => a.kind)).size).toBeGreaterThanOrEqual(4);
    for (const a of [...b.gaming.articles, ...b.gameDevelopment.articles]) {
      expect(a.title.startsWith("[DÉMO] ")).toBe(true);
      expect(a.sources[0].name).toBe("Source de démonstration");
    }
    for (const a of b.gaming.articles) {
      expect(a.game?.title).toMatch(/Jeu (Exemple|Démo)/);
      expect(a.game?.platforms.length).toBeGreaterThan(0);
    }
    expect(b.gaming.articles.map((a) => a.game?.engineConfirmation).filter(Boolean).sort()).toEqual(["hypothesis", "official"]);
    expect(b.gaming.articles.some((a) => a.game?.studio === "Studio Démo")).toBe(true);
    const trailers = b.gaming.articles.flatMap((a) => (a.game?.trailer ? [a.game.trailer.url] : []));
    expect(trailers).toHaveLength(1);
    expect(trailers[0]).toMatch(/^https:\/\/example\.com\//);
    expect(JSON.stringify(raw)).not.toMatch(/youtu\.?be/i);
    expect(b.gaming.releases).toHaveLength(4);
    expect(b.gaming.releases.filter((r) => !r.confirmed)).toHaveLength(1);
    expect(b.gaming.charts.length).toBeGreaterThanOrEqual(1);
    expect(b.gameDevelopment.articles).toHaveLength(2);
    expect(b.gameDevelopment.charts).toHaveLength(1);
    expect(Object.keys(b.freshness).sort()).toEqual([...SECTION_KEYS].sort());
  });

  it("les renvois de l'exemple pointent vers des fiches présentes dans les bases d'exemple", () => {
    const ids = (project: string) => exampleFile(project).items.map((i: Json) => i.id);
    expect(b.darsInnovations).toHaveLength(2);
    expect(b.lastSunInnovations).toHaveLength(2);
    for (const ref of b.darsInnovations) expect(ids("dars")).toContain(ref.id);
    for (const ref of b.lastSunInnovations) expect(ids("le-dernier-soleil")).toContain(ref.id);
    expect(b.darsInnovations.map((r) => r.isNew)).toEqual([true, false]);
  });

  it("un briefing sans ces rubriques reste valide (valeurs par défaut vides, jamais remplies artificiellement)", () => {
    const minimal = validateBriefing(minimalBriefing());
    expect(minimal.ok).toBe(true);
    if (!minimal.ok) return;
    expect(minimal.data.gaming).toEqual({ articles: [], releases: [], charts: [] });
    expect(minimal.data.gameDevelopment).toEqual({ articles: [], charts: [] });
    expect(minimal.data.darsInnovations).toEqual([]);
    expect(minimal.data.lastSunInnovations).toEqual([]);
  });

  it("refuse un type d'article inconnu, une bande-annonce non https, un identifiant partagé avec une autre rubrique", () => {
    const bad = (overrides: Json) => {
      const r = validateBriefing(minimalBriefing(DATE, overrides));
      return r.ok ? "" : r.errors.join("\n");
    };
    expect(bad({ gaming: { articles: [article("j1", { kind: "rumeur" })] } })).toMatch(/gaming\.articles\.0\.kind/);
    expect(bad({ gaming: { articles: [article("j1", { game: { trailer: { url: "http://example.com/v", title: "x" } } })] } })).toMatch(/gaming\.articles\.0\.game\.trailer\.url : URL https:\/\/ attendue/);
    expect(bad({ gaming: { articles: [article("j1", { game: { engineConfirmation: "probable" } })] } })).toMatch(/engineConfirmation/);
    expect(bad({ gaming: { releases: [{ id: "r1", title: "Jeu Exemple", date: "2027", platforms: [], source: { name: "Source de démonstration" } }] } })).toMatch(/gaming\.releases\.0\.confirmed/);
    expect(bad({ gaming: { articles: [article("meme-id")] }, news: { world: [article("meme-id")] } })).toMatch(/identifiant en double « meme-id »/);
    expect(bad({ gaming: { articles: [article("meme-id")] }, gameDevelopment: { articles: [article("meme-id")] } })).toMatch(/identifiant en double « meme-id »/);
    expect(bad({ darsInnovations: [{ id: "avec espace" }] })).toMatch(/darsInnovations\.0\.id/);
  });

  it("allArticles inclut les sections jeux et gamedev", () => {
    const all = allArticles(b);
    expect(all.filter((a) => a.section === "jeux")).toHaveLength(b.gaming.articles.length);
    expect(all.filter((a) => a.section === "gamedev")).toHaveLength(2);
  });
});

describe("avec un dossier de données temporaire", () => {
  let dir: string;
  let cleanup: () => void;
  const baseFile = (project = "dars") => path.join(dir, "innovations", `${project}.json`);
  const stored = (project = "dars"): InnovationFile => JSON.parse(readFileSync(baseFile(project), "utf8"));
  const tick = (ms = 1000) => vi.setSystemTime(new Date(Date.now() + ms));

  beforeEach(() => {
    ({ dir, cleanup } = useTempData());
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  describe("loadInnovations", () => {
    it("fichier absent : base vide, sans erreur", async () => {
      const { file, errors } = await loadInnovations("dars");
      expect(errors).toEqual([]);
      expect(file).toEqual({ schemaVersion: "1.0", project: "dars", updatedAt: "1970-01-01T00:00:00.000Z", items: [] });
      expect(existsSync(path.join(dir, "innovations"))).toBe(false);
    });

    it("fichier invalide, JSON cassé ou projet qui ne correspond pas : base vide + erreurs", async () => {
      mkdirSync(path.join(dir, "innovations"), { recursive: true });
      writeFileSync(baseFile(), "{ cassé");
      expect((await loadInnovations("dars")).errors[0]).toMatch(/^JSON invalide/);
      writeFileSync(baseFile(), JSON.stringify(fileOf([fiche("a", "A"), fiche("a", "B")])));
      expect(await loadInnovations("dars")).toMatchObject({ file: { items: [] }, errors: ["Identifiant en double « a »"] });
      writeFileSync(baseFile(), JSON.stringify(fileOf([fiche("a", "A")], { project: "le-dernier-soleil" })));
      expect((await loadInnovations("dars")).errors).toEqual(["Le champ project (le-dernier-soleil) ne correspond pas au fichier (dars)"]);
    });
  });

  describe("upsertInnovations", () => {
    it("crée la base et les fiches", async () => {
      const result = await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A"), fiche("demo-b", "Technologie Démo B")], "test");
      expect(result).toEqual({ ok: true, created: ["demo-a", "demo-b"], updated: [], unchanged: [], total: 2 });
      const file = stored();
      expect(file).toMatchObject({ schemaVersion: "1.0", project: "dars", updatedAt: NOW.toISOString() });
      expect(file.items.map((i) => i.id)).toEqual(["demo-a", "demo-b"]);
      expect(validateInnovationFile(file).ok).toBe(true);
      expect((await loadInnovations("dars")).file.items).toHaveLength(2);
      // L'autre projet n'est pas touché.
      expect(existsSync(baseFile("le-dernier-soleil"))).toBe(false);
      expect((await loadInnovations("le-dernier-soleil")).file.items).toEqual([]);
    });

    it("actualise par identifiant, même avec un fragment de fiche, sans doublon", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A", { benefits: ["Bénéfice 1"] }), fiche("demo-b", "Technologie Démo B")], "test");
      tick();
      const result = await upsertInnovations("dars", [{ id: "demo-a", description: "Description actualisée.", priority: "high" }], "test");
      expect(result).toEqual({ ok: true, created: [], updated: ["demo-a"], unchanged: [], total: 2 });
      const [a, b] = stored().items;
      expect(a).toMatchObject({ id: "demo-a", name: "Technologie Démo A", description: "Description actualisée.", priority: "high", benefits: ["Bénéfice 1"], updatedAt: "2026-12-21", status: "to-study" });
      expect(a.history).toEqual([]);
      expect(b).toEqual(InnovationSchema.parse(fiche("demo-b", "Technologie Démo B")));
    });

    it("actualise par NOM quand l'identifiant diffère : pas de doublon, identifiant et date de découverte d'origine conservés", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A", { discoveredAt: "2026-10-05" })], "test");
      tick();
      const twin = fiche("autre-identifiant", "  technologie DEMO-a ", { discoveredAt: "2026-12-21", description: "Même technologie, redécouverte." });
      const result = await upsertInnovations("dars", [twin], "test");
      expect(result).toEqual({ ok: true, created: [], updated: ["demo-a"], unchanged: [], total: 1 });
      const { items } = stored();
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ id: "demo-a", discoveredAt: "2026-10-05", description: "Même technologie, redécouverte.", updatedAt: "2026-12-21" });
    });

    it("conserve la date de découverte d'origine même lors d'une actualisation par identifiant", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A", { discoveredAt: "2026-10-05" })], "test");
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A", { discoveredAt: "2026-12-20", useCase: "Nouvel usage." })], "test");
      expect(stored().items[0]).toMatchObject({ discoveredAt: "2026-10-05", useCase: "Nouvel usage." });
    });

    it("deux fois la même technologie dans un seul envoi : une seule fiche", async () => {
      const result = await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A"), fiche("demo-a-bis", "technologie démo a", { priority: "high" })], "test");
      expect(result).toMatchObject({ ok: true, created: ["demo-a"], updated: ["demo-a"], total: 1 });
      expect(stored().items).toHaveLength(1);
      expect(stored().items[0].priority).toBe("high");
    });

    it("journalise un changement d'état dans l'historique", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A", { history: [{ date: "2026-11-02", status: "to-study", note: "Découverte." }] })], "test");
      vi.setSystemTime(new Date("2026-12-23T10:00:00+01:00"));
      expect(await upsertInnovations("dars", [{ id: "demo-a", status: "to-test" }], "publish-token")).toMatchObject({ ok: true, updated: ["demo-a"] });
      const item = stored().items[0];
      expect(item.status).toBe("to-test");
      expect(item.updatedAt).toBe("2026-12-23");
      expect(item.history).toEqual([
        { date: "2026-11-02", status: "to-study", note: "Découverte." },
        { date: "2026-12-23", status: "to-test", note: "État modifié par publish-token" },
      ]);
      // Sans changement d'état, aucune entrée n'est ajoutée.
      await upsertInnovations("dars", [{ id: "demo-a", priority: "critical" }], "test");
      expect(stored().items[0].history).toHaveLength(2);
    });

    it("n'ajoute pas d'entrée automatique quand l'envoi fournit lui-même l'historique", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A")], "test");
      const history = [{ date: "2026-12-21", status: "validated", note: "Essai concluant." }];
      await upsertInnovations("dars", [{ id: "demo-a", status: "validated", history }], "test");
      expect(stored().items[0].history).toEqual(history);
    });

    it("renvoi identique : unchanged, et le fichier n'est pas réécrit", async () => {
      const items = [fiche("demo-a", "Technologie Démo A"), fiche("demo-b", "Technologie Démo B")];
      await upsertInnovations("dars", items, "test");
      const before = readFileSync(baseFile(), "utf8");
      vi.setSystemTime(new Date("2026-12-24T10:00:00+01:00"));
      const result = await upsertInnovations("dars", JSON.parse(JSON.stringify(items)), "test");
      expect(result).toEqual({ ok: true, created: [], updated: [], unchanged: ["demo-a", "demo-b"], total: 2 });
      expect(readFileSync(baseFile(), "utf8")).toBe(before);
      expect(stored().updatedAt).toBe(NOW.toISOString());
      expect(stored().items[0].updatedAt).toBeUndefined();
      // Un fragment qui ne change rien est lui aussi sans effet.
      expect(await upsertInnovations("dars", [{ id: "demo-a", priority: "medium" }], "test")).toMatchObject({ ok: true, unchanged: ["demo-a"], updated: [] });
      expect(readFileSync(baseFile(), "utf8")).toBe(before);
    });

    it("mélange création, actualisation et fiche inchangée dans un même envoi", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A"), fiche("demo-b", "Technologie Démo B")], "test");
      const result = await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A"), { id: "demo-b", status: "promising" }, fiche("demo-c", "Technologie Démo C")], "test");
      expect(result).toEqual({ ok: true, created: ["demo-c"], updated: ["demo-b"], unchanged: ["demo-a"], total: 3 });
    });

    it("fiche invalide : rien n'est écrit, même si le reste de l'envoi est valide", async () => {
      const result = await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A"), fiche("demo-b", "Technologie Démo B", { status: "adopté", documentationUrl: "http://example.com" })], "test");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.join("\n")).toMatch(/items\.1\.documentationUrl : URL https:\/\/ attendue[\s\S]*items\.1\.status/);
      expect(existsSync(baseFile())).toBe(false);

      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A")], "test");
      const before = readFileSync(baseFile(), "utf8");
      tick();
      const cases: unknown[][] = [
        [{ id: "demo-a", priority: "urgent" }],
        [{ id: "demo-a", description: "Valide" }, { id: "demo-inconnu", description: "Fragment sans fiche existante" }],
        [fiche("demo-c", "Technologie Démo C"), "pas un objet"],
        [fiche("demo-c", "Technologie Démo C"), null],
      ];
      for (const items of cases) expect((await upsertInnovations("dars", items, "test")).ok).toBe(false);
      expect(readFileSync(baseFile(), "utf8")).toBe(before);
    });

    it("refuse un envoi vide ou qui n'est pas un tableau", async () => {
      for (const items of [[], undefined, null, {}, "texte"]) {
        expect(await upsertInnovations("dars", items, "test")).toEqual({ ok: false, errors: ["Champ items attendu : tableau non vide de fiches"] });
      }
      expect(existsSync(baseFile())).toBe(false);
    });

    it("refuse un contenu qui embarque un secret", async () => {
      const token = `ghp_${"aB3".repeat(12)}`;
      const result = await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A", { description: `Jeton d'accès : ${token}` })], "test");
      expect(result).toEqual({ ok: false, errors: ["Contenu refusé : semble contenir un secret (jeton GitHub)"] });
      expect(existsSync(baseFile())).toBe(false);
    });

    it("refuse d'écrire par-dessus une base existante invalide", async () => {
      mkdirSync(path.join(dir, "innovations"), { recursive: true });
      writeFileSync(baseFile(), "{ cassé");
      const result = await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A")], "test");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors[0]).toBe("La base existante est invalide, la corriger d'abord");
      expect(readFileSync(baseFile(), "utf8")).toBe("{ cassé");
    });

    it("refuse de renommer une fiche avec le nom d'une autre (doublon)", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A"), fiche("demo-b", "Technologie Démo B")], "test");
      const before = readFileSync(baseFile(), "utf8");
      const result = await upsertInnovations("dars", [{ id: "demo-b", name: "technologie démo a" }], "test");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors[0]).toMatch(/^Doublon : /);
      expect(readFileSync(baseFile(), "utf8")).toBe(before);
    });

    it("charge intégralement les exemples et les relit à l'identique", async () => {
      for (const project of INNOVATION_PROJECTS) {
        const example = exampleFile(project);
        const result = await upsertInnovations(project, example.items, "test");
        expect(result).toMatchObject({ ok: true, total: example.items.length, updated: [], unchanged: [] });
        expect(stored(project).items).toEqual(example.items);
      }
    });

    // COMPORTEMENT À TRANCHER (src/lib/innovations.ts, ligne 58 + src/lib/schema/merge.ts, ligne 34) : `history` est un
    // tableau sans identifiants, donc mergePatch le REMPLACE. Une fiche complète renvoyée avec `"history": []`
    // (sérialisation par défaut d'un éditeur) efface le journal des changements d'état déjà enregistré.
    // Attendu pour une base « cumulative » : journal conservé (unchanged). Observé : updated + historique vidé.
    it("renvoyer une fiche complète avec un historique vide n'efface pas le journal existant", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A")], "test");
      await upsertInnovations("dars", [{ id: "demo-a", status: "to-test" }], "test");
      expect(stored().items[0].history).toHaveLength(1);
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A", { status: "to-test", history: [] })], "test");
      expect(stored().items[0].history).toHaveLength(1);
    });
  });

  describe("Markdown", () => {
    it("contient chaque nom et chaque identifiant, regroupés par catégorie", () => {
      for (const project of INNOVATION_PROJECTS) {
        const result = validateInnovationFile(exampleFile(project));
        if (!result.ok) throw new Error("exemple invalide");
        const md = renderInnovationsMarkdown(result.data);
        for (const item of result.data.items) {
          expect(md).toContain(`### ${item.name}\n`);
          expect(md).toContain(`- **Identifiant** : \`${item.id}\``);
          expect(md).toContain(`| ${item.name} | ${item.category} |`);
          expect(md).toContain(`## ${item.category}\n`);
          expect(md).toContain(item.officialSource.url as string);
        }
        expect(md).toContain("> **Données de démonstration fictives.**");
        expect(md).toContain(`Dernière mise à jour : 2026-12-21 — ${result.data.items.length} fiches.`);
        expect(md).toContain(`data/innovations/${project}.json`);
        expect(md.match(/^### /gm)).toHaveLength(result.data.items.length);
        expect(md.endsWith("\n")).toBe(true);
        expect(md).not.toMatch(/undefined|null|\[object Object\]/);
      }
    });

    it("adapte le vocabulaire au projet", () => {
      const dars = validateInnovationFile(exampleFile("dars"));
      const lds = validateInnovationFile(exampleFile("le-dernier-soleil"));
      if (!dars.ok || !lds.ok) throw new Error("exemple invalide");
      const a = renderInnovationsMarkdown(dars.data);
      const b = renderInnovationsMarkdown(lds.data);
      expect(a.startsWith("# Nouveautés possibles pour DARS\n")).toBe(true);
      expect(a).toContain("**Fonctionnalité potentielle pour DARS**");
      expect(a).toContain("**Concerne** : DARS Enterprise");
      expect(b.startsWith("# Nouveautés possibles pour Le Dernier Soleil\n")).toBe(true);
      expect(b).toContain("**Cas d'utilisation dans Le Dernier Soleil**");
      expect(b).toContain("**Moteurs compatibles** : Moteur Démo 5, Moteur Exemple Libre");
      expect(b).toContain("**Temps d'apprentissage** : 2 jours");
      expect(b).toContain("**Vidéo de démonstration** : [");
    });

    it("base vide : un fichier court qui le dit clairement, sans bandeau de démonstration", () => {
      const md = renderInnovationsMarkdown({ schemaVersion: "1.0", project: "dars", updatedAt: "2026-12-21T00:00:00.000Z", items: [] });
      expect(md).toContain("Dernière mise à jour : 2026-12-21 — 0 fiche.");
      expect(md.endsWith("Aucune innovation enregistrée pour l'instant.\n")).toBe(true);
      expect(md).not.toContain("démonstration");
      expect(md).not.toContain("| Technologie |");
    });

    it("trie les fiches d'une catégorie par priorité puis par nom", () => {
      const file = validateInnovationFile(fileOf([fiche("z", "Zeta", { priority: "low" }), fiche("b", "Bêta", { priority: "critical" }), fiche("a", "Alpha", { priority: "critical" }), fiche("m", "Mu", { priority: "high" })]));
      if (!file.ok) throw new Error("invalide");
      expect([...renderInnovationsMarkdown(file.data).matchAll(/^### (.+)$/gm)].map((m) => m[1])).toEqual(["Alpha", "Bêta", "Mu", "Zeta"]);
    });

    it("script build-innovations-md : écriture, puis --check cohérent, incohérent après modification du JSON, en erreur si invalide ou absent", () => {
      const root = mkdtempSync(path.join(os.tmpdir(), "daily-md-"));
      try {
        const write = (project: string, content: unknown) => {
          mkdirSync(path.join(root, "data", "innovations"), { recursive: true });
          writeFileSync(path.join(root, "data", "innovations", `${project}.json`), typeof content === "string" ? content : JSON.stringify(content));
        };
        const target = (project: (typeof INNOVATION_PROJECTS)[number]) => path.join(root, ...MARKDOWN_PATHS[project].split("/"));

        expect(runInnovationsMarkdown({ root }).code).toBe(1); // bases absentes
        for (const project of INNOVATION_PROJECTS) write(project, exampleFile(project));
        expect(runInnovationsMarkdown({ root, check: true }).code).toBe(1); // Markdown pas encore généré
        expect(existsSync(target("dars"))).toBe(false); // --check n'écrit rien

        expect(runInnovationsMarkdown({ root })).toMatchObject({ code: 0 });
        for (const project of INNOVATION_PROJECTS) {
          const expected = validateInnovationFile(exampleFile(project));
          expect(readFileSync(target(project), "utf8")).toBe(expected.ok ? renderInnovationsMarkdown(expected.data) : "");
        }
        expect(runInnovationsMarkdown({ root, check: true }).code).toBe(0);
        // Fins de ligne Windows : toujours cohérent.
        writeFileSync(target("dars"), readFileSync(target("dars"), "utf8").replace(/\n/g, "\r\n"));
        expect(runInnovationsMarkdown({ root, check: true }).code).toBe(0);

        const changed = exampleFile("dars");
        changed.items[0].status = "validated";
        write("dars", changed);
        const before = readFileSync(target("dars"), "utf8");
        const check = runInnovationsMarkdown({ root, check: true });
        expect(check.code).toBe(1);
        expect(check.lines.join("\n")).toMatch(/NOUVEAUTES-DARS-POSSIBLES\.md diffère du JSON/);
        expect(check.lines.join("\n")).toMatch(/OK +docs\/NOUVEAUTES-DERNIER-SOLEIL-POSSIBLES\.md/);
        expect(readFileSync(target("dars"), "utf8")).toBe(before);
        expect(runInnovationsMarkdown({ root }).code).toBe(0);
        expect(runInnovationsMarkdown({ root, check: true }).code).toBe(0);

        const good = readFileSync(target("dars"), "utf8");
        for (const bad of ["{ cassé", fileOf([fiche("a", "A"), fiche("a", "B")]), fileOf([], { project: "le-dernier-soleil" })]) {
          write("dars", bad);
          expect(runInnovationsMarkdown({ root }).code).toBe(1);
          expect(readFileSync(target("dars"), "utf8")).toBe(good); // un JSON invalide n'écrase jamais le Markdown
        }
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    // LIMITE RÉELLE (src/lib/innovation-markdown.ts, ligne 55) : les cellules du tableau récapitulatif ne sont pas
    // échappées ; un nom ou une catégorie contenant « | » ajoute une colonne et casse le tableau.
    // Attendu : « \| » dans la cellule. Observé : barre verticale brute.
    it("une barre verticale dans un nom est échappée dans le tableau récapitulatif", () => {
      const file = validateInnovationFile(fileOf([fiche("a", "Technologie Démo A | édition B")]));
      if (!file.ok) throw new Error("invalide");
      const row = renderInnovationsMarkdown(file.data).split("\n").find((l) => l.startsWith("| Technologie Démo A")) as string;
      expect(row.split(/(?<!\\)\|/)).toHaveLength(6);
    });
  });

  describe("route /api/v1/innovations/[project]", () => {
    const TOKEN = `jeton-innovations-de-test-${"y".repeat(20)}`;
    const ORIGIN = "https://daily.example.test";
    let n = 0;
    let ip = "";
    const ctx = (project: string) => ({ params: Promise.resolve({ project }) });
    const req = (project: string, init: { method?: string; token?: string; body?: unknown; query?: string; headers?: Record<string, string> } = {}) => {
      const headers = new Headers({ host: "daily.example.test", "x-real-ip": ip, ...init.headers });
      if (init.token) headers.set("authorization", `Bearer ${init.token}`);
      return new Request(`${ORIGIN}/api/v1/innovations/${project}${init.query ?? ""}`, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
    };
    const get = (project: string, init: Parameters<typeof req>[1] = {}) => getInnovations(req(project, init), ctx(project));
    const patch = (project: string, body: unknown, init: Parameters<typeof req>[1] = {}) => patchInnovations(req(project, { method: "PATCH", body, token: TOKEN, ...init }), ctx(project));

    beforeAll(() => {
      process.env.DAILY_PUBLISH_TOKEN_SHA256 = createHash("sha256").update(TOKEN).digest("hex");
      process.env.DAILY_SESSION_SECRET = "secret-de-session-innovations-".repeat(2);
    });
    afterAll(() => {
      delete process.env.DAILY_PUBLISH_TOKEN_SHA256;
      delete process.env.DAILY_SESSION_SECRET;
    });
    beforeEach(() => {
      jar.clear();
      ip = `203.0.113.${++n}`;
    });

    it("401 sans authentification (lecture, Markdown et écriture), sans rien révéler ni écrire", async () => {
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A")], "test");
      const before = readFileSync(baseFile(), "utf8");
      for (const res of [await get("dars"), await get("dars", { query: "?format=markdown" }), await patch("dars", { items: [fiche("demo-b", "B")] }, { token: undefined })]) {
        expect(res.status).toBe(401);
        expect(await res.text()).not.toContain("Technologie");
      }
      expect((await get("dars", { token: "mauvais-jeton" })).status).toBe(401);
      expect(readFileSync(baseFile(), "utf8")).toBe(before);
    });

    it("GET : base vide quand rien n'est enregistré, puis JSON complet", async () => {
      const empty = await get("dars", { token: TOKEN });
      expect(empty.status).toBe(200);
      expect(empty.headers.get("cache-control")).toBe("private, no-store");
      expect(await empty.json()).toMatchObject({ schemaVersion: "1.0", project: "dars", items: [] });

      await upsertInnovations("le-dernier-soleil", exampleFile("le-dernier-soleil").items, "test");
      const full = await get("le-dernier-soleil", { token: TOKEN });
      const body = (await full.json()) as InnovationFile;
      expect(body.project).toBe("le-dernier-soleil");
      expect(body.items).toEqual(exampleFile("le-dernier-soleil").items);
      expect(((await (await get("dars", { token: TOKEN })).json()) as InnovationFile).items).toEqual([]);
    });

    it("GET ?format=markdown : même contenu que le générateur, en text/markdown", async () => {
      await upsertInnovations("dars", exampleFile("dars").items, "test");
      const res = await get("dars", { token: TOKEN, query: "?format=markdown" });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      const text = await res.text();
      expect(text).toBe(renderInnovationsMarkdown((await loadInnovations("dars")).file));
      expect(text).toContain("### Technologie Démo A");
      expect(await (await get("le-dernier-soleil", { token: TOKEN, query: "?format=markdown" })).text()).toContain("Aucune innovation enregistrée pour l'instant.");
    });

    it("PATCH : 201 à la création, 200 pour une actualisation ou un renvoi identique", async () => {
      const items = [fiche("demo-a", "Technologie Démo A")];
      const created = await patch("dars", { items });
      expect(created.status).toBe(201);
      expect(await created.json()).toEqual({ ok: true, created: ["demo-a"], updated: [], unchanged: [], total: 1 });
      const same = await patch("dars", { items });
      expect(same.status).toBe(200);
      expect(await same.json()).toEqual({ ok: true, created: [], updated: [], unchanged: ["demo-a"], total: 1 });
      const updated = await patch("dars", { items: [{ id: "demo-a", status: "validated" }] });
      expect(updated.status).toBe(200);
      expect(await updated.json()).toMatchObject({ updated: ["demo-a"] });
      expect(stored().items[0].history).toEqual([{ date: "2026-12-21", status: "validated", note: "État modifié par publish-token" }]);
      const mixed = await patch("dars", { items: [{ id: "demo-a", priority: "high" }, fiche("demo-b", "Technologie Démo B")] });
      expect(mixed.status).toBe(201);
    });

    it("404 pour un projet inconnu, en lecture comme en écriture", async () => {
      for (const project of ["autre", "DARS", "..", "dars.json"]) {
        const res = await get(project, { token: TOKEN });
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: "Projet inconnu : dars ou le-dernier-soleil" });
        expect((await patch(project, { items: [fiche("demo-a", "A")] })).status).toBe(404);
      }
      expect(existsSync(path.join(dir, "innovations"))).toBe(false);
    });

    it("422 avec le détail pour une fiche invalide, un corps sans items, un secret ; 400 pour un JSON cassé", async () => {
      const invalid = await patch("dars", { items: [fiche("demo-a", "Technologie Démo A", { status: "adopté" })] });
      expect(invalid.status).toBe(422);
      const body = (await invalid.json()) as { error: string; details: string[] };
      expect(body.error).toBe("Innovations refusées");
      expect(body.details.join("\n")).toMatch(/items\.0\.status/);
      for (const bad of [{}, { items: [] }, null, [fiche("demo-a", "A")], { items: "x" }]) expect((await patch("dars", bad)).status).toBe(422);
      expect((await patch("dars", { items: [fiche("demo-a", "A", { useCase: `sk-${"k9".repeat(15)}` })] })).status).toBe(422);
      const broken = await patchInnovations(new Request(`${ORIGIN}/api/v1/innovations/dars`, { method: "PATCH", headers: { authorization: `Bearer ${TOKEN}`, "x-real-ip": ip }, body: "{ cassé" }), ctx("dars"));
      expect(broken.status).toBe(400);
      expect(existsSync(baseFile())).toBe(false);
    });

    it("GET : 422 quand la base enregistrée est invalide", async () => {
      mkdirSync(path.join(dir, "innovations"), { recursive: true });
      writeFileSync(baseFile(), "{ cassé");
      const res = await get("dars", { token: TOKEN });
      expect(res.status).toBe(422);
      expect(((await res.json()) as { error: string }).error).toBe("La base enregistrée est invalide");
    });

    it("session du propriétaire : lecture autorisée, écriture refusée depuis une autre origine (403)", async () => {
      jar.set(SESSION_COOKIE, await createSessionToken());
      expect((await get("dars")).status).toBe(200);
      const body = { items: [fiche("demo-a", "Technologie Démo A")] };
      expect((await patch("dars", body, { token: undefined, headers: { origin: "https://evil.example" } })).status).toBe(403);
      expect(existsSync(baseFile())).toBe(false);
      expect((await patch("dars", body, { token: undefined, headers: { origin: ORIGIN } })).status).toBe(201);
    });
  });

  describe("publication : rubriques jeux et éditions passées", () => {
    const gameArticle = () => article("demo-jeu-ajout", { kind: "expansion", game: { title: "Jeu Exemple : Extension Démo", platforms: ["PC"], studio: "Studio Démo", engine: "Moteur Démo 5", engineConfirmation: "hypothesis" } });

    it("publishArticle ajoute un article gaming en conservant kind et game, sans toucher au reste", async () => {
      await publishBriefing(loadExample(), "test");
      tick();
      expect(await publishArticle(DATE, "gaming", gameArticle(), "test")).toMatchObject({ ok: true, status: "created" });
      tick();
      expect(await publishArticle(DATE, "gameDevelopment", article("demo-gamedev-ajout"), "test")).toMatchObject({ ok: true, status: "created" });
      const outcome = await loadBriefing(DATE);
      if (!outcome?.ok) throw new Error("briefing illisible");
      const { briefing } = outcome.value;
      const example = loadExample();
      expect(briefing.gaming.articles).toHaveLength(example.gaming.articles.length + 1);
      expect(briefing.gaming.articles[briefing.gaming.articles.length - 1]).toMatchObject({ id: "demo-jeu-ajout", kind: "expansion", game: { title: "Jeu Exemple : Extension Démo", engineConfirmation: "hypothesis", platforms: ["PC"] } });
      expect(briefing.gaming.releases).toEqual(example.gaming.releases);
      expect(briefing.gaming.charts).toEqual(example.gaming.charts);
      expect(briefing.gameDevelopment.articles.map((a) => a.id)).toEqual(["demo-gamedev-eclairage", "demo-gamedev-audio", "demo-gamedev-ajout"]);
      expect(briefing.news).toEqual(example.news);
      expect(briefing.psg).toEqual(example.psg);
      expect(outcome.value.appliedUpdates.map((u) => u.note)).toEqual(["article demo-jeu-ajout", "article demo-gamedev-ajout"]);
    });

    it("refuse un article gaming dont les informations de jeu sont invalides ou l'identifiant déjà pris", async () => {
      await publishBriefing(loadExample(), "test");
      const bad = await publishArticle(DATE, "gaming", article("demo-jeu-x", { kind: "rumeur" }), "test");
      expect(bad).toMatchObject({ ok: false, status: "invalid" });
      const duplicate = await publishArticle(DATE, "gaming", article("demo-monde-sommet"), "test");
      expect(duplicate).toMatchObject({ ok: false, status: "invalid" });
      if (!duplicate.ok) expect(duplicate.errors.join("\n")).toMatch(/identifiant en double « demo-monde-sommet »/);
      expect(existsSync(path.join(dir, "updates"))).toBe(false);
    });

    it("actualisation des renvois d'innovations : ajout et retrait par identifiant", async () => {
      await publishBriefing(loadExample(), "test");
      await publishUpdate(DATE, { darsInnovations: [{ id: "demo-dars-techno-c", note: "Ajout fictif" }, { id: "demo-dars-techno-a", _delete: true }] }, "test");
      const outcome = await loadBriefing(DATE);
      if (!outcome?.ok) throw new Error("briefing illisible");
      expect(outcome.value.briefing.darsInnovations).toEqual([{ id: "demo-dars-techno-b", note: "[DÉMO] Fiche fictive actualisée : passage à l'état « à tester ».", isNew: false }, { id: "demo-dars-techno-c", note: "Ajout fictif", isNew: true }]);
      expect(outcome.value.briefing.lastSunInnovations).toHaveLength(2);
    });

    it("les anciennes éditions ne sont jamais écrasées par la publication ou l'actualisation d'une autre date", async () => {
      const old = [writeBriefingFile(dir, "2026-12-19", minimalBriefing("2026-12-19", { greeting: "Samedi" })), writeBriefingFile(dir, "2026-12-20", { ...loadExample(), date: "2026-12-20", generatedAt: "2026-12-20T08:00:00+01:00", updatedAt: "2026-12-20T08:00:00+01:00" })];
      const snapshot = old.map((f) => readFileSync(f, "utf8"));
      const untouched = () => expect(old.map((f) => readFileSync(f, "utf8"))).toEqual(snapshot);

      expect(await publishBriefing(loadExample(), "test")).toMatchObject({ ok: true, status: "created", date: DATE });
      untouched();
      tick();
      expect(await publishBriefing({ ...loadExample(), greeting: "Republié" }, "test")).toMatchObject({ ok: true, status: "updated", date: DATE });
      untouched();
      tick();
      await publishUpdate(DATE, { greeting: "Actualisé", gaming: { articles: [{ id: "demo-jeu-maj", _delete: true }] } }, "test");
      await publishArticle(DATE, "gaming", gameArticle(), "test");
      await upsertInnovations("dars", [fiche("demo-a", "Technologie Démo A")], "test");
      untouched();
      expect(existsSync(path.join(dir, "updates", "2026-12-20"))).toBe(false);
      expect(existsSync(path.join(dir, ".history", "2026-12-20"))).toBe(false);
      expect(existsSync(path.join(dir, ".history", "2026-12-19"))).toBe(false);

      const yesterday = await loadBriefing("2026-12-20");
      expect(yesterday?.ok && yesterday.value.briefing.gaming.articles).toHaveLength(loadExample().gaming.articles.length);
      expect(yesterday?.ok && yesterday.value.appliedUpdates).toEqual([]);
      // Un briefing dont le champ date vise une autre édition est écrit dans SON fichier, jamais dans celui d'aujourd'hui.
      const today = readFileSync(path.join(dir, "briefings", `${DATE}.json`), "utf8");
      expect(await publishBriefing(minimalBriefing("2026-12-18", { greeting: "Rattrapage" }), "test")).toMatchObject({ ok: true, status: "created", date: "2026-12-18" });
      expect(readFileSync(path.join(dir, "briefings", `${DATE}.json`), "utf8")).toBe(today);
      untouched();
    });
  });
});

describe("statistiques des innovations", () => {
  const items = parsed([
    fiche("a", "A", { discoveredAt: "2026-12-21", category: "Voix", priority: "critical", status: "to-test", openSource: true }),
    fiche("b", "B", { discoveredAt: "2026-12-15", category: "Voix", priority: "high", status: "rejected", cost: { kind: "paid" }, hardware: { compatibility: "limited" } }),
    fiche("c", "C", { discoveredAt: "2026-12-14", category: "Mémoire", priority: "high", status: "validated", cost: { kind: "freemium" }, openSource: false }),
    fiche("d", "D", { discoveredAt: "2026-12-22", category: "Voix", priority: "low", status: "validated", hardware: { compatibility: "unknown" } }),
    fiche("e", "E", { discoveredAt: "2026-10-30", category: "Automatisation", priority: "medium", status: "to-test", cost: { kind: "unknown" }, hardware: { compatibility: "incompatible" }, openSource: true }),
    fiche("f", "F", { discoveredAt: "2026-10-01", category: "Mémoire", priority: "medium", status: "integrated" }),
  ]);

  it("innovationStats : la semaine couvre aujourd'hui et les six jours précédents, bornes incluses, sans le futur", () => {
    const stats = innovationStats(items, "2026-12-21");
    expect(stats).toEqual({ total: 6, newThisWeek: 2, priority: 2, free: 3, openSource: 2, hardwareOk: 3, toTest: 2, validated: 2 });
    expect(innovationStats(items, "2026-12-20").newThisWeek).toBe(2); // 14 → 20 : b et c
    expect(innovationStats(items, "2026-12-22").newThisWeek).toBe(2); // 16 → 22 : a et d
    expect(innovationStats(items, "2026-12-28").newThisWeek).toBe(1); // 22 → 28 : d
    expect(innovationStats(items, "2026-12-29").newThisWeek).toBe(0);
    expect(innovationStats(items, "2026-11-05").newThisWeek).toBe(1); // 30 octobre, à cheval sur deux mois
    expect(innovationStats(items, "2027-01-02").newThisWeek).toBe(0);
  });

  it("innovationStats : une priorité haute non retenue ne compte plus comme prioritaire ; base vide = zéros", () => {
    expect(innovationStats(items, "2026-12-21").priority).toBe(2); // a (critique) et c (haute) ; b est rejetée
    expect(innovationStats([], "2026-12-21")).toEqual({ total: 0, newThisWeek: 0, priority: 0, free: 0, openSource: 0, hardwareOk: 0, toTest: 0, validated: 0 });
  });

  it("byCategory : effectifs par catégorie, du plus grand au plus petit", () => {
    expect(byCategory(items)).toEqual([{ label: "Voix", value: 3 }, { label: "Mémoire", value: 2 }, { label: "Automatisation", value: 1 }]);
    expect(byCategory([])).toEqual([]);
    expect(byCategory(items).reduce((sum, c) => sum + c.value, 0)).toBe(items.length);
  });

  it("overTime : cumul par mois de découverte, dans l'ordre chronologique", () => {
    expect(overTime(items)).toEqual([{ label: "2026-10", value: 2 }, { label: "2026-12", value: 6 }]);
    expect(overTime([...items].reverse())).toEqual(overTime(items));
    expect(overTime([])).toEqual([]);
    const example = validateInnovationFile(exampleFile("le-dernier-soleil"));
    if (!example.ok) throw new Error("exemple invalide");
    const series = overTime(example.data.items);
    expect(series.map((p) => p.label)).toEqual(["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(series.map((p) => p.value)).toEqual([1, 3, 4, 6, 8]);
    expect(series[series.length - 1].value).toBe(example.data.items.length);
  });
});
