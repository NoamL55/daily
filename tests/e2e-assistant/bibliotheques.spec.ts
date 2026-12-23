import { promises as fs } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { findOverlaps, login } from "../e2e/helpers";

const device = async (browser: Browser, width: number) => {
  const page = await (await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true })).newPage();
  await login(page, 30_000);
  return page;
};
const records = async (page: Page, scope: string) => (await (await page.request.get(`/api/v1/records/${scope}`)).json()).records as Record<string, { value: unknown }>;
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", `${name}.png`), fullPage: true });

test("bibliothèque : garder, annoter, retrouver sur l'autre appareil, exporter", async ({ browser }) => {
  const pc = await device(browser, 1440);
  await pc.goto("/innovations/dars");
  await pc.getByRole("button", { name: "Garder" }).first().click();
  await expect.poll(async () => (await (await pc.request.get("/api/v1/innovations/dars/decisions")).json().catch(() => ({ decisions: [] }))).decisions?.length ?? 1).toBeGreaterThan(0);
  await pc.goto("/innovations/dars?vue=gardees");
  const open = pc.getByRole("button", { name: "Notes et suivi" }).first();
  await open.click();
  const sheet = pc.getByRole("dialog");
  await sheet.getByLabel("Ma priorité").selectOption("critical");
  await sheet.getByLabel("Tests et intégration").selectOption("testing");
  await sheet.getByLabel("Mes notes").fill("Note fictive de test");
  await expect(sheet.getByText("Enregistré sur tous tes appareils")).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => Object.values(await records(pc, "dars")).map((r) => r.value)).toEqual(expect.arrayContaining(["critical", "testing", "Note fictive de test"]));
  await sheet.getByRole("button", { name: "Historique de mes choix" }).click();
  await expect(sheet.getByText("Conservée")).toBeVisible();

  const phone = await device(browser, 430);
  await phone.goto("/innovations/dars?vue=gardees");
  await expect(phone.getByText("Note fictive de test").first()).toBeVisible();
  await expect(phone.locator("main li").getByText("Test en cours").first()).toBeVisible();
  await phone.waitForTimeout(600);
  await shot(phone, "bibliotheque-430");
  expect(await findOverlaps(phone)).toEqual([]);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  // Hors connexion sur le téléphone, autre champ sur l'ordinateur : les deux changements sont gardés.
  await phone.getByRole("button", { name: "Notes et suivi" }).first().click();
  await phone.context().setOffline(true);
  await phone.getByRole("dialog").getByLabel("Mes notes").fill("Écrite sans réseau");
  await expect(phone.getByRole("dialog").getByText("Enregistré ici, envoi dès que possible")).toBeVisible();
  await sheet.getByLabel("Tests et intégration").selectOption("test-ok");
  await expect.poll(async () => Object.values(await records(pc, "dars")).map((r) => r.value)).toContain("test-ok");
  await phone.context().setOffline(false);
  await expect.poll(async () => Object.values(await records(pc, "dars")).map((r) => r.value), { timeout: 15_000 }).toEqual(expect.arrayContaining(["critical", "test-ok", "Écrite sans réseau"]));

  await pc.goto("/innovations/dars?vue=gardees");
  await expect(pc.getByText("Écrite sans réseau").first()).toBeVisible();
  await pc.waitForTimeout(600);
  await shot(pc, "bibliotheque-1440");
  for (const [name, check] of [["Exporter en JSON", (t: string) => expect(JSON.parse(t).fiches[0].suivi).toMatchObject({ decision: "Conservée", etat: "Test réussi", notes: "Écrite sans réseau" })], ["Exporter en Markdown", (t: string) => expect(t).toContain("  > Écrite sans réseau")]] as const) {
    const wait = pc.waitForEvent("download");
    await pc.getByRole("button", { name }).click();
    check(await fs.readFile((await (await wait).path())!, "utf8"));
  }
});

test("rejeter une proposition : onglet à part, réversible", async ({ page }) => {
  await login(page);
  await page.goto("/innovations/dernier-soleil");
  await page.getByRole("button", { name: "Rejeter" }).first().click();
  await expect.poll(async () => page.getByRole("button", { name: "Annuler" }).count()).toBeGreaterThan(0);
  await page.goto("/innovations/dernier-soleil?vue=rejetees");
  await page.getByRole("button", { name: "Ne plus rejeter" }).click();
  await expect(page.getByText("Aucune fiche rejetée")).toBeVisible();
});

test("favoris : anciens repris, ajoutés et retirés sur tous les appareils", async ({ browser }) => {
  const pc = await browser.newPage();
  await pc.addInitScript(() => localStorage.getItem("daily.favorites.v1") ?? localStorage.setItem("daily.favorites.v1", JSON.stringify([{ id: "ancien", date: "2026-01-02", title: "Favori d'avant", section: "Actus", href: "/article/2026-01-02/ancien", savedAt: "2026-01-02T08:00:00.000Z" }])));
  await login(pc);
  await pc.goto("/actus");
  await pc.getByRole("button", { name: "Ajouter aux favoris" }).filter({ visible: true }).first().click();
  await expect.poll(async () => Object.values(await records(pc, "favorites")).filter((r) => r.value).length).toBe(2);
  const phone = await device(browser, 430);
  await phone.goto("/favoris");
  await expect(phone.getByText("Favori d'avant")).toBeVisible();
  await expect(phone.locator("main").getByText("[DÉMO]").first()).toBeVisible();
  await phone.getByRole("button", { name: /Retirer/ }).first().click();
  await expect.poll(async () => Object.values(await records(pc, "favorites")).filter((r) => r.value).length).toBe(1);
  await pc.goto("/favoris");
  await expect(pc.getByText("Enregistré sur tous tes appareils")).toBeVisible();
  await expect(pc.getByRole("button", { name: /Retirer/ })).toHaveCount(1);
});

test("mes appareils : ajoutés en privé, comparés aux fiches", async ({ page, playwright, baseURL }) => {
  await login(page);
  await page.goto("/reglages");
  const card = page.getByRole("region", { name: "Mes appareils" });
  await card.getByRole("button", { name: "Ajouter un appareil" }).click();
  await card.getByLabel("Nom").fill("Tour fictive");
  await card.getByLabel("Mémoire graphique (Go)").fill("8");
  await expect.poll(async () => Object.values(await records(page, "materiel")).map((r) => r.value)).toEqual([expect.objectContaining({ label: "Tour fictive", vramGb: 8 })]);
  await page.setViewportSize({ width: 430, height: 932 });
  await page.waitForTimeout(400);
  expect(await findOverlaps(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await card.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", "appareils-430.png") });
  await page.goto("/innovations/dars");
  await expect(page.getByText("Tour fictive").first()).toBeVisible();
  const visitor = await playwright.request.newContext({ baseURL });
  expect((await visitor.get("/api/v1/records/materiel")).status()).toBe(401);
});
