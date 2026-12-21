import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { setDatabase } from "@/lib/db/client";
import { cached, clearFootballCache, peekCache, warmPersistentCache } from "@/lib/football/cache";

let pg: PGlite;
beforeAll(async () => {
  pg = new PGlite();
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
});
afterAll(async () => {
  setDatabase(null);
  await pg.close();
});

describe("cache football persistant", () => {
  it("une journée récupérée survit à la perte de la mémoire de l'instance", async () => {
    const load = vi.fn(async () => [{ id: "m1", score: "2-1" }]);
    await cached("round:4328:2026-2027:7", 3_600_000, load);
    await new Promise((r) => setTimeout(r, 50)); // écriture en base asynchrone
    clearFootballCache(); // nouvelle instance : mémoire vide
    expect(peekCache("round:4328:2026-2027:7")).toBeNull();
    await new Promise((r) => setTimeout(r, 1)); // laisse passer la fenêtre de rechargement
    const again = vi.fn(async () => [{ id: "autre" }]);
    const r = await cached("round:4328:2026-2027:7", 3_600_000, again);
    expect(r.value).toEqual([{ id: "m1", score: "2-1" }]);
    expect(again).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("les données en direct (matchs du jour) ne sont pas persistées", async () => {
    await cached("next:133714", 60_000, async () => ["direct"]);
    await new Promise((r) => setTimeout(r, 50));
    const rows = (await pg.query("SELECT key FROM provider_cache")).rows as Array<{ key: string }>;
    expect(rows.map((r) => r.key)).not.toContain("next:133714");
    await warmPersistentCache();
  });
});
