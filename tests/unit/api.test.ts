import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { DATE, NOW, article, loadExample, minimalBriefing, useTempData, writeBriefingFile } from "./_helpers";

// Les routes lisent le cookie de session avec next/headers, indisponible hors d'une requête Next.js.
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) as string } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as postArticle } from "@/app/api/v1/briefings/[date]/articles/route";
import { GET as getHistory, POST as postRestore } from "@/app/api/v1/briefings/[date]/history/route";
import { GET as getBriefing, PATCH as patchBriefing } from "@/app/api/v1/briefings/[date]/route";
import { GET as getLatest } from "@/app/api/v1/briefings/latest/route";
import { GET as listBriefings, POST as postBriefing } from "@/app/api/v1/briefings/route";
import { GET as health } from "@/app/api/v1/health/route";
import { POST as validate } from "@/app/api/v1/validate/route";
import { hashPassword } from "@/lib/auth/password";
import { SESSION_COOKIE, createSessionToken } from "@/lib/auth/session";

// Aucun site ne tourne ici : le contrôle réel de l'affichage est éprouvé dans connector.test.ts et de bout en bout.
vi.mock("@/lib/visibility", () => ({ checkVisible: async () => ({ visible: false, checkedAt: "", page: "/", reason: null, attempts: 1 }) }));

const ORIGIN = "https://daily.example.test";
// Jeton de publication propre aux tests ; le serveur n'en connaît que l'empreinte SHA-256.
const PUBLISH_TOKEN = `jeton-de-test-${"z".repeat(24)}`;
const SESSION_SECRET = "secret-de-session-de-test-".repeat(2);
const PHRASE = "Tulipe verte sur la colline 42";

let dir: string;
let cleanup: () => void;
let ipCounter = 0;
let ip = "";

type Init = { method?: string; token?: string; body?: unknown; rawBody?: string; headers?: Record<string, string> };
function req(pathname: string, init: Init = {}): Request {
  const headers = new Headers({ host: "daily.example.test", "x-real-ip": ip, ...init.headers });
  if (init.token) headers.set("authorization", `Bearer ${init.token}`);
  const body = init.rawBody ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
  if (body !== undefined) headers.set("content-type", "application/json");
  return new Request(`${ORIGIN}${pathname}`, { method: init.method ?? (body === undefined ? "GET" : "POST"), headers, body });
}
const ctx = (date: string = DATE) => ({ params: Promise.resolve({ date }) });
const json = async (res: Response) => (await res.json()) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const updateFiles = () => (existsSync(path.join(dir, "updates", DATE)) ? readdirSync(path.join(dir, "updates", DATE)) : []);

