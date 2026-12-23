import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { findOverlaps, login } from "../e2e/helpers";

const look = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("daily.appearance.v1")!));
const backdrop = (page: Page) => page.locator(".wallpaper").evaluate((el) => getComputedStyle(el).backgroundImage);
const shared = (page: Page) => page.evaluate(async () => (await fetch("/api/v1/appearance")).json());
const device = async (browser: Browser, width: number, options: object = {}) => {
  const page = await (await browser.newContext({ viewport: { width, height: 900 }, ...options })).newPage();
  // Premier test de la suite : la base temporaire est ouverte à ce moment-là.
  await login(page, 30_000);
  await page.goto("/reglages");
  await expect(page.getByText("Commune à tous tes appareils connectés.")).toBeVisible();
  return page;
};

test("apparence : deux appareils, hors ligne, photo sur demande, arrêt du partage", async ({ browser, playwright, baseURL }) => {
  const pc = await device(browser, 1440);
  await pc.getByRole("button", { name: "Océan", exact: true }).click();
  await expect.poll(async () => (await shared(pc)).appearance?.wall).toBe("ocean");

  // Un nouvel appareil prend l'apparence tout seul.
  const phone = await device(browser, 430);
  await expect(phone.locator("html")).toHaveAttribute("data-wall", "ocean");

  // Changements croisés, dont un sans réseau : les deux sont gardés.
  await phone.context().setOffline(true);
  await phone.getByLabel("Arrondi", { exact: true }).fill("12");
  await expect(phone.getByText(/Pas de réseau/)).toBeVisible();
  await pc.getByRole("button", { name: "Couleur #e8b84a" }).first().click();
  await expect.poll(async () => (await shared(pc)).appearance.accent).toBe("#e8b84a");
  await phone.context().setOffline(false);
  await expect.poll(() => look(phone), { timeout: 15_000 }).toMatchObject({ radius: 12, accent: "#e8b84a", wall: "ocean" });
  await expect.poll(async () => (await shared(phone)).appearance.radius).toBe(12);
  await pc.reload();
  await expect.poll(() => look(pc)).toMatchObject({ radius: 12, accent: "#e8b84a" });

  // Photo importée : rien ne part tant que le réglage est coupé.
  const png = await pc.screenshot({ clip: { x: 0, y: 0, width: 200, height: 150 } });
  await pc.locator('input[type="file"][accept="image/*"]').first().setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });
  const toggle = pc.getByRole("switch", { name: /Ma photo sur tous mes appareils/ });
  await expect(toggle).not.toBeChecked();
  await pc.waitForTimeout(3000);
  expect(await shared(pc)).toMatchObject({ photo: null, appearance: { wall: "ocean" } });

  await toggle.setChecked(true, { force: true });
  await expect.poll(async () => (await shared(pc)).appearance.wall, { timeout: 15_000 }).toBe("custom");
  await phone.reload();
  await expect.poll(() => backdrop(phone), { timeout: 15_000 }).toMatch(/^url\("?blob:/);
  for (const page of [pc, phone]) {
    await page.getByRole("switch", { name: /Ma photo sur tous/ }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", `apparence-sync-${page.viewportSize()!.width}.png`) });
    expect(await findOverlaps(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }

  // Arrêt : effacée du serveur et de l'autre appareil, gardée ici.
  // L'interrupteur ne s'éteint qu'une fois l'effacement confirmé par le serveur.
  await toggle.click({ force: true });
  await expect(toggle).not.toBeChecked();
  await expect.poll(async () => (await shared(pc)).photo).toBeNull();
  await phone.reload();
  await expect(phone.getByRole("button", { name: "Ma photo" })).toHaveCount(0);
  expect(await backdrop(pc)).toMatch(/^url\("?blob:/);

  // De nouveau partagée : l'autre appareil la reprend.
  await toggle.setChecked(true, { force: true });
  await expect.poll(async () => (await shared(pc)).photo).not.toBeNull();
  await phone.reload();
  await expect.poll(() => backdrop(phone), { timeout: 15_000 }).toMatch(/^url\("?blob:/);

  // Appareil déjà personnalisé avant la synchronisation : son apparence peut être reprise.
  const old = await (await browser.newContext({ viewport: { width: 1024, height: 900 } })).newPage();
  await old.addInitScript(() => { if (!localStorage.getItem("daily.appearance.v1")) localStorage.setItem("daily.appearance.v1", JSON.stringify({ wall: "parc", theme: "parc", accent: "#e5324b" })); });
  await login(old);
  await old.goto("/reglages");
  await expect(old.locator("html")).toHaveAttribute("data-wall", "custom");
  await old.getByRole("button", { name: /Reprendre l'apparence/ }).click();
  await expect(old.locator("html")).toHaveAttribute("data-wall", "parc");
  await expect.poll(async () => (await shared(old)).appearance.wall).toBe("parc");
  await expect(old.getByRole("button", { name: /Reprendre l'apparence/ })).toHaveCount(0);

  const visitor = await playwright.request.newContext({ baseURL });
  for (const url of ["/api/v1/appearance", "/api/v1/appearance/photo"]) {
    expect((await visitor.get(url)).status()).toBe(401);
    expect((await visitor.put(url, { data: {} })).status()).toBe(401);
  }
  expect((await visitor.delete("/api/v1/appearance/photo")).status()).toBe(401);
  await visitor.dispose();
  for (const page of [pc, phone, old]) await page.context().close();
});
