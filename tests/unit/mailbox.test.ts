import { PGlite } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as route } from "@/app/api/v1/mailbox/route";
import { loadBriefing } from "@/lib/briefings";
import { claimWriter } from "@/lib/connector/lease";
import { setDatabase } from "@/lib/db/client";
import { boxMoved, boxState, closeBox, contextDue, openBox, readBox, runBox, sendContext } from "@/lib/mailbox/box";
import { BOX_TITLE, contextMessage, OUTGOING, readDeposits, repairMail } from "@/lib/mailbox/format";
import { recentPublications } from "@/lib/publication-log";
import { addDays, todayParis } from "@/lib/time";
import { article, useTempData as tempData } from "./_helpers";

/** Les éditions restent dans le dossier temporaire, même quand un dépôt est déclaré pour la boîte. */
vi.mock("@/lib/store", async (original) => {
  const real = await original<typeof import("@/lib/store")>();
  const local = <T,>(f: () => T) => () => {
    const repo = process.env.DAILY_GITHUB_REPO;
    delete process.env.DAILY_GITHUB_REPO;
    try { return f(); } finally { if (repo) process.env.DAILY_GITHUB_REPO = repo; }
  };
  return { ...real, getStore: local(real.getStore), getBaseStore: local(real.getBaseStore), getLiveStore: local(real.getLiveStore) };
});

const wrap = (o: unknown) => `Bonjour\n\nDAILY-DEBUT\n${typeof o === "string" ? o : JSON.stringify(o)}\nDAILY-FIN\n\nBonne journée`;
const one = (body: string) => readDeposits(body)[0];

describe("lecture d'un message", () => {
  it("lit les trois types et ignore les messages ordinaires", () => {
    expect(readDeposits("Merci !")).toEqual([]);
    expect(one(wrap({ type: "essai" }))).toEqual({ ok: true, deposit: { type: "essai" } });
    expect(one(wrap({ type: "edition", contenu: { greeting: "Bonjour" } }))).toEqual({ ok: true, deposit: { type: "edition", date: null, content: { greeting: "Bonjour" } } });
    expect(one(wrap({ type: "rubriques", date: "2026-12-25", seulement_si_vide: true, contenu: { patch: { humor: "x" } } }))).toEqual({ ok: true, deposit: { type: "rubriques", date: "2026-12-25", onlyEmpty: true, content: { humor: "x" } } });
    expect(readDeposits(wrap({ type: "essai" }) + wrap({ type: "essai" }))).toHaveLength(2);
  });
  it("répare la mise en forme d'un mail sans toucher au sens", () => {
    const mail = '{"type":"rubriques",\u00a0"contenu":{"anecdote":{"text":"Une phrase \ncoupée par le \n   mail, avec un \\"mot\\" et un\\nretour voulu",\n"url":"<https://exemple.fr/a_b>","autre":"[https://exemple.fr/c](https://exemple.fr/c)","nom":"a\\_b"}}}';
    const r = one(wrap(`\`\`\`json\n${mail}\n\`\`\``));
    expect(r).toEqual({ ok: true, deposit: { type: "rubriques", date: null, onlyEmpty: false, content: { anecdote: { text: 'Une phrase coupée par le mail, avec un "mot" et un\nretour voulu', url: "https://exemple.fr/a_b", autre: "https://exemple.fr/c", nom: "a_b" } } } });
    expect(one(wrap("{“type”:“essai”}"))).toEqual({ ok: true, deposit: { type: "essai" } });
    expect(repairMail('{"a":"b"}')).toBe('{"a":"b"}');
  });
  it("ne lit jamais le texte cité, les messages de DAILY ni l'exemple", () => {
    expect(readDeposits(wrap({ type: "essai" }).split("\n").map((l) => `> ${l}`).join("\n"))).toEqual([]);
    expect(readDeposits(`${OUTGOING}\n${wrap({ type: "essai" })}`)).toEqual([]);
    const context = contextMessage({ day: "vendredi", state: {}, profile: {}, models: {}, rules: [] });
    expect(readDeposits(context.replace(OUTGOING, "")).filter((d) => d.ok)).toEqual([]);
  });
  it("signale un message coupé ou mal formé", () => {
    expect(one('DAILY-DEBUT\n{"type":"essai"')).toMatchObject({ ok: false, error: expect.stringContaining("coupé") });
    for (const bad of [{ type: "supprimer" }, { type: "edition" }, { type: "rubriques", date: "demain", contenu: {} }]) expect(one(wrap(bad)).ok, JSON.stringify(bad)).toBe(false);
  });
  it("garde un contexte sous la limite de GitHub, sans JSON coupé", () => {
    const text = contextMessage({ day: "vendredi", state: { a: "x".repeat(70_000) }, profile: { gouts: ["fictif"] }, models: {}, rules: ["r"] });
    expect(text.length).toBeLessThan(60_000);
    expect(text).toContain("Trop long pour ce message");
    expect(text).toContain("fictif");
  });
});