beforeAll(() => {
  process.env.DAILY_PUBLISH_TOKEN_SHA256 = createHash("sha256").update(PUBLISH_TOKEN).digest("hex");
  process.env.DAILY_SESSION_SECRET = SESSION_SECRET;
});
afterAll(() => {
  delete process.env.DAILY_PUBLISH_TOKEN_SHA256;
  delete process.env.DAILY_SESSION_SECRET;
  delete process.env.DAILY_PASSWORD_HASH;
});
beforeEach(() => {
  ({ dir, cleanup } = useTempData());
  jar.clear();
  ip = `198.51.100.${++ipCounter}`; // une adresse par test : le limiteur de débit ne déborde pas d'un test à l'autre
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("authentification des routes", () => {
  const protectedCalls: Array<[string, () => Promise<Response>]> = [
    ["GET /briefings", () => listBriefings(req("/api/v1/briefings"))],
    ["POST /briefings", () => postBriefing(req("/api/v1/briefings", { body: loadExample() }))],
    ["GET /briefings/latest", () => getLatest(req("/api/v1/briefings/latest"))],
    ["GET /briefings/[date]", () => getBriefing(req(`/api/v1/briefings/${DATE}`), ctx())],
    ["PATCH /briefings/[date]", () => patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: { greeting: "x" } }), ctx())],
    ["POST /briefings/[date]/articles", () => postArticle(req(`/api/v1/briefings/${DATE}/articles`, { body: { section: "paris", article: article("a1") } }), ctx())],
    ["GET /briefings/[date]/history", () => getHistory(req(`/api/v1/briefings/${DATE}/history`), ctx())],
    ["POST /briefings/[date]/history", () => postRestore(req(`/api/v1/briefings/${DATE}/history`, { body: { version: "v" } }), ctx())],
    ["POST /validate", () => validate(req("/api/v1/validate", { body: loadExample() }))],
  ];

  it.each(protectedCalls)("401 sans authentification : %s", async (_name, call) => {
    writeBriefingFile(dir, DATE, loadExample());
    const res = await call();
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await json(res);
    expect(body).toEqual({ error: "Authentification requise" });
    expect(JSON.stringify(body)).not.toContain("DÉMO");
    expect(updateFiles()).toEqual([]);
  });

  it("401 avec un jeton invalide (= autorisation expirée ou révoquée), avec la marche à suivre", async () => {
    for (const token of ["mauvais-jeton", `${PUBLISH_TOKEN}x`, PUBLISH_TOKEN.slice(0, -1), process.env.DAILY_PUBLISH_TOKEN_SHA256 as string]) {
      const res = await postBriefing(req("/api/v1/briefings", { body: loadExample(), token }));
      expect(res.status).toBe(401);
      const body = await json(res);
      expect(body.error).toBe("Jeton invalide ou expiré");
      expect(body.details[0]).toMatch(/Renouveler le jeton de publication/);
    }
    expect(existsSync(path.join(dir, "briefings"))).toBe(false);
  });

  it("401 pour un en-tête Authorization qui n'est pas de type Bearer, même avec une session valide", async () => {
    jar.set(SESSION_COOKIE, await createSessionToken());
    const res = await listBriefings(req("/api/v1/briefings", { headers: { authorization: `Basic ${PUBLISH_TOKEN}` } }));
    expect(res.status).toBe(401);
  });

  it("401 pour tout jeton quand le serveur n'a pas d'empreinte configurée (ou une empreinte mal formée)", async () => {
    const saved = process.env.DAILY_PUBLISH_TOKEN_SHA256;
    try {
      for (const value of [undefined, "", "abc", PUBLISH_TOKEN]) {
        if (value === undefined) delete process.env.DAILY_PUBLISH_TOKEN_SHA256;
        else process.env.DAILY_PUBLISH_TOKEN_SHA256 = value;
        expect((await listBriefings(req("/api/v1/briefings", { token: PUBLISH_TOKEN }))).status).toBe(401);
        expect((await listBriefings(req("/api/v1/briefings", { token: "" }))).status).toBe(401);
      }
    } finally {
      process.env.DAILY_PUBLISH_TOKEN_SHA256 = saved;
    }
  });

  it("429 après 10 jetons invalides en dix minutes depuis la même adresse (anti force brute)", async () => {
    const attempt = (token: string) => listBriefings(req("/api/v1/briefings", { token }));
    for (let i = 0; i < 10; i++) expect((await attempt(`faux-jeton-${i}`)).status).toBe(401);
    const blocked = await attempt("faux-jeton-10");
    expect(blocked.status).toBe(429);
    expect(await json(blocked)).toEqual({ error: "Trop de tentatives avec un jeton invalide" });
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    // Une autre adresse n'est pas touchée, et le bon jeton reste accepté.
    expect((await attempt(PUBLISH_TOKEN)).status).toBe(200);
    const savedIp = ip;
    ip = `198.51.100.${++ipCounter}`;
    expect((await attempt("faux-jeton-10")).status).toBe(401);
    ip = savedIp;
    vi.setSystemTime(new Date(Date.now() + 10 * 60_000 + 1));
    expect((await attempt("faux-jeton-11")).status).toBe(401);
  });

  it("401 avec un cookie de session altéré", async () => {
    const token = await createSessionToken();
    jar.set(SESSION_COOKIE, `${token.slice(0, -3)}AAA`);
    expect((await listBriefings(req("/api/v1/briefings"))).status).toBe(401);
  });

  it("429 au-delà de 30 écritures par minute pour une même adresse", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await validate(req("/api/v1/validate", { body: {}, token: PUBLISH_TOKEN }))).status);
    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
    const blocked = await validate(req("/api/v1/validate", { body: {}, token: PUBLISH_TOKEN }));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    vi.setSystemTime(new Date(Date.now() + 61_000));
    expect((await validate(req("/api/v1/validate", { body: {}, token: PUBLISH_TOKEN }))).status).toBe(200);
  });
});

