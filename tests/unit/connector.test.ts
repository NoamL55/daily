import { PGlite } from "@electric-sql/pglite";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as githubSignal } from "@/app/api/webhooks/github/route";
import { GET as resourceMeta } from "@/app/.well-known/oauth-protected-resource/[[...path]]/route";
import { POST as mcp, GET as mcpGet } from "@/app/mcp/route";
import { POST as register } from "@/app/oauth/register/route";
import { loadBriefing } from "@/lib/briefings";
import { setDatabase } from "@/lib/db/client";
import { redirectAllowed } from "@/lib/oauth/clients";
import { checkAuthorize, exchange, issueCode, returnUrl, connections, revokeAll, serverMetadata, verifyAccess, type AuthorizeRequest, type Scope } from "@/lib/oauth/server";
import { recentPublications } from "@/lib/publication-log";
import { publicOrigin } from "@/lib/public-origin";
import { shownVersion } from "@/lib/visibility";
import { memoryKey } from "@/lib/memory";
import { writeRecords } from "@/lib/records-store";
import { todayParis } from "@/lib/time";
import { article, useTempData as tempData } from "./_helpers";

const ORIGIN = "https://daily.example";
const CALLBACK = "https://chatgpt.com/connector_platform_oauth_redirect";
const CLIENT = "https://chatgpt.com/oauth/client.json";
let pg: PGlite;
let data: ReturnType<typeof tempData>;
beforeAll(async () => {
  process.env.DAILY_SESSION_SECRET = randomBytes(48).toString("hex");
  process.env.DAILY_PUBLIC_URL = ORIGIN;
  pg = new PGlite();
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
});
afterAll(async () => {
  setDatabase(null);
  delete process.env.DAILY_PUBLIC_URL;
  data.cleanup();
  await pg.close();
});
beforeEach(async () => {
  data?.cleanup();
  data = tempData();
  await revokeAll();
  await pg.exec("DELETE FROM oauth_grants; DELETE FROM edition_files; DELETE FROM publication_events; DELETE FROM writer_leases; DELETE FROM user_records; DELETE FROM user_record_log");
  await new Promise((r) => setTimeout(r, 0));
});

