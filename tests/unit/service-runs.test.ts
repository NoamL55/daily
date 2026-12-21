import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setDatabase } from "@/lib/db/client";
import { recordRun, resetRunThrottle, sanitizeRunText, serviceRunSummaries } from "@/lib/service-runs";

let pg: PGlite;
beforeAll(async () => {
  pg = new PGlite();
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
});
afterAll(async () => {
  setDatabase(null);
  await pg.close();
});
beforeEach(() => resetRunThrottle());

describe("journal des services (service_runs)", () => {
  it("note réussites et échecs, résume la dernière erreur", async () => {
    await recordRun("weather", true);
    await recordRun("weather", false, { error: new Error("Open-Meteo a répondu 503") });
    const s = (await serviceRunSummaries()).get("weather");
    expect(s).toBeDefined();
    expect(s!.lastSuccessAt).not.toBeNull();
    expect(s!.lastErrorAt).not.toBeNull();
    expect(s!.lastError).toBe("Open-Meteo a répondu 503");
    expect(s!.attempts24h).toBe(2);
    expect(s!.failures24h).toBe(1);
  });
  it("limite les écritures de réussite à une par minute et par service", async () => {
    await recordRun("hebcal", true);
    await recordRun("hebcal", true);
    await recordRun("hebcal", true);
    const rows = (await pg.query("SELECT count(*)::int AS n FROM service_runs WHERE service = 'hebcal'")).rows as Array<{ n: number }>;
    expect(rows[0].n).toBe(1);
  });
  it("garde le dernier détail (quota) et n'échoue jamais", async () => {
    await recordRun("github", true, { detail: "Quota API restant : 4980" });
    expect((await serviceRunSummaries()).get("github")?.lastDetail).toBe("Quota API restant : 4980");
    setDatabase({ query: async () => { throw new Error("base cassée"); } });
    await expect(recordRun("youtube", false, { error: "x" })).resolves.toBeUndefined();
    setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
  });
  it("aucun secret ni donnée personnelle dans les messages", async () => {
    const dirty = "GET https://www.thesportsdb.com/api/v1/json/SECRETKEY123/eventslast.php?id=1&token=abc123 échoue pour prenom.nom@example.com, Bearer ghp_abcdefghijklmnopqrstuvwxyz0123";
    const clean = sanitizeRunText(dirty)!;
    expect(clean).toContain("www.thesportsdb.com");
    expect(clean).not.toContain("SECRETKEY123");
    expect(clean).not.toContain("abc123");
    expect(clean).not.toContain("example.com");
    expect(clean).not.toContain("ghp_");
    await recordRun("thesportsdb", false, { error: dirty });
    const stored = (await serviceRunSummaries()).get("thesportsdb")!.lastError!;
    expect(stored).toBe(clean);
    expect(sanitizeRunText("x".repeat(1000))!.length).toBeLessThanOrEqual(300);
  });
  it("sans base configurée, ne fait rien", async () => {
    setDatabase(null);
    const saved = { a: process.env.DATABASE_URL, b: process.env.POSTGRES_URL, c: process.env.DAILY_LOCAL_DB };
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.DAILY_LOCAL_DB;
    await expect(recordRun("weather", true)).resolves.toBeUndefined();
    Object.assign(process.env, Object.fromEntries(Object.entries({ DATABASE_URL: saved.a, POSTGRES_URL: saved.b, DAILY_LOCAL_DB: saved.c }).filter(([, v]) => v !== undefined)));
    setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
  });
});