describe("POST /api/v1/briefings (jeton de publication)", () => {
  it("201 created puis 200 unchanged quand le même briefing est renvoyé", async () => {
    const first = await postBriefing(req("/api/v1/briefings", { body: loadExample(), token: PUBLISH_TOKEN }));
    expect(first.status).toBe(201);
    expect(first.headers.get("cache-control")).toBe("private, no-store");
    expect(await json(first)).toEqual({ ok: true, status: "created", date: DATE, updatedAt: "2026-12-21T08:00:00+01:00", file: `data/briefings/${DATE}.json`, publication: expect.objectContaining({ enregistree: true, valide: true, visible: false }) });

    const second = await postBriefing(req("/api/v1/briefings", { body: loadExample(), token: PUBLISH_TOKEN }));
    expect(second.status).toBe(200);
    expect(await json(second)).toMatchObject({ ok: true, status: "unchanged", date: DATE });

    const changed = await postBriefing(req("/api/v1/briefings", { body: { ...loadExample(), greeting: "Modifié" }, token: PUBLISH_TOKEN }));
    expect(changed.status).toBe(200);
    expect(await json(changed)).toMatchObject({ ok: true, status: "updated" });

    const list = await listBriefings(req("/api/v1/briefings", { token: PUBLISH_TOKEN }));
    expect(list.status).toBe(200);
    expect(await json(list)).toEqual({ editions: [DATE] });
  });

  it("422 avec le détail des erreurs quand le schéma n'est pas respecté", async () => {
    const bad = loadExample();
    bad.date = "21/12/2026";
    bad.news.world[0].cover.url = "http://example.com/a.jpg";
    delete bad.psg.injuries[0].source;
    const res = await postBriefing(req("/api/v1/briefings", { body: bad, token: PUBLISH_TOKEN }));
    expect(res.status).toBe(422);
    const body = await json(res);
    expect(body.error).toBe("Briefing refusé : il ne respecte pas le schéma");
    expect(body.details).toHaveLength(3);
    expect(body.details[0]).toBe("date : Date attendue au format AAAA-MM-JJ");
    expect(body.details[1]).toBe("news.world.0.cover.url : URL https:// attendue");
    expect(body.details[2]).toMatch(/^psg\.injuries\.0\.source : /);
    expect(existsSync(path.join(dir, "briefings"))).toBe(false);
  });

  it("422 quand le briefing contient un secret", async () => {
    const bad = { ...loadExample(), greeting: `Votre code de vérification est ${["48", "29", "13"].join("")}` };
    const res = await postBriefing(req("/api/v1/briefings", { body: bad, token: PUBLISH_TOKEN }));
    expect(res.status).toBe(422);
    expect((await json(res)).details).toEqual(["Contenu refusé : semble contenir un secret (code de vérification)"]);
  });

  it("400 pour un corps qui n'est pas du JSON", async () => {
    const res = await postBriefing(req("/api/v1/briefings", { rawBody: "{ pas du json", token: PUBLISH_TOKEN }));
    expect(res.status).toBe(400);
    expect(await json(res)).toEqual({ error: "JSON invalide" });
  });

  it("413 pour un corps de plus de 2 Mo", async () => {
    const res = await postBriefing(req("/api/v1/briefings", { rawBody: JSON.stringify({ x: "a".repeat(2_000_001) }), token: PUBLISH_TOKEN }));
    expect(res.status).toBe(413);
  });
});

describe("POST /api/v1/validate", () => {
  it("valide sans rien publier", async () => {
    const ok = await validate(req("/api/v1/validate", { body: loadExample(), token: PUBLISH_TOKEN }));
    expect(ok.status).toBe(200);
    const body = await json(ok);
    expect(body.valid).toBe(true);
    expect(body.briefing.date).toBe(DATE);
    const ko = await validate(req("/api/v1/validate", { body: minimalBriefing(DATE, { date: "x" }), token: PUBLISH_TOKEN }));
    expect(await json(ko)).toEqual({ valid: false, errors: ["date : Date attendue au format AAAA-MM-JJ"] });
    expect(existsSync(path.join(dir, "briefings"))).toBe(false);
  });
});

