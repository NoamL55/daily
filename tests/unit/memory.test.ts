import { PGlite } from "@electric-sql/pglite";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setDatabase } from "@/lib/db/client";
import { byCategory, compactMemory, COMPACT_MAX, memoryKey, mergeMemory, parseMemoryStart, type Memory } from "@/lib/memory";
import { compactProfile, loadMemory, syncMemoryCopy } from "@/lib/memory-store";
import { writeRecords } from "@/lib/records-store";
import { useTempData as tempData } from "./_helpers";

/* Informations entièrement fictives. */
const START = JSON.stringify({ entrees: [{ category: "interets", text: "Jardinage lunaire" }, { category: "inconnue", text: "Ignorée" }, { category: "projets", text: "Bateau en carton", source: "chatgpt" }] });

describe("mémoire personnelle", () => {
  it("la clé ne dépend ni des accents, ni des majuscules, ni de la ponctuation", () => {
    expect(memoryKey("sport", "Équipe  préférée !")).toBe(memoryKey("sport", "equipe preferee"));
    expect(memoryKey("sport", "a b")).not.toBe(memoryKey("projets", "a b"));
    expect(memoryKey("deplacements", "x".repeat(400))).toMatch(/^[a-z0-9-]{1,60}$/);
  });
  it("lit le fichier de départ, écarte l'illisible, et une suppression l'emporte", () => {
    const start = parseMemoryStart(START);
    expect(Object.values(start).map((e) => [e.text, e.status, e.source])).toEqual([["Jardinage lunaire", "confirme", "depart"], ["Bateau en carton", "confirme", "depart"]]);
    expect(parseMemoryStart("pas du json")).toEqual({});
    expect(Object.keys(mergeMemory(start, { [memoryKey("interets", "Jardinage lunaire")]: null }))).toHaveLength(1);
  });
  it("la version courte ne contient que le confirmé et reste sous la limite", () => {
    const m: Memory = { a: { category: "interets", text: "Oui", status: "confirme", source: "moi" }, b: { category: "sport", text: "Peut-être", status: "a-confirmer", source: "chatgpt" }, c: { category: "projets", text: "Fini", status: "perime", source: "moi" } };
    const text = compactMemory(m);
    expect(text).toContain("Oui");
    expect(text).not.toMatch(/Peut-être|Fini/);
    const big: Memory = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`k${i}`, { ...m.a, category: (["interets", "eviter", "redaction", "objectifs", "projets", "technologies", "contraintes", "sport", "deplacements", "habitudes", "avis"] as const)[i], text: "z".repeat(900) }]));
    expect(compactMemory(big).length).toBeLessThanOrEqual(COMPACT_MAX + 60);
    expect(byCategory(m, "perime")).toEqual({ projets: ["Fini"] });
  });

  describe("avec la base", () => {
    let pg: PGlite;
    let data: ReturnType<typeof tempData>;
    beforeAll(() => {
      data = tempData();
      pg = new PGlite();
      setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
      mkdirSync(path.join(process.env.DAILY_DATA_DIR!, "profile"), { recursive: true });
      writeFileSync(path.join(process.env.DAILY_DATA_DIR!, "profile", "depart.json"), START);
    });
    afterAll(async () => { setDatabase(null); data.cleanup(); await pg.close(); });
    it("réunit départ et modifications, et la copie du dépôt n'existe que sur demande", async () => {
      const file = path.join(process.env.DAILY_DATA_DIR!, "profile", "memoire.json");
      const at = (s: number) => new Date(Date.now() - 60_000 + s * 1000).toISOString();
      expect(Object.keys(await loadMemory())).toHaveLength(2);
      expect(await syncMemoryCopy()).toBe("inchangee");
      expect(() => readFileSync(file)).toThrow();
      await writeRecords("options", [{ key: "memoire", value: { copy: true }, at: at(1) }]);
      expect(await syncMemoryCopy()).toBe("ecrite");
      expect(await syncMemoryCopy()).toBe("inchangee");
      expect(readFileSync(file, "utf8")).toContain("Jardinage lunaire");
      await writeRecords("memoire", [{ key: memoryKey("interets", "Jardinage lunaire"), value: null, at: at(2) }]);
      expect(await compactProfile()).not.toContain("Jardinage");
      expect(await syncMemoryCopy()).toBe("ecrite");
      expect(readFileSync(file, "utf8")).not.toContain("Jardinage lunaire");
      await writeRecords("options", [{ key: "memoire", value: { copy: false }, at: at(3) }]);
      expect(await syncMemoryCopy()).toBe("videe");
      expect(readFileSync(file, "utf8")).not.toContain("Bateau");
    });
  });
});
