import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStore, StoreError } from "@/lib/store";
import { GithubStore } from "@/lib/store/github";
import { getEdition } from "@/lib/briefings";
import { minimalBriefing } from "./_helpers";

const REPO = "exemple/depot-demo";
const TOKEN = "jeton-github-de-test"; // valeur factice : aucune requête réelle n'est émise
const API = `https://api.github.com/repos/${REPO}`;
const BRIEFING = JSON.stringify(minimalBriefing("2026-12-21", { greeting: "Depuis GitHub" }));
const UPDATE = JSON.stringify({ schemaVersion: "1.0", date: "2026-12-21", updatedAt: "2026-12-21T09:30:00+01:00", patch: { greeting: "Actualisé" } });

type Call = { url: string; method: string; headers: Headers; body: string | null };
type Handler = (call: Call) => Response | Promise<Response>;

let calls: Call[];
let handler: Handler;

const tree = (extra: Array<{ path: string; sha: string; type?: string }> = []) => ({
  tree: [
    { path: "README.md", sha: "sha-readme", type: "blob" },
    { path: "data", sha: "sha-dir", type: "tree" },
    { path: "data/briefings/2026-12-21.json", sha: "sha-b21", type: "blob" },
    { path: "data/briefings/2026-12-19.json", sha: "sha-b19", type: "blob" },
    { path: "data/briefings/notes.json", sha: "sha-notes", type: "blob" },
    { path: "data/updates/2026-12-21/093000-bbbbbbbbbb.json", sha: "sha-u2", type: "blob" },
    { path: "data/updates/2026-12-21/083000-aaaaaaaaaa.json", sha: "sha-u1", type: "blob" },
    { path: "data/updates/2026-12-21/nom invalide.json", sha: "sha-u3", type: "blob" },
    { path: "src/data/briefings/2026-12-20.json", sha: "sha-ailleurs", type: "blob" },
    ...extra.map((e) => ({ type: "blob", ...e })),
  ],
});
const jsonResponse = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), { status: 200, ...init, headers: { "content-type": "application/json", ...(init.headers as Record<string, string>) } });

/** Dépôt simulé : arbre, blobs et écriture. */
function repoHandler(overrides: Partial<Record<"tree" | "blob" | "put", Handler>> = {}): Handler {
  return (call) => {
    if (call.url.startsWith(`${API}/git/trees/`)) return overrides.tree ? overrides.tree(call) : jsonResponse(tree(), { headers: { etag: '"etag-1"' } });
    if (call.url.startsWith(`${API}/git/blobs/`)) {
      if (overrides.blob) return overrides.blob(call);
      const sha = call.url.split("/").pop();
      return new Response(sha === "sha-b21" ? BRIEFING : sha === "sha-u2" ? UPDATE : `contenu de ${sha}`);
    }
    if (call.method === "PUT") return overrides.put ? overrides.put(call) : jsonResponse({ content: {} }, { status: 201 });
    return new Response("introuvable", { status: 404 });
  };
}

const count = (part: string, method = "GET") => calls.filter((c) => c.method === method && c.url.includes(part)).length;
const store = () => new GithubStore(REPO, "main", TOKEN);
const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

beforeEach(() => {
  calls = [];
  handler = repoHandler();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-21T09:00:00+01:00"));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const call: Call = { url: String(input), method: init.method ?? "GET", headers: new Headers(init.headers), body: typeof init.body === "string" ? init.body : null };
      calls.push(call);
      return handler(call);
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete process.env.DAILY_GITHUB_REPO;
  delete process.env.DAILY_GITHUB_TOKEN;
  delete process.env.DAILY_GITHUB_BRANCH;
});

