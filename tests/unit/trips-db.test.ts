import { PGlite } from "@electric-sql/pglite";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setDatabase } from "@/lib/db/client";
import { parisInstant } from "@/lib/notifications/policy";
import { checkTrips } from "@/lib/notifications/scheduler";
import { emit, getState, listNotifications } from "@/lib/notifications/store";
import { DEFAULT_PREFS } from "@/lib/notifications/types";
import { createItem } from "@/lib/planner/repo";
import { loadTripSettings, primEnv, savePrimKey, saveTripSettings } from "@/lib/trips/load";
import { minimalBriefing, useTempData as tempData, writeBriefingFile } from "./_helpers";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

let pg: PGlite;
let data: ReturnType<typeof tempData>;
const D = "2027-01-12"; // mardi
const at = (t: string, d = D) => parisInstant(d, t);
const trips = { home: { station: "Commerce", walk: 6 }, work: { station: "Opéra", walk: 4 }, workStart: "10:00", workEnd: "18:00", minutesPerStop: 2, disruptionExtra: 12 };
const work = (date: string, from: string, to: string) => createItem({ kind: "work-period", title: "Travail fictif", startAt: at(from, date).toISOString(), endAt: at(to, date).toISOString() } as never);
const titles = async () => (await listNotifications()).map((n) => n.title);

beforeAll(() => {
  process.env.DAILY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  pg = new PGlite();
  data = tempData();
});
afterAll(async () => {
  setDatabase(null);
  data.cleanup();
  delete process.env.DAILY_CONTEXT_TOKEN_SHA256;
  await pg.close();
});
beforeEach(async () => {
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
  await emit({ dedupeKey: "init", category: "psg", title: "x", body: "x", href: "/" }, DEFAULT_PREFS);
  await pg.exec("DELETE FROM notifications; DELETE FROM notif_state; DELETE FROM planner_items");
});

describe("réglages enregistrés", () => {
  it("se relisent, et une valeur invalide est refusée sans rien effacer", async () => {
    expect((await saveTripSettings(trips)).ok).toBe(true);
    expect((await saveTripSettings({ home: { station: "Ailleurs" } })).ok).toBe(false);
    expect((await loadTripSettings()).home).toEqual({ station: "Commerce", walk: 6 });
  });
  it("la clé du métro est chiffrée en base et retirable", async () => {
    await savePrimKey("clef-fictive-123456");
    expect(JSON.stringify(await getState("prim-key"))).not.toContain("clef-fictive");
    expect((await primEnv()).DAILY_PRIM_API_KEY).toBe("clef-fictive-123456");
    await savePrimKey(null);
    expect((await primEnv()).DAILY_PRIM_API_KEY).toBeUndefined();
  });
});

