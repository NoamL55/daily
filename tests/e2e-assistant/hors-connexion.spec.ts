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
  await expect(page.getByRole("main")).toContainText("Réseaux fictifs");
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

test("planning hors ligne : autre semaine, une couleur par campus, fiche du cours", async ({ page, context }) => {
  await login(page);
  // Le planning ouvert en ligne est gardé aussitôt, sans attendre les autres pages.
  await page.goto("/planning");
  const kept = () => page.evaluate(async () => {
    const copy = await (await caches.open("daily-pages-v1")).match("/planning");
    return copy ? (await copy.text()).includes("Campus Alpha") : false;
  });
  await expect.poll(kept, { timeout: 30_000 }).toBe(true);
  await expect.poll(() => page.evaluate(async () => Boolean(await (await caches.open("daily-pages-v1")).match("/taches"))), { timeout: 60_000 }).toBe(true);
  await context.setOffline(true);
  await page.goto("/planning");
  await expect(page.getByText(/Hors connexion, données du/)).toBeVisible();

  await page.getByRole("button", { name: "Semaine suivante" }).click();
  const legend = page.getByRole("list", { name: "Légende des couleurs" });
  await expect(legend).toContainText("Campus Alpha");
  await expect(legend).toContainText("Campus Bêta Rive Droite");
  const colors = await legend.locator("li").evaluateAll((items) => items.filter((i) => i.textContent!.startsWith("Campus")).map((i) => getComputedStyle(i.querySelector("span")!).backgroundColor));
  expect(new Set(colors).size).toBe(2);
  expect(await findOverlaps(page)).toEqual([]);
  await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", "planning-hors-ligne-430.png"), fullPage: true });

  await page.getByRole("button", { name: /Gestion de projet fictive/ }).click();
  const sheet = page.getByRole("dialog", { name: "Gestion de projet fictive" });
  for (const text of ["Amphithéâtre 2", "Campus Bêta Rive Droite", "Prof. Exemple-Démonstration", "Présentiel"]) await expect(sheet).toContainText(text);
  await page.waitForTimeout(600);
  // La fiche se pose en bas de l'écran, pas au milieu de la page.
  expect((await sheet.boundingBox())!.y + (await sheet.boundingBox())!.height).toBeGreaterThan(932 - 60);
  await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", "planning-fiche-430.png") });
  await page.keyboard.press("Escape");

  // Depuis l'agenda gardé, une autre semaine ouvre le planning gardé sur cette semaine.
  await page.goto("/agenda");
  await page.getByRole("link", { name: "Période suivante" }).click();
  await expect(page).toHaveURL(/\/planning\?semaine=/);
  await expect(page.getByRole("button", { name: /Anglais professionnel fictif/ })).toBeVisible();

  await context.setOffline(false);
  await page.goto("/planning");
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const popup = page.getByRole("dialog", { name: "Notifications" });
  await expect(popup).toBeVisible();
  // Fond plein : rien de la page ne transparaît sous le texte.
  expect(await popup.evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", "notifications-430.png") });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/planning");
  await page.getByRole("button", { name: "Semaine suivante" }).click();
  await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", "planning-1440.png"), fullPage: true });
  expect(await findOverlaps(page)).toEqual([]);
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