describe("boîte de dépôt", () => {
  const ORIGIN = "https://daily.example";
  const today = todayParis();
  let pg: PGlite;
  let data: ReturnType<typeof tempData>;
  type C = { id: number; body: string; created_at: string; user: { login: string } };
  const hub = { private: true, status: 200, issues: [] as Array<{ number: number; title: string; state: string; updated_at: string; user: { login: string } }>, comments: [] as C[], n: 0 };
  const move = () => { if (hub.issues[0]) hub.issues[0].updated_at = `maj-${++hub.n}`; };
  const say = (body: string, login = "proprio") => { hub.comments.push({ id: ++hub.n, body, created_at: new Date().toISOString(), user: { login } }); move(); };
  const replies = () => hub.comments.filter((c) => c.body.startsWith(OUTGOING)).map((c) => c.body);

  beforeAll(() => {
    process.env.DAILY_SESSION_SECRET = randomBytes(48).toString("hex");
    pg = new PGlite();
    setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
  });
  afterAll(async () => { setDatabase(null); await pg.close(); });
  beforeEach(async () => {
    data = tempData();
    Object.assign(hub, { private: true, status: 200, issues: [], comments: [], n: 0 });
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!url.startsWith("https://api.github.com/repos/proprio/prive")) throw new Error("réseau coupé pour le test");
      const path = url.slice("https://api.github.com/repos/proprio/prive".length);
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      if (hub.status !== 200) return Response.json({}, { status: hub.status });
      if (path === "") return Response.json({ private: hub.private });
      if (path === "/issues" && body) { hub.issues.push({ number: 7, title: body.title, state: "open", updated_at: "maj-0", user: { login: "Proprio" } }); return Response.json(hub.issues[0]); }
      if (path.startsWith("/issues?")) return Response.json(hub.issues);
      if (path === "/issues/7") return Response.json(hub.issues[0]);
      if (path === "/issues/7/comments" && body) { say(body.body); return Response.json({}); }
      if (path.startsWith("/issues/7/comments?")) return Response.json(hub.comments);
      throw new Error(`appel imprévu : ${path}`);
    }));
    await recentPublications(); // crée les tables
    await pg.exec("DELETE FROM notif_state; DELETE FROM publication_events; DELETE FROM writer_leases; DELETE FROM edition_files");
    process.env.DAILY_GITHUB_TOKEN = "jeton-fictif";
  });
  afterEach(() => { vi.unstubAllGlobals(); data.cleanup(); delete process.env.DAILY_GITHUB_REPO; delete process.env.DAILY_GITHUB_TOKEN; });
  const withBox = async <T,>(run: () => Promise<T>): Promise<T> => { process.env.DAILY_GITHUB_REPO = "proprio/prive"; return run(); };
  const pass = () => withBox(() => readBox(ORIGIN));

  it("refuse un dépôt public et explique un droit manquant", async () => {
    hub.private = false;
    await expect(withBox(() => openBox())).rejects.toThrow("public");
    hub.private = true; hub.status = 403;
    await expect(withBox(() => openBox())).rejects.toThrow("Issues");
    expect((await boxState()).on).toBe(false);
  });
  it("retrouve la même discussion au lieu d'en créer une seconde", async () => {
    await withBox(() => openBox()); await closeBox(); await withBox(() => openBox());
    expect(hub.issues.map((i) => i.title)).toEqual([BOX_TITLE]);
    expect((await boxState()).on).toBe(true);
  });
  it("répond à un essai sans toucher au journal, une seule fois", async () => {
    await withBox(() => openBox());
    say(wrap({ type: "essai" }));
    expect(await pass()).toBe(1);
    expect(replies()).toHaveLength(1);
    expect(replies()[0]).toContain("Essai : accepté");
    expect(await loadBriefing(today)).toBeNull();
    expect(await pass()).toBe(0);
    expect(replies()).toHaveLength(1);
  });
  it("ignore toute personne autre que le propriétaire", async () => {
    await withBox(() => openBox());
    say(wrap({ type: "edition", contenu: { greeting: "Intrus" } }), "intrus");
    expect(await pass()).toBe(0);
    expect(await loadBriefing(today)).toBeNull();
  });
  it("ne lit rien quand elle est arrêtée", async () => {
    await withBox(() => openBox()); await closeBox();
    say(wrap({ type: "essai" }));
    expect(await pass()).toBe(0);
    expect(await withBox(() => runBox(ORIGIN, new Date()))).toBeNull();
  });
  it("refuse une ancienne édition, un message illisible, et une rédaction concurrente", async () => {
    await withBox(() => openBox());
    say(wrap({ type: "edition", date: addDays(today, -5), contenu: { greeting: "Vieux" } }));
    say(wrap("{ pas du json"));
    await claimWriter(today, "autre", "bureau");
    say(wrap({ type: "edition", contenu: { greeting: "Bonjour" } }));
    expect(await pass()).toBe(3);
    expect(replies()[0].match(/REFUSÉ/g)).toHaveLength(3);
    expect(replies()[0]).toContain("Une autre rédaction est en cours");
    expect(await loadBriefing(today)).toBeNull();
  });
  it("prépare le contexte du matin à partir de 7 h 15, une fois", async () => {
    const paris = (h: number, m: number) => new Date(Date.UTC(2026, 0, 15, h - 1, m));
    expect([contextDue(null, paris(7, 10)), contextDue(null, paris(7, 15)), contextDue("2026-01-15", paris(8, 0)), contextDue("2026-01-14", paris(11, 59)), contextDue(null, paris(12, 0))]).toEqual([false, true, false, true, false]);
    await withBox(() => openBox());
    await withBox(() => sendContext());
    expect(replies()[0]).toContain("Mémoire du propriétaire");
    expect(await pass()).toBe(0);
  });
  it("voit qu'un message est arrivé sans réveiller la base", async () => {
    await withBox(() => openBox());
    const hint = await withBox(() => runBox(ORIGIN, new Date("2026-01-15T14:00:00Z")));
    expect(await withBox(() => boxMoved(hint))).toBe(false);
    say(wrap({ type: "essai" }));
    expect(await withBox(() => boxMoved(hint))).toBe(true);
    hub.status = 500;
    expect(await withBox(() => runBox(ORIGIN, new Date("2026-01-15T14:00:00Z")))).not.toBeNull();
    expect((await boxState()).error).toContain("500");
  });
  it("réserve les commandes au propriétaire connecté", async () => {
    expect((await route(new Request("https://daily.example/api/v1/mailbox", { method: "POST", body: "{}", headers: { Authorization: "Bearer faux" } }))).status).toBe(401);
  });

  it("publie l'édition puis une rubrique, sans doublon, avec un compte rendu", async () => {
    await withBox(() => openBox());
    const a = article("fictif-1");
    say(wrap({ type: "edition", contenu: { greeting: "Bonjour" } }));
    say(wrap({ type: "rubriques", seulement_si_vide: true, contenu: { news: { world: [a] } } }));
    say(wrap({ type: "rubriques", contenu: { news: { world: [a] } } }));
    expect(await pass()).toBe(3);
    const shown = await loadBriefing(today);
    expect(shown?.ok && shown.value.briefing.news.world.map((x) => x.id)).toEqual(["fictif-1"]);
    expect(replies()[0]).toContain("déjà en ligne à l'identique");
    expect(replies()[0]).toMatch(/Visible à l'écran : non/); // aucun site réel dans ce test : l'échec est dit, pas masqué
    expect((await recentPublications()).filter((e) => e.channel === "boite" && e.ok)).toHaveLength(3);
  });
});