describe("soir et matin", () => {
  it("le point du soir part une seule fois, sans briefing publié", async () => {
    await saveTripSettings(trips);
    await work("2027-01-13", "10:00", "18:00");
    expect((await checkTrips(DEFAULT_PREFS, at("20:59")))?.toISOString()).toBe(at("21:00").toISOString());
    expect(await titles()).toEqual([]);
    await checkTrips(DEFAULT_PREFS, at("21:00"));
    await checkTrips(DEFAULT_PREFS, at("21:20"));
    const list = await listNotifications();
    expect(list).toHaveLength(1);
    expect(list[0].body).toContain("Réveil conseillé à 09:06, départ à 09:31");
  });
  it("prévient le matin quand le planning avance, une seule fois", async () => {
    await saveTripSettings(trips);
    await work("2027-01-13", "10:00", "18:00");
    await checkTrips(DEFAULT_PREFS, at("21:00"));
    await work("2027-01-13", "09:30", "10:00");
    await checkTrips(DEFAULT_PREFS, at("08:10", "2027-01-13"));
    await checkTrips(DEFAULT_PREFS, at("08:20", "2027-01-13"));
    expect((await titles()).filter((t) => t.startsWith("Pars à"))).toEqual(["Pars à 09:01"]);
  });
  it("une perturbation récente avance le départ, un relevé ancien est ignoré", async () => {
    await saveTripSettings(trips);
    const N = "2027-01-13";
    await work(N, "10:00", "18:00");
    await checkTrips(DEFAULT_PREFS, at("21:00"));
    const transport = (checkedAt: string) => minimalBriefing(N, { transport: { status: "disrupted", checkedAt, disruptions: [{ id: "p", title: "Trafic ralenti", severity: "minor", impactOnTrip: "partial" }], sources: [] } });
    writeBriefingFile(data.dir, N, transport(`${N}T02:00:00+01:00`));
    await checkTrips(DEFAULT_PREFS, at("08:10", N));
    expect((await titles()).some((t) => t.startsWith("Pars"))).toBe(false);
    writeBriefingFile(data.dir, N, transport(`${N}T08:00:00+01:00`));
    await checkTrips(DEFAULT_PREFS, at("08:20", N));
    expect(await titles()).toContain("Pars à 09:19");
  });
  it("catégorie coupée : rien n'est calculé ni envoyé", async () => {
    await saveTripSettings(trips);
    expect(await checkTrips({ ...DEFAULT_PREFS, categories: { ...DEFAULT_PREFS.categories, trajet: false } }, at("21:00"))).toBeNull();
    expect(await titles()).toEqual([]);
  });
  it("le partage avec le briefing est désactivé par défaut et ne contient aucune donnée exclue", async () => {
    const file = path.join(data.dir, "contexte.json");
    await saveTripSettings(trips);
    await checkTrips(DEFAULT_PREFS, at("21:00"));
    expect(existsSync(file)).toBe(false);
    await saveTripSettings({ ...trips, shareSnapshot: true });
    await checkTrips(DEFAULT_PREFS, at("21:00", "2027-01-13"));
    const raw = readFileSync(file, "utf8");
    expect(JSON.parse(raw)).toMatchObject({ version: 1, fuseau: "Europe/Paris" });
    for (const hidden of ["Commerce", "Opéra", "profil", "token", "note\""]) expect(raw).not.toContain(hidden);
  });
});

describe("accès au contexte", () => {
  const token = "daily_ctx_fictif";
  const req = (p: string, t?: string, method = "GET") => new Request(`https://daily.test${p}`, { method, headers: { "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}`, ...(t ? { authorization: `Bearer ${t}` } : {}), ...(method === "GET" ? {} : { "content-type": "application/json" }) }, body: method === "GET" ? undefined : "{}" });

  it("jeton dédié : lecture seule, révocable, sans effet ailleurs", async () => {
    const { GET } = await import("@/app/api/v1/daily-context/route");
    const wake = await import("@/app/api/v1/wake/route");
    const settings = await import("@/app/api/v1/trips/settings/route");
    const briefings = await import("@/app/api/v1/briefings/route");
    expect((await GET(req("/api/v1/daily-context", token))).status).toBe(401);
    process.env.DAILY_CONTEXT_TOKEN_SHA256 = createHash("sha256").update(token).digest("hex");
    expect((await GET(req("/api/v1/daily-context"))).status).toBe(401);
    expect((await GET(req("/api/v1/daily-context", "autre"))).status).toBe(401);
    const ok = await GET(req("/api/v1/daily-context", token));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toContain("no-store");
    expect(await ok.json()).toMatchObject({ version: 1, profil: { status: "absent" }, fraicheur: { agenda: "ok" } });
    expect(await (await wake.GET(req("/api/v1/wake", token))).json()).toHaveProperty("heure");
    expect((await settings.GET(req("/api/v1/trips/settings", token))).status).toBe(401);
    expect((await briefings.POST(req("/api/v1/briefings", token, "POST"))).status).toBe(401);
    delete process.env.DAILY_CONTEXT_TOKEN_SHA256;
    expect((await GET(req("/api/v1/daily-context", token))).status).toBe(401);
  });
});