describe("lecture et actualisation partielle", () => {
  it("PATCH : 404 quand aucun briefing n'existe pour la date", async () => {
    const res = await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: { greeting: "x" }, token: PUBLISH_TOKEN }), ctx());
    expect(res.status).toBe(404);
    expect(await json(res)).toEqual({ error: "Actualisation refusée", details: [`Aucun briefing publié pour le ${DATE}`] });
    expect(existsSync(path.join(dir, "updates"))).toBe(false);
  });

  it("GET : 404 sans briefing, 400 pour une date mal formée, 422 pour un fichier invalide", async () => {
    expect((await getBriefing(req(`/api/v1/briefings/${DATE}`, { token: PUBLISH_TOKEN }), ctx())).status).toBe(404);
    expect((await getBriefing(req("/api/v1/briefings/hier", { token: PUBLISH_TOKEN }), ctx("hier"))).status).toBe(400);
    writeBriefingFile(dir, DATE, "{ cassé");
    const res = await getBriefing(req(`/api/v1/briefings/${DATE}`, { token: PUBLISH_TOKEN }), ctx());
    expect(res.status).toBe(422);
    expect((await json(res)).details[0]).toMatch(/^JSON invalide/);
  });

  it("PATCH : 201 puis 200 unchanged, et GET renvoie le briefing fusionné", async () => {
    writeBriefingFile(dir, DATE, loadExample());
    const patch = { _note: "infirmerie", psg: { injuries: [{ id: "demo-blessure-h", status: "available" }] } };
    const first = await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: patch, token: PUBLISH_TOKEN }), ctx());
    expect(first.status).toBe(201);
    const created = await json(first);
    expect(created).toMatchObject({ ok: true, status: "created", date: DATE });
    const second = await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: patch, token: PUBLISH_TOKEN }), ctx());
    expect(second.status).toBe(200);
    expect(await json(second)).toMatchObject({ ok: true, status: "unchanged", date: DATE, file: `data/briefings/${DATE}.json` });
    expect(updateFiles()).toHaveLength(1);

    const res = await getBriefing(req(`/api/v1/briefings/${DATE}`, { token: PUBLISH_TOKEN }), ctx());
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.appliedUpdates).toEqual([{ name: updateFiles()[0], updatedAt: created.updatedAt, note: "infirmerie" }]);
    expect(body.rejectedUpdates).toEqual([]);
    expect(body.briefing.psg.injuries.find((i: { id: string }) => i.id === "demo-blessure-h").status).toBe("available");
    expect(body.briefing.psg.injuries).toHaveLength(5);
    expect(body.briefing._note).toBeUndefined();
    expect(body.briefing.news).toEqual(loadExample().news);
  });

  it("PATCH : 422 quand l'actualisation rendrait le briefing invalide", async () => {
    writeBriefingFile(dir, DATE, loadExample());
    const res = await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: { transport: { status: "parfait" } }, token: PUBLISH_TOKEN }), ctx());
    expect(res.status).toBe(422);
    const body = await json(res);
    expect(body.error).toBe("Actualisation refusée");
    expect(body.details.join("\n")).toMatch(/transport\.status/);
    expect(updateFiles()).toEqual([]);
  });

  it("PATCH : 422 pour une date mal formée ou un corps qui n'est pas un objet", async () => {
    expect((await patchBriefing(req("/api/v1/briefings/x", { method: "PATCH", body: { greeting: "x" }, token: PUBLISH_TOKEN }), ctx("../x"))).status).toBe(422);
    writeBriefingFile(dir, DATE, loadExample());
    for (const body of [[], null, "texte"]) {
      expect((await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body, token: PUBLISH_TOKEN }), ctx())).status).toBe(422);
    }
  });

  it("POST articles : 201, 400 pour une rubrique inconnue, 422 pour un article invalide, 404 sans briefing", async () => {
    const call = (body: unknown, date = DATE) => postArticle(req(`/api/v1/briefings/${date}/articles`, { body, token: PUBLISH_TOKEN }), ctx(date));
    expect((await call({ section: "paris", article: article("a1") })).status).toBe(404);
    writeBriefingFile(dir, DATE, loadExample());
    expect((await call({ section: "sport", article: article("a1") })).status).toBe(400);
    expect((await call(null)).status).toBe(400);
    expect((await call({ section: "paris", article: article("a1", { sources: [] }) })).status).toBe(422);
    const ok = await call({ section: "paris", article: article("demo-paris-ajout", { cover: loadExample().news.paris[0].cover }) });
    expect(ok.status).toBe(201);
    const body = await json(await getBriefing(req(`/api/v1/briefings/${DATE}`, { token: PUBLISH_TOKEN }), ctx()));
    expect(body.briefing.news.paris.map((a: { id: string }) => a.id)).toEqual(["demo-paris-expo", "demo-paris-piste", "demo-paris-ajout"]);
  });

  it("GET latest : édition du jour, ou dernier briefing valide avec la liste des échecs, ou 404", async () => {
    const empty = await getLatest(req("/api/v1/briefings/latest", { token: PUBLISH_TOKEN }));
    expect(empty.status).toBe(404);

    writeBriefingFile(dir, "2026-12-20", minimalBriefing("2026-12-20"));
    writeBriefingFile(dir, DATE, "{ cassé");
    const fallback = await json(await getLatest(req("/api/v1/briefings/latest", { token: PUBLISH_TOKEN })));
    expect(fallback).toMatchObject({ date: "2026-12-20", isToday: false, publication: { state: "waiting" } });
    expect(fallback.publication.failures.map((f: { date: string }) => f.date)).toEqual([DATE]);

    writeBriefingFile(dir, DATE, loadExample());
    const today = await getLatest(req("/api/v1/briefings/latest", { token: PUBLISH_TOKEN }));
    expect(today.status).toBe(200);
    expect(today.headers.get("cache-control")).toBe("private, no-store");
    expect(await json(today)).toMatchObject({ date: DATE, isToday: true, publication: { state: "published", failures: [] }, briefing: { demo: true } });
  });

  it("historique : liste des versions puis restauration, 404 pour une version inconnue, 400 sans champ version", async () => {
    await postBriefing(req("/api/v1/briefings", { body: loadExample(), token: PUBLISH_TOKEN }));
    vi.setSystemTime(new Date(Date.now() + 1000));
    await postBriefing(req("/api/v1/briefings", { body: { ...loadExample(), greeting: "Modifié" }, token: PUBLISH_TOKEN }));
    const history = await json(await getHistory(req(`/api/v1/briefings/${DATE}/history`, { token: PUBLISH_TOKEN }), ctx()));
    expect(history.date).toBe(DATE);
    expect(history.versions).toHaveLength(1);

    const restore = (body: unknown) => postRestore(req(`/api/v1/briefings/${DATE}/history`, { body, token: PUBLISH_TOKEN }), ctx());
    expect((await restore({})).status).toBe(400);
    expect((await restore({ version: "inconnue" })).status).toBe(404);
    vi.setSystemTime(new Date(Date.now() + 1000));
    const ok = await restore({ version: history.versions[0].version });
    expect(ok.status).toBe(200);
    expect(await json(ok)).toMatchObject({ ok: true, status: "updated" });
    const current = await json(await getBriefing(req(`/api/v1/briefings/${DATE}`, { token: PUBLISH_TOKEN }), ctx()));
    expect(current.briefing.greeting).toBe(loadExample().greeting);
  });
});

