import path from "node:path";
import { expect, test } from "@playwright/test";
import { findOverlaps, login } from "../e2e/helpers";

test.use({ viewport: { width: 430, height: 932 } });

test("sans réseau : briefing, article, agenda et tâches jamais ouverts restent lisibles, puis la déconnexion efface tout", async ({ page, context }) => {
  await login(page);
  const kept = () => page.evaluate(async () => (await (await caches.open("daily-pages-v1")).keys()).map((r) => new URL(r.url).pathname));
  // Rien d'autre que l'accueil n'est ouvert : le reste doit être gardé d'avance.
  await expect.poll(kept, { timeout: 60_000 }).toContain("/taches");
  const article = (await kept()).find((p) => p.startsWith("/article/"))!;
  expect(article).toBeTruthy();

  await context.setOffline(true);
  await page.goto("/");
  await expect(page.getByText(/Hors connexion, données du/)).toBeVisible();
  await expect(page.locator("main h1")).toContainText("matinée de test");

  // Navigation dans l'app, comme au doigt.
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Agenda" }).click();
  await expect(page).toHaveURL(/\/agenda/);
  await expect(page.locator("main h1")).toHaveText("Agenda");
  // React peut garder un court instant l'ancienne page masquée à côté de la nouvelle.
  await expect(page.locator("main").filter({ visible: true }).last()).toContainText("Réseaux fictifs");
  await expect(page.getByText(/Hors connexion, données du/)).toBeVisible();
  await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", "hors-connexion-430.png") });
  expect(await findOverlaps(page)).toEqual([]);

  await page.goto("/taches");
  await expect(page.locator("main h1")).toHaveText("Tâches");
  // Les scripts de la page sont là aussi : elle réagit.
  await page.getByRole("button", { name: "Plus", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Toutes les rubriques" })).toBeVisible();
  await page.goto(article);
  await expect(page.locator("main h1")).toBeVisible();
  await page.goto("/meteo");
  await expect(page.getByText("Cette page n'est pas gardée")).toBeVisible();

  // Le réseau revient : la vraie page remplace la copie toute seule.
  await page.goto("/agenda");
  await context.setOffline(false);
  await expect(page.getByText(/Hors connexion/)).toHaveCount(0);

  await page.request.get("/");
  await page.goto("/reglages");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.waitForTimeout(1500);
  expect(await kept()).toEqual([]);
});

test("réseau muet : la copie s'affiche au bout de quelques secondes", async ({ page, context }) => {
  await login(page);
  await expect.poll(() => page.evaluate(async () => Boolean(await (await caches.open("daily-pages-v1")).match("/taches"))), { timeout: 60_000 }).toBe(true);
  await context.route(/\/agenda(\?|$)/, async (route) => {
    await new Promise((r) => setTimeout(r, 15_000));
    await route.continue().catch(() => {});
  });
  // Changement de page dans l'app : même secours.
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Agenda" }).click();
  await expect(page.getByText(/Réseau trop lent, données du/)).toBeVisible({ timeout: 9000 });
  await expect(page.locator("main h1")).toHaveText("Agenda");
  await page.waitForTimeout(5000);
  const started = Date.now();
  await page.goto("/agenda");
  await expect(page.getByText(/Réseau trop lent, données du/)).toBeVisible();
  expect(Date.now() - started).toBeLessThan(9000);
  await context.unrouteAll({ behavior: "ignoreErrors" });
});
