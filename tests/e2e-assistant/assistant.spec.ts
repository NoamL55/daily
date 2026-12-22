import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { findOverlaps, login } from "../e2e/helpers";

async function checkLayout(page: Page, url: string, name: string) {
  for (const [w, h] of [[430, 932], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(url);
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", `${name}-${w}.png`), fullPage: true });
    expect(await findOverlaps(page), `${url} en ${w}`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${url} déborde en ${w}`).toBeLessThanOrEqual(0);
  }
}

test.beforeEach(async ({ page }) => login(page));

test("la voix lit réellement le briefing et suit le texte", async ({ page }) => {
  await page.goto("/ecouter");
  const waiting = page.waitForResponse((r) => /voice\/audio\?cle=[0-9a-f]+$/.test(r.url()) && r.status() < 300);
  await page.getByRole("button", { name: "Lecture", exact: true }).click();
  const res = await waiting;
  expect(res.headers()["content-type"]).toBe("audio/mpeg");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible({ timeout: 40_000 });
  await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.currentTime), { timeout: 20_000 }).toBeGreaterThan(1);
  const duration = await page.locator("audio").evaluate((a: HTMLAudioElement) => a.duration);
  expect(duration).toBeGreaterThan(2);
  await expect(page.locator("ol[aria-label='Texte lu'] [aria-current=true]")).toHaveCount(1);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Lecture", exact: true })).toBeVisible();
  // Lecture partielle, exigée par Safari ; une clé inconnue est refusée.
  const part = await page.request.get(res.url(), { headers: { Range: "bytes=0-1" } });
  expect([part.status(), (await part.body()).length]).toEqual([206, 2]);
  expect((await page.request.get(`/api/v1/voice/audio?cle=${"0".repeat(40)}`)).status()).toBe(404);
  await checkLayout(page, "/ecouter", "ecouter");
});

test("le son est privé", async ({ playwright, baseURL }) => {
  const visitor = await playwright.request.newContext({ baseURL });
  expect((await visitor.get(`/api/v1/voice/audio?cle=${"0".repeat(40)}`)).status()).toBe(401);
  expect((await visitor.put("/api/v1/school/notes", { data: {} })).status()).toBe(401);
  expect((await visitor.put("/api/v1/home-layout", { data: {} })).status()).toBe(401);
  await visitor.dispose();
});

test("résumé de cours : deux séances réunies, dictée, relecture et recherche", async ({ page }) => {
  await page.addInitScript(() => {
    class Fake {
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() { setTimeout(() => this.onresult?.({ results: [{ isFinal: true, 0: { transcript: "on a vu le trunk" } }] }), 100); }
      stop() { this.onend?.(); }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Fake, webkitSpeechRecognition: Fake });
  });
  await page.goto("/ecole?vue=resumes&cours=c1");
  await expect(page.getByRole("button", { name: /Réseaux fictifs/ })).toHaveCount(1);
  await page.getByLabel("Titre").fill("VLAN");
  await page.getByLabel("Ce que tu as vu").fill("Les VLAN.");
  await page.getByRole("button", { name: "Dicter" }).click();
  await expect(page.getByLabel("Ce que tu as vu")).toHaveValue("Les VLAN. on a vu le trunk");
  await page.getByRole("button", { name: "Arrêter la dictée" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("1 écrit", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /VLAN/ })).toBeVisible();
  await page.goto("/recherche?q=trunk");
  await expect(page.getByRole("link", { name: /VLAN/ })).toBeVisible();
  await checkLayout(page, "/ecole?vue=resumes&cours=c1", "resumes");
});

test("l'historique montre l'ancienne et la nouvelle salle", async ({ page }) => {
  await page.goto("/ecole?vue=changements");
  await expect(page.locator("main")).toContainText("A1");
  await expect(page.locator("main")).toContainText("B2");
  await checkLayout(page, "/ecole?vue=changements", "changements");
});

test("l'accueil se réorganise, masque un bloc et revient à l'origine", async ({ page }) => {
  await page.goto("/reglages#accueil");
  await page.getByRole("button", { name: "Afficher Mails importants" }).click();
  await page.getByRole("button", { name: "Monter Planning" }).click();
  await page.getByRole("group", { name: "Taille de Planning" }).getByRole("button", { name: "Grand" }).click();
  await expect(page.getByText("Enregistré.", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Mails importants" })).toHaveCount(0);
  await checkLayout(page, "/", "accueil-perso");
  await checkLayout(page, "/reglages", "reglages-accueil");
  await page.getByRole("button", { name: "Mise en page d'origine" }).click();
  await expect(page.getByText("Mise en page d'origine rétablie.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Mails importants" })).toBeVisible();
});

test("le dépôt d'un projet se règle, un nom invalide est refusé", async ({ page }) => {
  await page.goto("/innovations/dars");
  await page.waitForLoadState("networkidle");
  const field = page.getByLabel("Dépôt GitHub, propriétaire/dépôt");
  await expect(field).toHaveCount(1);
  await field.fill("pas un dépôt");
  await page.getByRole("button", { name: "Suivre", exact: true }).click();
  await expect(page.getByText(/Format attendu/)).toBeVisible();
  await field.fill("exemple/projet");
  await page.getByRole("button", { name: "Suivre", exact: true }).click();
  await expect(page.getByText("Dépôt non lisible")).toBeVisible();
  await checkLayout(page, "/innovations/dars", "depot");
});