describe("session du propriétaire", () => {
  beforeEach(async () => {
    jar.set(SESSION_COOKIE, await createSessionToken());
    writeBriefingFile(dir, DATE, loadExample());
  });

  it("lecture autorisée avec le cookie de session", async () => {
    const res = await getBriefing(req(`/api/v1/briefings/${DATE}`), ctx());
    expect(res.status).toBe(200);
    expect((await json(res)).briefing.date).toBe(DATE);
  });

  it("403 pour une écriture par session venant d'une autre origine (anti-CSRF)", async () => {
    const patch = (headers: Record<string, string>) => patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: { greeting: "CSRF" }, headers }), ctx());
    const hostile: Array<Record<string, string>> = [{ origin: "https://evil.example" }, { origin: "https://daily.example.test.evil.example" }, { origin: "null" }, { origin: "pas une url" }, {}, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }];
    for (const headers of hostile) {
      const res = await patch(headers);
      expect(res.status).toBe(403);
      expect(await json(res)).toEqual({ error: "Origine refusée" });
    }
    const post = await postBriefing(req("/api/v1/briefings", { body: { ...loadExample(), greeting: "CSRF" }, headers: { origin: "https://evil.example" } }));
    expect(post.status).toBe(403);
    expect(updateFiles()).toEqual([]);
    expect((await json(await getBriefing(req(`/api/v1/briefings/${DATE}`), ctx()))).briefing.greeting).toBe(loadExample().greeting);
  });

  it("écriture par session acceptée depuis le site lui-même", async () => {
    const sameOrigin = await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: { greeting: "Depuis le site" }, headers: { origin: ORIGIN } }), ctx());
    expect(sameOrigin.status).toBe(201);
    const fetchSite = await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: { greeting: "Sans en-tête Origin" }, headers: { "sec-fetch-site": "same-origin" } }), ctx());
    expect(fetchSite.status).toBe(201);
    const forwarded = await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: { greeting: "Derrière un proxy" }, headers: { host: "interne:3000", "x-forwarded-host": "daily.example.test", origin: ORIGIN } }), ctx());
    expect(forwarded.status).toBe(201);
  });

  it("le jeton de publication n'est pas soumis au contrôle d'origine", async () => {
    jar.clear();
    const res = await patchBriefing(req(`/api/v1/briefings/${DATE}`, { method: "PATCH", body: { greeting: "Machine" }, token: PUBLISH_TOKEN, headers: { origin: "https://chatgpt.example" } }), ctx());
    expect(res.status).toBe(201);
  });
});

