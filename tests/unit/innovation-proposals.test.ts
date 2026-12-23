import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useTempData } from "./_helpers";
import { DELETE as deleteDecision, POST as postDecision } from "@/app/api/v1/innovations/[project]/decisions/route";
import { SESSION_COOKIE, createSessionToken } from "@/lib/auth/session";
import { setDatabase } from "@/lib/db/client";
import { upsertInnovations } from "@/lib/innovations";
import { decide, decisions, undecide } from "@/lib/innovation-decisions";
import { applyDecision, classifyProposals, proposalView, type Decision, type EditionRefs } from "@/lib/innovation-proposals";
import { InnovationSchema, type Innovation } from "@/lib/schema/innovation";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) as string } : undefined) }),
}));

/* Données entièrement fictives. */
function fiche(id: string, discoveredAt: string, priority: Innovation["priority"] = "medium"): Innovation {
  return InnovationSchema.parse({
    id,
    name: `Technologie fictive ${id}`,
    category: "Démonstration",
    discoveredAt,
    description: "Fiche de test.",
    officialSource: { name: "Source de démonstration", url: "https://example.com/demo" },
    cost: { kind: "free" },
    hardware: { compatibility: "compatible" },
    difficulty: "low",
    useCase: "Usage de démonstration.",
    priority,
    maturity: "beta",
    status: "to-study",
  });
}

const TODAY = "2026-12-21";
const YESTERDAY = "2026-12-20";
const items = [fiche("alpha", YESTERDAY), fiche("beta", TODAY, "high"), fiche("gamma", TODAY, "low"), fiche("delta", "2026-12-18")];
const editions: EditionRefs[] = [
  { date: TODAY, refs: [{ id: "beta", note: "Signalée ce matin", isNew: true }, { id: "gamma" }] },
  { date: YESTERDAY, refs: [{ id: "alpha" }] },
];
const kept = (itemId: string, editionDate: string): Decision => ({ itemId, decision: "kept", decidedAt: "2026-12-21T09:00:00.000Z", editionDate });
const dismissed = (itemId: string, editionDate: string): Decision => ({ itemId, decision: "dismissed", decidedAt: "2026-12-21T09:00:00.000Z", editionDate });

