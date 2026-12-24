import path from "node:path";
import { expect, test } from "@playwright/test";
import { UnauthorizedError, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { findOverlaps, login } from "../e2e/helpers";

/** Parcours complet de ChatGPT avec le client MCP officiel : découverte, enregistrement, accord du propriétaire, publication, coupure. */
test("un client MCP se connecte, publie, constate l'affichage, puis perd son accès", async ({ page, baseURL }) => {
  const redirectUrl = "http://127.0.0.1:45871/callback";
  const saved: Record<string, unknown> = {};
  let asked: URL | null = null;
  const provider: OAuthClientProvider = {
    redirectUrl,
    clientMetadata: { redirect_uris: [redirectUrl], client_name: "Essai", token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] },
    state: () => "etat-1",
    clientInformation: () => saved.client as never,
    saveClientInformation: (c) => { saved.client = c; },
    tokens: () => saved.tokens as never,
    saveTokens: (t) => { saved.tokens = t; },
    redirectToAuthorization: (url) => { asked = url; },
    saveCodeVerifier: (v) => { saved.verifier = v; },
    codeVerifier: () => saved.verifier as string,
  };
  const url = new URL(`${baseURL}/mcp`);
  const first = new StreamableHTTPClientTransport(url, { authProvider: provider });
  await expect(new Client({ name: "essai", version: "1" }).connect(first)).rejects.toThrow(UnauthorizedError);
  expect(asked!.pathname).toBe("/oauth/authorize");

  // Pas encore connecté à DAILY : la connexion ramène à la demande.
  await page.goto(asked!.toString());
  await expect(page).toHaveURL(/\/login\?suite=/);
  await page.getByLabel("Mot de passe").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: /Autoriser ChatGPT/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("cet ordinateur")).toBeVisible();
  await page.setViewportSize({ width: 430, height: 932 });
  await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", "autoriser-430.png") });
  const back = page.waitForRequest((r) => r.url().startsWith(redirectUrl));
  await page.getByRole("button", { name: "Autoriser" }).click();
  const answer = new URL((await back).url()).searchParams;
  expect([answer.get("state"), answer.get("iss")]).toEqual(["etat-1", baseURL]);
  await first.finishAuth(answer.get("code")!);

  const client = new Client({ name: "essai", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(url, { authProvider: provider }));
  expect((await client.listTools()).tools).toHaveLength(8);
  const call = async (name: string, args: Record<string, unknown> = {}) => (await client.callTool({ name, arguments: args })).structuredContent as Record<string, never>;

  // Une page déjà ouverte se met à jour quand l'édition change.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const before = await page.locator("[data-daily-version]").getAttribute("data-daily-version");
  const title = "Phare fictif rallumé après dix ans";
  const done = await call("completer_edition", { note: "essai", rubriques: { news: { world: [{ id: "essai-connecteur", title, summary: "Résumé fictif.", sources: [{ name: "Source fictive", url: "https://example.org/phare" }] }] } } });
  expect(done).toMatchObject({ enregistree: true, valide: true, visible: true });
  expect(await call("verifier_visibilite")).toMatchObject({ visible: true });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(async () => { await page.evaluate(() => window.dispatchEvent(new Event("online"))); return page.locator("[data-daily-version]").getAttribute("data-daily-version"); }, { timeout: 40_000, intervals: [2000] }).not.toBe(before);
  await page.goto("/actus");
  await expect(page.getByText(title).first()).toBeVisible();

  // Mémoire : ChatGPT propose, le propriétaire confirme, ChatGPT relit la version confirmée.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/memoire");
  await page.getByRole("textbox", { name: "Information" }).fill("Collectionne des phares miniatures");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByText("Collectionne des phares miniatures")).toBeVisible();
  const idea = "Préfère les explications avec un schéma";
  expect(await call("proposer_memoire", { elements: [{ categorie: "redaction", texte: idea, raison: "A gardé deux articles illustrés" }] })).toMatchObject({ ajoutees: [idea] });
  await expect.poll(async () => (await call("lire_profil")).confirme, { timeout: 15_000 }).toEqual({ interets: ["Collectionne des phares miniatures"] });
  await page.reload();
  await page.getByRole("button", { name: "C'est vrai" }).click();
  await expect.poll(async () => (await call("lire_profil")).confirme, { timeout: 15_000 }).toMatchObject({ redaction: [idea] });
  for (const w of [390, 1440]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", `memoire-${w}.png`), fullPage: true });
    expect(await findOverlaps(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: "Copier pour ChatGPT" }).click();
  await expect(page.locator("pre")).toContainText("phares miniatures");
  await page.getByRole("button", { name: "Supprimer : Collectionne" }).click();
  await page.getByRole("button", { name: "Confirmer la suppression" }).click();
  await expect.poll(async () => JSON.stringify(await call("lire_profil")), { timeout: 15_000 }).not.toContain("phares miniatures");

  // L'administration montre l'échange, puis coupe l'accès.
  for (const [w, h] of [[430, 932], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/admin");
    const panel = page.getByRole("region", { name: "Synchronisation" });
    await expect(panel.getByText("Vue à l'écran").first()).toBeVisible();
    await expect(panel.getByText(/Dernier appel le/)).toBeVisible();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", `admin-sync-${w}.png`), fullPage: true });
    expect(await findOverlaps(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: "Vérifier l'affichage" }).click();
  await expect(page.getByText("l'édition du jour s'affiche sur le site")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Couper l'accès" }).click();
  await page.getByRole("button", { name: "Couper maintenant" }).click();
  await expect(page.getByText(/Accès coupé/)).toBeVisible();
  await expect(client.callTool({ name: "etat_daily", arguments: {} })).rejects.toThrow();
});

test("une demande étrangère à ChatGPT est refusée sans redirection", async ({ page }) => {
  await login(page);
  await page.goto("/oauth/authorize?client_id=x&redirect_uri=https%3A%2F%2Fexample.org&response_type=code");
  await expect(page.getByRole("heading", { name: "Demande refusée" })).toBeVisible();
});