describe("GET /api/v1/health", () => {
  it("est publique et ne révèle aucune donnée personnelle ni de configuration", async () => {
    writeBriefingFile(dir, DATE, loadExample());
    const res = health();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await json(res);
    expect(Object.keys(body).sort()).toEqual(["service", "status", "time"]);
    expect(body).toEqual({ status: "ok", service: "daily", time: NOW.toISOString() });
    const text = JSON.stringify(body);
    for (const forbidden of [dir, "DÉMO", "briefing", SESSION_SECRET, PUBLISH_TOKEN, process.env.DAILY_PUBLISH_TOKEN_SHA256 as string, "github", "@"]) expect(text).not.toContain(forbidden);
  });
});

describe("connexion", () => {
  const post = (body: unknown, headers: Record<string, string> = {}) => login(req("/api/auth/login", { body, headers }));
  beforeAll(async () => {
    process.env.DAILY_PASSWORD_HASH = await hashPassword(PHRASE);
  });

  it("200 et cookie de session HttpOnly avec le bon mot de passe", async () => {
    const res = await post({ password: PHRASE }, { origin: ORIGIN });
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ ok: true });
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^daily_session=[\w-]+\.[\w-]+\.[\w-]+;/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Max-Age=15552000/i);
    expect(cookie).not.toContain(PHRASE);
    // Le cookie émis ouvre bien l'accès aux routes protégées.
    jar.set(SESSION_COOKIE, cookie.slice("daily_session=".length, cookie.indexOf(";")));
    expect((await listBriefings(req("/api/v1/briefings"))).status).toBe(200);
  });

  it("401 sans cookie avec un mauvais mot de passe, un corps vide ou un type inattendu", async () => {
    for (const body of [{ password: "mauvaise phrase de passe" }, {}, { password: 12345 }]) {
      const res = await post(body);
      expect(res.status).toBe(401);
      expect(res.headers.get("set-cookie")).toBeNull();
      expect(await json(res)).toEqual({ error: "Mot de passe incorrect" });
      ip = `198.51.100.${++ipCounter}`;
    }
  });

  it("429 après 5 tentatives depuis la même adresse, même avec le bon mot de passe ensuite", async () => {
    for (let i = 0; i < 5; i++) expect((await post({ password: "mauvaise phrase de passe" })).status).toBe(401);
    const blocked = await post({ password: PHRASE });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("set-cookie")).toBeNull();
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    vi.setSystemTime(new Date(Date.now() + 15 * 60_000 + 1));
    expect((await post({ password: PHRASE })).status).toBe(200);
  });

  it("403 depuis une autre origine, 503 si l'authentification n'est pas configurée", async () => {
    expect((await post({ password: PHRASE }, { origin: "https://evil.example" })).status).toBe(403);
    for (const origin of ["pas une url", "null", "//", "https://"]) {
      const res = await post({ password: PHRASE }, { origin });
      expect(res.status).toBe(403);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
    const saved = process.env.DAILY_PASSWORD_HASH;
    delete process.env.DAILY_PASSWORD_HASH;
    try {
      expect((await post({ password: PHRASE })).status).toBe(503);
    } finally {
      process.env.DAILY_PASSWORD_HASH = saved;
    }
  });

  it("la déconnexion efface le cookie", async () => {
    const res = await logout();
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toMatch(/^daily_session=;.*Max-Age=0/i);
  });
});