describe("propositions d'innovations (logique pure)", () => {
  it("propositions du jour : renvois du briefing du jour, triés par priorité, avec la note", () => {
    const board = classifyProposals({ items, editions, decisions: [], today: TODAY });
    expect(board.today.map((p) => p.item.id)).toEqual(["beta", "gamma"]);
    expect(board.today[0].note).toBe("Signalée ce matin");
    expect(board.kept).toEqual([]);
  });

  it("à défaut de renvois, prend les fiches découvertes le jour de l'édition", () => {
    const board = classifyProposals({ items, editions: [{ date: TODAY, refs: [] }], decisions: [], today: TODAY });
    expect(board.today.map((p) => p.item.id).sort()).toEqual(["beta", "gamma"]);
    // Sans édition du jour, même repli.
    expect(classifyProposals({ items, editions: [], decisions: [], today: TODAY }).today).toHaveLength(2);
  });

  it("archive automatiquement le lendemain une proposition restée sans décision", () => {
    const board = classifyProposals({ items, editions, decisions: [], today: TODAY });
    // « delta », découverte un jour sans édition, a aussi sa place : aucune fiche ne disparaît des listes.
    expect(board.archives.map((g) => [g.date, g.items.map((p) => p.item.id)])).toEqual([[YESTERDAY, ["alpha"]], ["2026-12-18", ["delta"]]]);
    expect(board.archives[0].items[0]).toMatchObject({ auto: true, proposedOn: YESTERDAY });
    expect(board.archives[0].items[0].item.id).toBe("alpha");
    // Le lendemain, les propositions d'aujourd'hui partent à leur tour dans les archives.
    const tomorrow = classifyProposals({ items, editions, decisions: [], today: "2026-12-22" });
    expect(tomorrow.today).toEqual([]);
    expect(tomorrow.archives.map((g) => g.date)).toEqual([TODAY, YESTERDAY, "2026-12-18"]);
  });

  it("une fiche décidée sort des propositions du jour : gardée ou archivée", () => {
    const board = classifyProposals({ items, editions, decisions: [kept("beta", TODAY), dismissed("gamma", TODAY)], today: TODAY });
    expect(board.today).toEqual([]);
    expect(board.kept.map((p) => p.item.id)).toEqual(["beta"]);
    const todayGroup = board.archives.find((g) => g.date === TODAY)!;
    expect(todayGroup.items.map((p) => [p.item.id, p.auto ?? false, p.decision?.decision])).toEqual([["gamma", false, "dismissed"]]);
  });

  it("repêchage depuis les archives, puis retrait d'une gardée", () => {
    let list = applyDecision([], "alpha", { decision: "kept", decidedAt: "2026-12-21T10:00:00.000Z", editionDate: YESTERDAY });
    let board = classifyProposals({ items, editions, decisions: list, today: TODAY });
    expect(board.kept.map((p) => p.item.id)).toEqual(["alpha"]);
    expect(board.archives.flatMap((g) => g.items.map((p) => p.item.id))).toEqual(["delta"]);
    // Retirée : elle date d'hier, elle retourne donc dans les archives (et non dans le jour).
    list = applyDecision(list, "alpha", null);
    board = classifyProposals({ items, editions, decisions: list, today: TODAY });
    expect(board.kept).toEqual([]);
    expect(board.archives[0].items[0].item.id).toBe("alpha");
    // Une gardée du jour retirée redevient une proposition du jour.
    board = classifyProposals({ items, editions, decisions: [], today: TODAY });
    expect(board.today.map((p) => p.item.id)).toContain("beta");
  });

  it("ignore les renvois et décisions vers des fiches absentes, et les éditions futures", () => {
    const board = classifyProposals({
      items,
      editions: [...editions, { date: "2026-12-30", refs: [{ id: "delta" }] }, { date: "2026-12-19", refs: [{ id: "inconnue" }] }],
      decisions: [kept("disparue", TODAY)],
      today: TODAY,
    });
    expect(board.kept).toEqual([]);
    expect(board.archives.flatMap((g) => g.items.map((p) => p.item.id))).toEqual(["alpha", "delta"]);
  });

  it("aucun jour ne laisse une fiche introuvable, même sans édition (cas du 22 au 23 décembre)", () => {
    const twelve = Array.from({ length: 12 }, (_, i) => fiche(`fiche-${i}`, "2026-12-22"));
    const total = (today: string, list: Decision[] = []) => {
      const b = classifyProposals({ items: twelve, editions: [], decisions: list, today });
      return [b.today.length, b.kept.length, b.archives.flatMap((g) => g.items).length, b.rejected.length];
    };
    expect(total("2026-12-22")).toEqual([12, 0, 0, 0]);
    expect(total("2026-12-23")).toEqual([0, 0, 12, 0]);
    expect(total("2026-12-23", [kept("fiche-1", "2026-12-22"), { ...kept("fiche-2", "2026-12-22"), decision: "rejected" }])).toEqual([0, 1, 10, 1]);
  });

  it("une fiche déjà proposée ne revient que si l'édition explique ce qui a changé", () => {
    const again = (ref: { id: string; isNew?: boolean; note?: string }, list: Decision[] = []) => classifyProposals({ items, editions: [{ date: TODAY, refs: [ref] }, editions[1]], decisions: list, today: TODAY });
    const alpha = (b: ReturnType<typeof again>) => b.today.find((p) => p.item.id === "alpha");
    expect(alpha(again({ id: "alpha" }))).toBeUndefined();
    expect(alpha(again({ id: "alpha", isNew: true, note: "Encore elle" }))).toBeUndefined();
    expect(alpha(again({ id: "alpha", isNew: false, note: "Version 2 : deux fois moins de mémoire" }))).toMatchObject({ evolution: true, proposedOn: TODAY });
    const no: Decision = { ...kept("alpha", YESTERDAY), decision: "rejected" };
    expect(again({ id: "alpha" }, [no]).rejected).toHaveLength(1);
    expect(alpha(again({ id: "alpha", isNew: false, note: "Version 2" }, [no]))).toBeDefined();
    // Une fiche gardée ne quitte jamais la bibliothèque.
    expect(again({ id: "alpha", isNew: false, note: "Version 2" }, [kept("alpha", YESTERDAY)]).kept).toHaveLength(1);
  });

  it("onglet lu dans l'adresse, avec repli sur le jour", () => {
    expect(proposalView("gardees")).toBe("gardees");
    expect(proposalView("archives")).toBe("archives");
    expect(proposalView("n'importe quoi")).toBe("jour");
    expect(proposalView(undefined)).toBe("jour");
  });
});