const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const ask = (o: Record<string, string> = {}) => checkAuthorize({ client_id: CLIENT, redirect_uri: CALLBACK, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", state: "s1", resource: `${ORIGIN}/mcp`, ...o }, ORIGIN);
const request = async (o: Record<string, string> = {}): Promise<AuthorizeRequest> => { const r = await ask(o); if (!r.ok) throw new Error(r.error); return r.request; };
const swap = (code: string, o: Record<string, string> = {}, now?: Date) => exchange({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: CALLBACK, client_id: CLIENT, resource: `${ORIGIN}/mcp`, ...o }, ORIGIN, now);
const renew = (refresh_token: string, now?: Date) => exchange({ grant_type: "refresh_token", refresh_token, client_id: CLIENT }, ORIGIN, now);
const tokens = async (scope?: string) => { const r = await swap(await issueCode(await request(scope ? { scope } : {}))); if (!r.ok) throw new Error(r.error); return r.body; };
const DESKTOP = { client_id: "https://chatgpt.com/oauth/codex/client.json", redirect_uri: "http://127.0.0.1:53121/callback" };
const desktopTokens = async (scope?: string) => { const r = await swap(await issueCode(await request({ ...DESKTOP, ...(scope ? { scope } : {}) })), DESKTOP); if (!r.ok) throw new Error(r.error); return r.body; };
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000);

describe("autorisation du connecteur", () => {
  it("n'accepte que les adresses de rappel de ChatGPT", async () => {
    expect([CALLBACK, "https://chatgpt.com/connector/oauth/abc_1"].every(redirectAllowed)).toBe(true);
    for (const bad of ["https://evil.example/x", "https://chatgpt.com.evil.example/connector/oauth/a", "https://chatgpt.com/connector/oauth/a/../../x", "http://chatgpt.com/connector_platform_oauth_redirect", "http://localhost:3000/retour", "http://127.0.0.1/callback", "http://127.0.0.1:80@evil.example/callback", "http://127.0.0.1.evil.example:80/callback", "https://127.0.0.1:99/callback", "http://192.168.1.2:99/callback", "http://127.0.0.1:99/callback/a/b", `${CALLBACK}?x=1`, "javascript:alert(1)"]) expect(redirectAllowed(bad), bad).toBe(false);
    expect((await ask({ redirect_uri: "https://evil.example" })).ok).toBe(false);
    expect((await ask({ client_id: "https://evil.example/client.json" })).ok).toBe(false);
    expect((await ask({ code_challenge_method: "plain" })).ok).toBe(false);
    expect((await ask({ resource: "https://autre.example/mcp" })).ok).toBe(false);
    expect((await ask()).ok).toBe(true);
  });

  it("application de bureau : seulement vers cet ordinateur, jamais avec la fiche du site", async () => {
    const DESKTOP = "https://chatgpt.com/oauth/codex/client.json";
    const local = "http://127.0.0.1:53121/callback";
    expect((await ask({ client_id: DESKTOP, redirect_uri: local })).ok).toBe(true);
    expect((await ask({ client_id: "https://chatgpt.com/oauth/codex/AbCdEf123456/client.json", redirect_uri: `${local}/AbCdEf123456` })).ok).toBe(true);
    expect((await ask({ client_id: DESKTOP })).ok).toBe(false);
    expect((await ask({ redirect_uri: local })).ok).toBe(false);
    const r = await swap(await issueCode(await request({ client_id: DESKTOP, redirect_uri: local })), { client_id: DESKTOP, redirect_uri: local });
    expect(r.ok && (await verifyAccess(r.body.access_token))?.scopes).toContain("briefing:publish");
  });

  it("enregistrement dynamique : identifiant signé, limité à ses adresses", async () => {
    const post = (uris: unknown) => register(new Request(`${ORIGIN}/oauth/register`, { method: "POST", body: JSON.stringify({ redirect_uris: uris }) }));
    expect((await post(["https://evil.example"])).status).toBe(400);
    const res = await post(["https://chatgpt.com/connector/oauth/abc"]);
    const { client_id } = await res.json();
    expect(res.status).toBe(201);
    expect((await ask({ client_id, redirect_uri: "https://chatgpt.com/connector/oauth/abc" })).ok).toBe(true);
    expect((await ask({ client_id })).ok).toBe(false);
    expect((await ask({ client_id: `${client_id}x`, redirect_uri: "https://chatgpt.com/connector/oauth/abc" })).ok).toBe(false);
  });

  it("la réponse porte state et iss, même en cas de refus", async () => {
    const url = new URL(returnUrl(await request(), ORIGIN, { error: "access_denied" }));
    expect([url.origin + url.pathname, url.searchParams.get("state"), url.searchParams.get("iss"), url.searchParams.get("error")]).toEqual([CALLBACK, "s1", serverMetadata(ORIGIN).issuer, "access_denied"]);
  });

  it("un code sert une fois ; rejoué, il coupe l'accès", async () => {
    const code = await issueCode(await request());
    const first = await swap(code);
    expect(first.ok && (await verifyAccess(first.body.access_token))?.scopes).toEqual(["briefing:read", "briefing:publish", "profile:read", "profile:suggest"]);
    expect((await swap(code)).ok).toBe(false);
    expect(first.ok && (await verifyAccess(first.body.access_token))).toBeNull();
  });

  it("refuse un mauvais vérificateur, une autre adresse, un code expiré", async () => {
    expect((await swap(await issueCode(await request()), { code_verifier: "faux".repeat(12) })).ok).toBe(false);
    expect((await swap(await issueCode(await request()), { redirect_uri: "https://chatgpt.com/connector/oauth/z" })).ok).toBe(false);
    expect((await swap(await issueCode(await request()), {}, inMinutes(6))).ok).toBe(false);
  });

  it("aucun jeton ni code en clair dans la base", async () => {
    const code = await issueCode(await request());
    const r = await swap(code);
    const dump = JSON.stringify([(await pg.query("SELECT * FROM oauth_codes")).rows, (await pg.query("SELECT * FROM oauth_tokens")).rows]);
    for (const secret of [code, r.ok ? r.body.access_token : "", r.ok ? r.body.refresh_token : ""]) expect(secret && dump.includes(secret)).toBe(false);
  });

  it("renouvellement : une réponse perdue ne coupe pas la tâche du lendemain", async () => {
    const t = await tokens();
    expect(await verifyAccess(t.access_token, inMinutes(61))).toBeNull();
    expect((await renew(t.refresh_token)).ok).toBe(true); // réponse jamais reçue par ChatGPT
    const next = await renew(t.refresh_token, inMinutes(24 * 60));
    expect(next.ok).toBe(true);
    // Le remplaçant sert : l'ancien est retiré, puis, rejoué bien plus tard, coupe tout.
    expect(next.ok && (await verifyAccess(next.body.access_token, inMinutes(24 * 60 + 1)))).toBeTruthy();
    expect((await renew(t.refresh_token, inMinutes(24 * 60 + 5))).ok).toBe(true);
    expect((await renew(t.refresh_token, inMinutes(24 * 60 + 30))).ok).toBe(false);
    expect(next.ok && (await renew(next.body.refresh_token, inMinutes(24 * 60 + 31))).ok).toBe(false);
  });

  it("une utilisation quotidienne pendant 200 jours ne demande jamais de reconnexion", async () => {
    let t = await tokens();
    for (let day = 1; day <= 200; day++) {
      const now = inMinutes(day * 24 * 60);
      const r = await renew(t.refresh_token, now);
      if (!r.ok) throw new Error(`coupé au jour ${day}`);
      t = r.body;
      expect(await verifyAccess(t.access_token, now)).toBeTruthy();
    }
  });

  it("une nouvelle connexion remplace l'ancienne ; couper l'accès est immédiat", async () => {
    const [a, b] = [await tokens(), await tokens()];
    expect(await verifyAccess(a.access_token)).toBeNull();
    expect(await verifyAccess(b.access_token)).toBeTruthy();
    await revokeAll();
    expect(await verifyAccess(b.access_token)).toBeNull();
    expect((await renew(b.refresh_token)).ok).toBe(false);
  });

  it("brancher le cloud ne coupe pas l'ordinateur, et chacun se coupe à part", async () => {
    const bureau = await desktopTokens();
    const cloud = await tokens();
    expect((await verifyAccess(bureau.access_token))?.kind).toBe("bureau");
    expect((await verifyAccess(cloud.access_token))?.kind).toBe("cloud");
    expect((await connections()).map((c) => c.kind)).toEqual(["cloud", "bureau"]);
    expect(await revokeAll("cloud")).toBe(1);
    expect(await verifyAccess(cloud.access_token)).toBeNull();
    expect(await verifyAccess(bureau.access_token)).toBeTruthy();
  });

  it("adresse publique fixe, jamais tirée de l'en-tête Host", async () => {
    expect(publicOrigin(new Request("https://x", { headers: { host: "evil.example" } }))).toBe(ORIGIN);
    const at = (path: string[]) => resourceMeta(new Request(ORIGIN), { params: Promise.resolve({ path }) });
    expect((await (await at(["mcp"])).json()).resource).toBe(`${ORIGIN}/mcp`);
    expect((await at(["autre"])).status).toBe(404);
  });
});

describe("outils du connecteur", () => {
  let id = 0;
  const call = (token: string | null, method: string, params: unknown = {}) =>
    mcp(new Request(`${ORIGIN}/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) }));
  const tool = async (token: string, name: string, args: unknown = {}) => (await (await call(token, "tools/call", { name, arguments: args })).json()).result;
  /** Page d'accueil simulée : montre ce que `page` renvoie. */
  const serve = (page: () => Promise<string>) => vi.stubGlobal("fetch", vi.fn(async () => new Response(await page(), { status: 200 })));
  const realPage = async () => { const r = await loadBriefing(todayParis()); return r?.ok ? `<div class="x" data-daily-edition="${todayParis()}" data-daily-version="${r.value.fingerprint}">` : "<div>"; };
  beforeEach(() => serve(realPage));
  afterAll(() => vi.unstubAllGlobals());

  it("sans accès : 401 et l'adresse où s'autoriser", async () => {
    for (const token of [null, "x".repeat(43)]) {
      const res = await call(token, "initialize");
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toContain(`resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`);
    }
    expect((await mcpGet(new Request(`${ORIGIN}/mcp`, { headers: { Authorization: `Bearer ${(await tokens()).access_token}` } }))).status).toBe(405);
  });

  it("annonce ses outils avec leurs effets réels", async () => {
    const { access_token } = await tokens();
    const { tools } = (await (await call(access_token, "tools/list")).json()).result as { tools: Array<{ name: string; annotations: { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean } }> };
    expect(tools.map((t) => [t.name, t.annotations.readOnlyHint])).toEqual([["etat_daily", true], ["modele_edition", true], ["valider_edition", true], ["publier_edition", false], ["completer_edition", false], ["verifier_visibilite", true], ["lire_profil", true], ["proposer_memoire", false]]);
    // Un accès accordé avant la mémoire garde exactement les mêmes outils.
    const old = await tokens("briefing:read briefing:publish");
    const before = (await (await call(old.access_token, "tools/list")).json()).result.tools as Array<{ name: string }>;
    expect(before.map((t) => t.name)).toEqual(["etat_daily", "modele_edition", "valider_edition", "publier_edition", "completer_edition", "verifier_visibilite"]);
  });

  it("deux tâches en même temps : une seule écrit, l'autre est prévenue", async () => {
    const [bureau, cloud] = [(await desktopTokens()).access_token, (await tokens()).access_token];
    const both = await Promise.all([bureau, cloud].map((t) => tool(t, "publier_edition", { edition: { greeting: "Bonjour" } })));
    expect(both.map((r) => r.structuredContent.enregistree).sort()).toEqual([false, true]);
    const [winner, loser] = both[0].structuredContent.enregistree ? [bureau, cloud] : [cloud, bureau];
    expect((await tool(loser, "completer_edition", { rubriques: { news: { world: [article("double")] } } })).structuredContent.erreur).toMatch(/Une autre rédaction est en cours/);
    expect((await tool(loser, "etat_daily")).structuredContent.redactionEnCours).toBeTruthy();
    expect((await tool(winner, "etat_daily")).structuredContent.redactionEnCours).toBeNull();
    // Le verrou tombe seul après un silence.
    await pg.exec("UPDATE writer_leases SET until = now() - interval '1 minute'");
    expect((await tool(loser, "completer_edition", { rubriques: { news: { world: [article("suite")] } } })).structuredContent.enregistree).toBe(true);
  });

  it("seulement_si_vide : remplit une fois, même demandé deux fois en même temps", async () => {
    const { access_token: t } = await tokens();
    await tool(t, "publier_edition", { edition: { greeting: "Bonjour" } });
    const send = (id: string) => tool(t, "completer_edition", { seulement_si_vide: true, rubriques: { news: { world: [article(id)] } } });
    await Promise.all([send("un"), send("deux")]);
    const again = (await send("trois")).structuredContent;
    expect(again).toMatchObject({ modifiee: false, dejaRemplies: ["news.world"] });
    const now = await loadBriefing(todayParis());
    expect(now?.ok && now.value.briefing.news.world).toHaveLength(1);
    // Une rubrique vide à côté d'une pleine : seule la vide est écrite.
    const mixed = (await tool(t, "completer_edition", { seulement_si_vide: true, rubriques: { news: { world: [article("quatre")], france: [article("cinq")] } } })).structuredContent;
    expect(mixed).toMatchObject({ enregistree: true, dejaRemplies: ["news.world"], rubriques: { news: 2 } });
  });

  it("mémoire : ChatGPT lit ce qui est confirmé, propose sans confirmer, et un refus est définitif", async () => {
    const { access_token: t } = await tokens();
    const at = () => new Date().toISOString();
    await writeRecords("memoire", [{ key: "goût-1".normalize("NFD").replace(/[^a-z0-9-]/g, ""), value: { category: "interets", text: "Aime l'astronomie fictive", status: "confirme", source: "moi" }, at: at() }]);
    const element = { categorie: "sport", texte: "Suit une équipe imaginaire", raison: "A gardé trois articles dessus" };
    const first = (await tool(t, "proposer_memoire", { elements: [element, { ...element, texte: "mot de passe: Azerty123456!" }] })).structuredContent;
    expect(first.ajoutees).toEqual([element.texte]);
    const profile = (await tool(t, "lire_profil")).structuredContent;
    expect(profile.confirme).toEqual({ interets: ["Aime l'astronomie fictive"] });
    expect(profile.aConfirmer).toEqual({ sport: [element.texte] });
    await writeRecords("memoire", [{ key: memoryKey("sport", element.texte), value: null, at: at() }]);
    const second = (await tool(t, "proposer_memoire", { elements: [{ ...element, texte: "suit une ÉQUIPE imaginaire." }] })).structuredContent;
    expect([second.ajoutees, second.ignorees[0].raison]).toEqual([[], "déjà refusée par le propriétaire"]);
    // Supprimé pour de bon : le texte n'est plus nulle part en base.
    expect(JSON.stringify([(await pg.query("SELECT * FROM user_records")).rows, (await pg.query("SELECT * FROM user_record_log")).rows])).not.toContain("imaginaire");
  });

  it("la mémoire exige son propre droit", async () => {
    const { access_token: t } = await tokens("briefing:read briefing:publish");
    const res = await (await call(t, "tools/call", { name: "lire_profil", arguments: {} })).json();
    expect(JSON.stringify(res)).toMatch(/not found/i);
  });

  it("matin complet : édition, rubrique, contrôle", async () => {
    const { access_token: t } = await tokens();
    expect((await tool(t, "etat_daily")).structuredContent.edition.enregistree).toBe(false);
    expect((await tool(t, "completer_edition", { rubriques: { news: { world: [article("a")] } } })).structuredContent.erreurs[0]).toMatch(/publier_edition/);
    const first = (await tool(t, "publier_edition", { edition: { greeting: "Bonjour" } })).structuredContent;
    expect(first).toMatchObject({ enregistree: true, valide: true, visible: true, date: todayParis(), operation: "créée" });
    // Renvoyée telle quelle, par une nouvelle tentative de ChatGPT : aucune version de plus.
    expect((await tool(t, "publier_edition", { edition: JSON.stringify({ greeting: "Bonjour" }) })).structuredContent.operation).toMatch(/identique/);
    expect((await pg.query("SELECT 1 FROM edition_files")).rows).toHaveLength(1);
    const more = (await tool(t, "completer_edition", { rubriques: { news: { world: [article("a")] } }, note: "monde" })).structuredContent;
    expect(more).toMatchObject({ enregistree: true, visible: true, rubriques: { news: 1 } });
    expect((await tool(t, "verifier_visibilite")).structuredContent.visible).toBe(true);
    expect((await recentPublications()).map((e) => [e.channel, e.ok, e.visible])).toContainEqual(["cloud", true, true]);
  });

  it("enregistrée mais pas à l'écran : la réponse ne dit jamais visible", { timeout: 20_000 }, async () => {
    serve(async () => `<div data-daily-edition="${todayParis()}" data-daily-version="${"0".repeat(16)}">`);
    const { access_token: t } = await tokens();
    const r = (await tool(t, "publier_edition", { edition: { greeting: "Bonjour" } })).structuredContent;
    expect([r.enregistree, r.valide, r.visible]).toEqual([true, true, false]);
    expect(r.controle.raison).toMatch(/autre version/);
    expect((await recentPublications(1))[0]).toMatchObject({ ok: true, visible: false });
  });

  it("contenu refusé : rien n'est enregistré et les erreurs sont listées ; le mode partiel écarte le mauvais élément", async () => {
    const { access_token: t } = await tokens();
    const edition = { greeting: "Bonjour", news: { world: [article("bon"), article("mauvais", { title: "Sans source", sources: [] })] } };
    const r = await tool(t, "publier_edition", { edition });
    expect([r.isError, r.structuredContent.enregistree, r.structuredContent.erreurs.length > 0]).toEqual([true, false, true]);
    expect((await pg.query("SELECT 1 FROM edition_files")).rows).toHaveLength(0);
    const partial = (await tool(t, "publier_edition", { edition, accepter_partiel: true })).structuredContent;
    expect([partial.visible, partial.rubriques.news, partial.elementsEcartes.length]).toEqual([true, 1, 1]);
    expect((await tool(t, "valider_edition", { edition })).structuredContent.valide).toBe(false);
  });

  it("un accès en lecture seule ne publie pas", async () => {
    const { access_token: t } = await tokens("briefing:read" satisfies Scope);
    expect((await tool(t, "publier_edition", { edition: { greeting: "Bonjour" } })).isError).toBe(true);
    expect(await loadBriefing(todayParis())).toBeNull();
  });

  it("lit la version affichée dans une page", () => {
    expect(shownVersion('<div class="a" data-daily-edition="2026-12-24" data-daily-version="0123456789abcdef">')).toEqual({ date: "2026-12-24", version: "0123456789abcdef" });
    expect(shownVersion("<div>")).toBeNull();
  });
});

describe("signal de GitHub", () => {
  const send = (body: string, signature: string, event = "push") => githubSignal(new Request(`${ORIGIN}/api/webhooks/github`, { method: "POST", headers: { "x-github-event": event, "x-hub-signature-256": signature }, body }));
  const sign = (body: string, key: string) => `sha256=${createHmac("sha256", key).update(body).digest("hex")}`;
  it("exige la bonne signature et ignore les écritures de DAILY", async () => {
    const key = randomBytes(32).toString("hex");
    const push = (added: string[]) => JSON.stringify({ ref: "refs/heads/main", repository: { full_name: "a/b" }, commits: [{ added }] });
    const body = push(["data/etat-publication.json"]);
    delete process.env.DAILY_GITHUB_SIGNAL_SECRET;
    expect((await send(body, sign(body, key))).status).toBe(401);
    process.env.DAILY_GITHUB_SIGNAL_SECRET = key;
    process.env.DAILY_GITHUB_REPO = "a/b";
    try {
      expect((await send(body, sign(body, "autre"))).status).toBe(401);
      expect((await send("{}", sign("{}", key), "ping")).status).toBe(200);
      expect(await (await send(body, sign(body, key))).json()).toMatchObject({ ignore: true });
    } finally {
      delete process.env.DAILY_GITHUB_SIGNAL_SECRET;
      delete process.env.DAILY_GITHUB_REPO;
    }
  });
});