describe("GithubStore : lecture", () => {
  it("construit l'index à partir de l'arbre du dépôt, limité au dossier data/", async () => {
    const { revisions, ...index } = await store().index();
    expect(Object.keys(revisions!).sort()).toEqual(["2026-12-19", "2026-12-21", "2026-12-21/083000-aaaaaaaaaa.json", "2026-12-21/093000-bbbbbbbbbb.json"]);
    expect(index).toEqual({ briefings: ["2026-12-21", "2026-12-19"], updates: { "2026-12-21": ["083000-aaaaaaaaaa.json", "093000-bbbbbbbbbb.json"] } });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${API}/git/trees/main?recursive=1`);
  });

  it("s'authentifie avec le jeton, sans jamais le placer dans l'URL", async () => {
    await store().readBriefing("2026-12-21");
    for (const call of calls) {
      expect(call.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
      expect(call.headers.get("x-github-api-version")).toBe("2022-11-28");
      expect(call.headers.get("user-agent")).toBe("daily-app");
      expect(call.url).not.toContain(TOKEN);
    }
  });

  it("lit un briefing via l'arbre puis le blob (contenu brut)", async () => {
    const text = await store().readBriefing("2026-12-21");
    expect(text).toBe(BRIEFING);
    expect(calls.map((c) => c.url)).toEqual([`${API}/git/trees/main?recursive=1`, `${API}/git/blobs/sha-b21`]);
    expect(calls[1].headers.get("accept")).toBe("application/vnd.github.raw+json");
    expect(calls[0].headers.get("accept")).toBe("application/vnd.github+json");
  });

  it("lit une actualisation partielle", async () => {
    expect(await store().readUpdate("2026-12-21", "093000-bbbbbbbbbb.json")).toBe(UPDATE);
    expect(calls[1].url).toBe(`${API}/git/blobs/sha-u2`);
  });

  it("renvoie null sans appel inutile pour un fichier absent ou un nom invalide", async () => {
    const s = store();
    expect(await s.readBriefing("2026-12-20")).toBeNull();
    expect(count("/git/blobs/")).toBe(0);
    const before = calls.length;
    expect(await s.readBriefing("../secrets")).toBeNull();
    expect(await s.readUpdate("2026-12-21", "../../x.json")).toBeNull();
    expect(await s.readUpdate("hier", "083000-aaaaaaaaaa.json")).toBeNull();
    expect(calls).toHaveLength(before);
  });

  it("met les blobs en cache par sha : un contenu inchangé n'est téléchargé qu'une fois", async () => {
    const s = store();
    await s.readBriefing("2026-12-21");
    await s.readBriefing("2026-12-21");
    advance(60_000); // l'arbre est relu, mais le sha n'a pas changé
    await s.readBriefing("2026-12-21");
    expect(count("/git/blobs/sha-b21")).toBe(1);
    expect(count("/git/trees/")).toBe(2);
  });

  it("retélécharge le contenu quand le sha change (nouvelle publication)", async () => {
    const s = store();
    await s.readBriefing("2026-12-21");
    handler = repoHandler({
      tree: () => jsonResponse({ tree: [{ path: "data/briefings/2026-12-21.json", sha: "sha-b21-v2", type: "blob" }] }, { headers: { etag: '"etag-2"' } }),
      blob: () => new Response("nouvelle version"),
    });
    advance(60_000);
    expect(await s.readBriefing("2026-12-21")).toBe("nouvelle version");
    expect(count("/git/blobs/sha-b21-v2")).toBe(1);
  });

  it("garde l'arbre 20 secondes, puis le revalide avec If-None-Match (304 = rien à retélécharger)", async () => {
    const s = store();
    await s.index();
    advance(19_000);
    await s.index();
    expect(count("/git/trees/")).toBe(1);

    handler = repoHandler({ tree: () => new Response(null, { status: 304 }) });
    advance(2_000);
    expect((await s.index()).briefings).toEqual(["2026-12-21", "2026-12-19"]);
    expect(count("/git/trees/")).toBe(2);
    expect(calls[calls.length - 1].headers.get("if-none-match")).toBe('"etag-1"');
    advance(5_000);
    await s.index();
    expect(count("/git/trees/")).toBe(2); // le 304 a renouvelé la durée de validité
  });

  it("dépôt ou branche vide (404 / 409) : index vide, sans erreur", async () => {
    for (const status of [404, 409]) {
      handler = repoHandler({ tree: () => new Response("{}", { status }) });
      expect(await store().index()).toEqual({ briefings: [], updates: {}, revisions: {} });
    }
  });
});

describe("GithubStore : autorisation expirée", () => {
  it.each([401, 403])("%i → StoreError « unauthorized » avec un message qui demande de renouveler le jeton", async (status) => {
    handler = () => new Response(JSON.stringify({ message: "Bad credentials" }), { status });
    const s = store();
    const error = await s.index().catch((e) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect(error.code).toBe("unauthorized");
    expect(error.message).toBe("Autorisation GitHub refusée ou expirée (jeton à renouveler)");
    expect(error.message).not.toContain(TOKEN);
    await expect(s.readBriefing("2026-12-21")).rejects.toMatchObject({ code: "unauthorized" });
    await expect(s.writeBriefing("2026-12-21", "{}", "test")).rejects.toMatchObject({ code: "unauthorized" });
    await expect(s.history("2026-12-21")).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("quota de l'API atteint (403 ou 429 avec x-ratelimit-remaining: 0) : « unavailable », pas une fausse expiration", async () => {
    for (const status of [403, 429]) {
      handler = () => new Response("{}", { status, headers: { "x-ratelimit-remaining": "0" } });
      await expect(store().index()).rejects.toMatchObject({ code: "unavailable", message: "Quota de l'API GitHub atteint, réessayer dans quelques minutes" });
    }
    // Un 403 avec du quota restant reste une autorisation refusée.
    handler = () => new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "57" } });
    await expect(store().index()).rejects.toMatchObject({ code: "unauthorized" });
    // Avec une vue déjà connue, le quota atteint ne vide pas l'affichage.
    handler = repoHandler();
    const s = store();
    const before = await s.index();
    handler = () => new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0" } });
    advance(60_000);
    expect(await s.index()).toEqual(before);
  });

  it("un jeton qui expire en cours de route ne sert pas l'ancienne vue : l'erreur remonte", async () => {
    const s = store();
    await s.index();
    handler = () => new Response("{}", { status: 401 });
    advance(60_000);
    await expect(s.index()).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("getEdition transforme l'expiration en message lisible, sans exception ni donnée simulée", async () => {
    process.env.DAILY_GITHUB_REPO = REPO;
    process.env.DAILY_GITHUB_TOKEN = TOKEN;
    handler = () => new Response("{}", { status: 401 });
    expect(getStore().kind).toBe("github");
    const edition = await getEdition();
    expect(edition.loaded).toBeNull();
    expect(edition.storeError).toBe("Autorisation GitHub refusée ou expirée (jeton à renouveler)");
    expect(edition.editions).toEqual([]);
  });
});

describe("GithubStore : réseau coupé", () => {
  const cut: Handler = () => {
    throw new TypeError("fetch failed");
  };

  it("sert la dernière vue connue (index et contenus déjà lus)", async () => {
    const s = store();
    const before = await s.index();
    expect(await s.readBriefing("2026-12-21")).toBe(BRIEFING);

    handler = cut;
    advance(60_000);
    expect(await s.index()).toEqual(before);
    expect(await s.readBriefing("2026-12-21")).toBe(BRIEFING);
    expect(await s.readBriefing("2026-12-20")).toBeNull();
  });

  it("sert aussi la dernière vue connue quand GitHub répond 500", async () => {
    const s = store();
    const before = await s.index();
    handler = () => new Response("panne", { status: 500 });
    advance(60_000);
    expect(await s.index()).toEqual(before);
  });

  it("un contenu jamais lu reste indisponible : erreur explicite plutôt que contenu inventé", async () => {
    const s = store();
    await s.index();
    handler = cut;
    advance(60_000);
    await expect(s.readBriefing("2026-12-19")).rejects.toMatchObject({ code: "unavailable", message: "GitHub est injoignable" });
  });

  it("sans aucune vue connue : StoreError « unavailable »", async () => {
    handler = cut;
    const error = await store().index().catch((e) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect(error.code).toBe("unavailable");
    handler = () => new Response("panne", { status: 502 });
    await expect(store().index()).rejects.toMatchObject({ code: "unavailable", message: "GitHub a répondu 502" });
  });

  it("reprend les lectures normales au retour du réseau", async () => {
    const s = store();
    await s.index();
    handler = cut;
    advance(60_000);
    await s.index();
    handler = repoHandler({ tree: () => jsonResponse(tree([{ path: "data/briefings/2026-12-22.json", sha: "sha-b22" }]), { headers: { etag: '"etag-3"' } }) });
    expect((await s.index()).briefings).toEqual(["2026-12-22", "2026-12-21", "2026-12-19"]);
  });
});

describe("GithubStore : écriture", () => {
  const putCall = () => calls.find((c) => c.method === "PUT") as Call;
  const putBody = () => JSON.parse(putCall().body as string) as { message: string; content: string; branch: string; sha?: string };

  it("remplace un fichier existant avec un PUT qui porte son sha (pas d'écrasement concurrent)", async () => {
    const s = store();
    await s.index();
    await s.writeBriefing("2026-12-21", '{"é":1}\n', "briefing(2026-12-21): mise à jour via test");
    expect(count("/git/trees/")).toBe(2); // l'arbre est relu juste avant d'écrire, malgré le cache
    expect(putCall().url).toBe(`${API}/contents/data/briefings/2026-12-21.json`);
    expect(putCall().headers.get("content-type")).toBe("application/json");
    const body = putBody();
    expect(body.sha).toBe("sha-b21");
    expect(body.branch).toBe("main");
    expect(body.message).toBe("briefing(2026-12-21): mise à jour via test");
    expect(Buffer.from(body.content, "base64").toString("utf8")).toBe('{"é":1}\n');
  });

  it("crée un nouveau fichier avec un PUT sans sha", async () => {
    await store().writeBriefing("2026-12-22", "{}", "publication");
    expect(putCall().url).toBe(`${API}/contents/data/briefings/2026-12-22.json`);
    expect(putBody()).not.toHaveProperty("sha");
    calls = [];
    await store().writeUpdate("2026-12-21", "101500-cccccccccc.json", "{}", "update");
    expect(putCall().url).toBe(`${API}/contents/data/updates/2026-12-21/101500-cccccccccc.json`);
    expect(putBody()).not.toHaveProperty("sha");
  });

  it("invalide l'arbre après une écriture : la lecture suivante voit le nouveau fichier", async () => {
    const s = store();
    await s.index();
    await s.writeBriefing("2026-12-22", "{}", "publication");
    handler = repoHandler({ tree: () => jsonResponse(tree([{ path: "data/briefings/2026-12-22.json", sha: "sha-b22" }])) });
    expect((await s.index()).briefings[0]).toBe("2026-12-22");
  });

  it.each([409, 422])("%i → StoreError « conflict » (une autre publication est en cours)", async (status) => {
    handler = repoHandler({ put: () => new Response("{}", { status }) });
    await expect(store().writeBriefing("2026-12-21", "{}", "m")).rejects.toMatchObject({ code: "conflict" });
  });

  it("toute autre réponse en erreur → « unavailable », jamais un succès simulé", async () => {
    handler = repoHandler({ put: () => new Response("{}", { status: 500 }) });
    await expect(store().writeBriefing("2026-12-21", "{}", "m")).rejects.toMatchObject({ code: "unavailable", message: "Écriture refusée par GitHub (500)" });
  });

  it("refuse un nom de fichier ou une date invalide avant tout appel réseau", async () => {
    const s = store();
    expect(() => s.writeBriefing("../x", "{}", "m")).toThrow(StoreError);
    expect(() => s.writeUpdate("2026-12-21", "../x.json", "{}", "m")).toThrow(StoreError);
    expect(() => s.writeUpdate("2026-12-21", "sans-extension", "{}", "m")).toThrow(StoreError);
    expect(calls).toHaveLength(0);
  });
});

describe("GithubStore : historique", () => {
  it("liste les versions à partir des commits du fichier et relit une version par son sha", async () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    handler = (call) => {
      if (call.url.includes("/commits?")) return jsonResponse([{ sha, commit: { message: "briefing(2026-12-21): publication via test\n\ndétails", committer: { date: "2026-12-21T07:00:00Z" } } }]);
      if (call.url.includes(`?ref=${sha}`)) return new Response(BRIEFING);
      return new Response("", { status: 404 });
    };
    const s = store();
    expect(await s.history("2026-12-21")).toEqual([{ version: sha, date: "2026-12-21T07:00:00Z", message: "briefing(2026-12-21): publication via test" }]);
    expect(calls[0].url).toBe(`${API}/commits?sha=main&path=${encodeURIComponent("data/briefings/2026-12-21.json")}&per_page=30`);
    expect(await s.readVersion("2026-12-21", sha)).toBe(BRIEFING);
    expect(calls[1].headers.get("accept")).toBe("application/vnd.github.raw+json");
    const before = calls.length;
    expect(await s.readVersion("2026-12-21", "main; rm -rf")).toBeNull();
    expect(await s.readVersion("2026-12-21", "../../secrets")).toBeNull();
    expect(await s.history("pas-une-date")).toEqual([]);
    expect(calls).toHaveLength(before);
  });
});

describe("getStore", () => {
  it("choisit GitHub quand le dépôt et le jeton sont configurés, sinon les fichiers locaux", () => {
    expect(getStore().kind).toBe("fs");
    process.env.DAILY_GITHUB_REPO = REPO;
    expect(getStore().kind).toBe("fs"); // dépôt sans jeton : pas de GitHub
    process.env.DAILY_GITHUB_TOKEN = TOKEN;
    const a = getStore();
    expect(a.kind).toBe("github");
    expect(getStore()).toBe(a); // même instance tant que la configuration ne change pas (cache conservé)
    process.env.DAILY_GITHUB_BRANCH = "donnees";
    expect(getStore()).not.toBe(a);
  });
});