describe("décisions enregistrées en base (PGlite)", () => {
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
    await pg.exec("DROP TABLE IF EXISTS schema_versions, innovation_decisions");
    connect();
  });

  it("garde, change d'avis, retire ; les projets sont séparés", async () => {
    const saved = await decide("dars", "alpha", "kept", YESTERDAY);
    expect(saved).toMatchObject({ itemId: "alpha", decision: "kept", editionDate: YESTERDAY });
    expect(Number.isNaN(Date.parse(saved.decidedAt))).toBe(false);
    await decide("dars", "alpha", "dismissed", YESTERDAY);
    await decide("le-dernier-soleil", "alpha", "kept", TODAY);
    const dars = await decisions("dars");
    expect(dars).toHaveLength(1);
    expect(dars[0].decision).toBe("dismissed");
    expect((await decisions("le-dernier-soleil"))[0].decision).toBe("kept");
    expect(await undecide("dars", "alpha")).toBe(true);
    expect(await undecide("dars", "alpha")).toBe(false);
    expect(await decisions("dars")).toEqual([]);
    expect(await decisions("le-dernier-soleil")).toHaveLength(1);
  });

  it("refuse une décision inconnue (contrainte de la table)", async () => {
    await expect(decide("dars", "alpha", "maybe" as never, TODAY)).rejects.toThrow();
  });

  it("les décisions lues alimentent le classement", async () => {
    await decide("dars", "beta", "kept", TODAY);
    await decide("dars", "gamma", "dismissed", TODAY);
    const board = classifyProposals({ items, editions, decisions: await decisions("dars"), today: TODAY });
    expect(board.today).toEqual([]);
    expect(board.kept.map((p) => p.item.id)).toEqual(["beta"]);
    expect(board.archives.flatMap((g) => g.items.map((p) => p.item.id)).sort()).toEqual(["alpha", "delta", "gamma"]);
  });
});

describe("route /api/v1/innovations/[project]/decisions", () => {
  const TOKEN = `jeton-decisions-de-test-${"z".repeat(20)}`;
  const ORIGIN = "https://daily.example.test";
  let pg: PGlite;
  let data: ReturnType<typeof useTempData>;
  let n = 0;
  const ctx = (project: string) => ({ params: Promise.resolve({ project }) });
  const req = (method: string, body: unknown, init: { token?: string; origin?: string; project?: string } = {}) => {
    const headers = new Headers({ host: "daily.example.test", "x-real-ip": `198.51.100.${++n}`, "content-type": "application/json" });
    if (init.token) headers.set("authorization", `Bearer ${init.token}`);
    if (init.origin) headers.set("origin", init.origin);
    return new Request(`${ORIGIN}/api/v1/innovations/${init.project ?? "dars"}/decisions`, { method, headers, body: JSON.stringify(body) });
  };

  beforeAll(async () => {
    data = useTempData();
    process.env.DAILY_PUBLISH_TOKEN_SHA256 = createHash("sha256").update(TOKEN).digest("hex");
    process.env.DAILY_SESSION_SECRET = "secret-de-session-decisions-".repeat(2);
    pg = new PGlite();
    setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
    await upsertInnovations("dars", [items[0]], "test");
  });
  afterAll(async () => {
    setDatabase(null);
    await pg.close();
    data.cleanup();
    delete process.env.DAILY_PUBLISH_TOKEN_SHA256;
    delete process.env.DAILY_SESSION_SECRET;
  });
  beforeEach(() => jar.clear());

  it("refuse sans session (401), avec le jeton de publication (403) ou depuis une autre origine (403)", async () => {
    const body = { id: "alpha", decision: "kept", editionDate: YESTERDAY };
    expect((await postDecision(req("POST", body), ctx("dars"))).status).toBe(401);
    expect((await postDecision(req("POST", body, { token: TOKEN }), ctx("dars"))).status).toBe(403);
    jar.set(SESSION_COOKIE, await createSessionToken());
    expect((await postDecision(req("POST", body, { origin: "https://evil.example" }), ctx("dars"))).status).toBe(403);
    expect(await decisions("dars")).toEqual([]);
  });

  it("session du propriétaire : garde, valide la saisie, puis retire", async () => {
    jar.set(SESSION_COOKIE, await createSessionToken());
    const ok = await postDecision(req("POST", { id: "alpha", decision: "kept", editionDate: YESTERDAY }, { origin: ORIGIN }), ctx("dars"));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("private, no-store");
    expect(await ok.json()).toMatchObject({ itemId: "alpha", decision: "kept" });
    expect((await postDecision(req("POST", { id: "alpha", decision: "peut-etre", editionDate: YESTERDAY }, { origin: ORIGIN }), ctx("dars"))).status).toBe(422);
    expect((await postDecision(req("POST", { id: "alpha", decision: "kept", editionDate: "hier" }, { origin: ORIGIN }), ctx("dars"))).status).toBe(422);
    expect((await postDecision(req("POST", { id: "absente", decision: "kept", editionDate: TODAY }, { origin: ORIGIN }), ctx("dars"))).status).toBe(404);
    expect((await postDecision(req("POST", { id: "alpha", decision: "kept", editionDate: TODAY }, { origin: ORIGIN, project: "autre" }), ctx("autre"))).status).toBe(404);
    expect((await deleteDecision(req("DELETE", { id: "alpha" }, { origin: ORIGIN }), ctx("dars"))).status).toBe(200);
    expect((await deleteDecision(req("DELETE", { id: "alpha" }, { origin: ORIGIN }), ctx("dars"))).status).toBe(404);
    expect(await decisions("dars")).toEqual([]);
  });
});
