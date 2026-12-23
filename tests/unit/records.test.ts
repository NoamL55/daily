import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fitOf, noveltyOf } from "@/lib/compat";
import { setDatabase } from "@/lib/db/client";
import { exportJson, exportMarkdown, personalOf } from "@/lib/innovation-export";
import { cleanValue, mergeRecords, MachineSchema } from "@/lib/records";
import { itemHistory, readRecords, writeRecords } from "@/lib/records-store";
import { InnovationSchema } from "@/lib/schema/innovation";

/* Matériel et fiches entièrement fictifs. */
const machine = (over = {}) => MachineSchema.parse({ label: "Tour d'essai", os: "windows", gpuVendor: "nvidia", vramGb: 8, ramGb: 16, ...over });
const fiche = (requirements?: object, over = {}) => InnovationSchema.parse({
  id: "outil", name: "Outil fictif", category: "Démonstration", discoveredAt: "2026-12-20", description: "Fiche de test.",
  officialSource: { name: "Source", url: "https://example.com/demo" }, cost: { kind: "free" }, hardware: { compatibility: "unknown" },
  difficulty: "low", useCase: "Usage.", priority: "medium", maturity: "beta", status: "to-study",
  ...(requirements ? { requirements: { source: { name: "Source", url: "https://example.com/config" }, ...requirements } } : {}), ...over,
});
const T = (s: number) => new Date(Date.UTC(2026, 11, 23, 8, 0, s)).toISOString();
const NOW = Date.UTC(2026, 11, 23, 9);

describe("compatibilité théorique", () => {
  const verdict = (r: object, m = machine()) => fitOf(fiche(r), { a: m })!.verdict;
  it("compare chaque exigence, sans conclure quand il manque une donnée", () => {
    expect(verdict({ vramGb: { min: 4, recommended: 8 } })).toBe("good");
    expect(verdict({ vramGb: { min: 4, recommended: 12 } })).toBe("limited");
    expect(verdict({ vramGb: { min: 12 } })).toBe("no");
    expect(verdict({ vramGb: { min: 4 } }, machine({ vramGb: null }))).toBe("unknown");
    expect(verdict({ os: ["windows"] })).toBe("unknown");
    expect(verdict({ os: ["linux"], vramGb: { min: 4 } })).toBe("no");
    expect(verdict({ gpuVendors: ["amd"], vramGb: { min: 4 } })).toBe("no");
    expect(verdict({ noGpu: true }, machine({ vramGb: null, gpuVendor: null }))).toBe("good");
  });
  it("sans configuration relevée ou sans appareil, rien n'est supposé ; sinon l'appareil avec le plus de marge", () => {
    expect(fitOf(fiche(), { a: machine() })).toBeNull();
    expect(fitOf(fiche({ noGpu: true }), {})).toBeNull();
    expect(fitOf(fiche({ vramGb: { min: 4 } }), { a: machine(), b: machine({ vramGb: 16 }) })!.best!.id).toBe("b");
  });
  it("distingue une nouveauté d'une technologie ancienne découverte aujourd'hui", () => {
    expect(noveltyOf(fiche())).toBeNull();
    expect(noveltyOf(fiche(undefined, { publishedAt: "2026-12-01" }))!.recent).toBe(true);
    expect(noveltyOf(fiche(undefined, { publishedAt: "2022-04-05" }))).toEqual({ recent: false, label: "Existe depuis 2022" });
  });
});

describe("données partagées entre appareils", () => {
  let pg: PGlite;
  const connect = () => setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
  beforeAll(() => {
    pg = new PGlite();
    connect();
  });
  afterAll(async () => {
    setDatabase(null);
    await pg.close();
  });
  beforeEach(async () => {
    await pg.exec("DROP TABLE IF EXISTS schema_versions, user_records, user_record_log");
    connect();
  });

  it("deux appareils modifient des champs différents hors connexion : les deux sont gardés", async () => {
    await writeRecords("dars", [{ key: "outil|note", value: "Essayé sur la tour", at: T(1) }], NOW);
    const { records } = await writeRecords("dars", [{ key: "outil|priority", value: "high", at: T(0) }], NOW);
    expect(personalOf(records, "outil")).toEqual({ note: "Essayé sur la tour", priority: "high", stage: null });
    expect(await readRecords("le-dernier-soleil")).toEqual({});
  });
  it("sur le même champ, le plus récent l'emporte et l'autre reste dans l'historique", async () => {
    await writeRecords("dars", [{ key: "outil|note", value: "Récente", at: T(9) }], NOW);
    const { records } = await writeRecords("dars", [{ key: "outil|note", value: "Ancienne", at: T(2) }], NOW);
    expect(records["outil|note"].value).toBe("Récente");
    expect((await itemHistory("dars", "outil")).map((h) => [h.value, h.kept])).toEqual([["Ancienne", false], ["Récente", true]]);
  });
  it("un favori retiré ne revient pas depuis un appareil en retard", async () => {
    const fav = { id: "a", date: "2026-12-20", title: "Titre", section: "Actus", href: "/article/2026-12-20/a", savedAt: T(0) };
    await writeRecords("favorites", [{ key: "2026-12-20:a", value: fav, at: T(1) }], NOW);
    await writeRecords("favorites", [{ key: "2026-12-20:a", value: null, at: T(5) }], NOW);
    const { records } = await writeRecords("favorites", [{ key: "2026-12-20:a", value: fav, at: T(1) }], NOW);
    expect(records["2026-12-20:a"].value).toBeNull();
  });
  it("renvoyer la même valeur ne remplit pas l'historique ; une horloge en avance ne bloque rien", async () => {
    const same = { key: "outil|stage", value: "testing", at: "2099-01-01T00:00:00.000Z" };
    await writeRecords("dars", [same], NOW);
    await writeRecords("dars", [same], NOW);
    expect(await itemHistory("dars", "outil")).toHaveLength(1);
    const { records } = await writeRecords("dars", [{ key: "outil|stage", value: "test-ok", at: new Date(NOW + 1000).toISOString() }], NOW + 2000);
    expect(records["outil|stage"].value).toBe("test-ok");
  });
  it("refuse une clé ou une valeur inconnue sans perdre les autres", async () => {
    const r = await writeRecords("dars", [{ key: "outil|motdepasse", value: "x", at: T(1) }, { key: "outil|priority", value: "énorme", at: T(1) }, { key: "outil|note", value: "ok", at: T(1) }], NOW);
    expect(r.refused).toEqual(["outil|motdepasse", "outil|priority"]);
    expect(Object.keys(r.records)).toEqual(["outil|note"]);
    expect(cleanValue("favorites", "k", { id: "a", date: "d", title: "t", section: "s", href: "//ailleurs.example", savedAt: "x" })).toBeUndefined();
  });
  it("les changements non envoyés survivent à la lecture du serveur, sauf si le serveur est plus récent", () => {
    const local = { a: { value: 1, at: T(5) }, b: { value: 1, at: T(1) }, c: { value: 1, at: T(1) } };
    const server = { a: { value: 2, at: T(3) }, b: { value: 2, at: T(3) } };
    const merged = mergeRecords(local, server, ["a", "b"]);
    expect([merged.a.value, merged.b.value, merged.c]).toEqual([1, 2, undefined]);
  });
});

describe("export des bibliothèques", () => {
  const machines = { a: machine() };
  const item = fiche({ vramGb: { min: 4, recommended: 12 } }, { publishedAt: "2026-12-01", version: "2.1" });
  const entry = { item, personal: { note: "Ligne 1\nLigne 2", priority: "high" as const, stage: "test-ok" as const }, decision: { itemId: "outil", decision: "kept" as const, decidedAt: T(0), editionDate: "2026-12-20" }, fit: fitOf(item, machines) };
  it("le JSON se relit avec la fiche, le suivi et la compatibilité dite théorique", () => {
    const j = JSON.parse(exportJson("dars", [entry], machines, new Date(NOW)));
    expect(j.fiches[0]).toMatchObject({ id: "outil", version: "2.1", suivi: { decision: "Conservée", etat: "Test réussi", notes: "Ligne 1\nLigne 2" } });
    expect(j.fiches[0].compatibiliteTheorique[0].verdict).toBe("Possible avec des limites");
    expect(j.consigne).toMatch(/Ne modifie aucun dépôt/);
  });
  it("le Markdown contient la fiche, les notes et les limites", () => {
    const md = exportMarkdown("dars", [entry], machines, new Date(NOW));
    for (const t of ["# Bibliothèque DARS", "## Outil fictif", "2026-12-01", "8 Go de mémoire graphique, 12 Go conseillés", "  > Ligne 2", "(théorique)"]) expect(md).toContain(t);
  });
});
