import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

/** Chaque réglage d'apparence doit changer l'image à l'écran et rester après un rechargement. */
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("daily.appearance.v1") || "null"));
/** Zone sans animation : le haut de la page Réglages, horloge masquée. */
const shot = async (page: Page) => {
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(350);
  return page.screenshot({ animations: "disabled", mask: [page.locator("header")] });
};

const SLIDERS: Array<[string, string, number, number]> = [
  ["Voile sur le fond", "dim", 0, 80],
  ["Flou du fond", "wallBlur", 0, 40],
  ["Transparence", "transparency", 0, 100],
  ["Flou", "blur", 0, 60],
  ["Éclat des couleurs", "saturation", 100, 240],
  ["Arrondi", "radius", 10, 38],
];

test("chaque réglage d'apparence agit et se conserve", async ({ page }) => {
  await login(page);
  await page.goto("/reglages");
  const panel = page.getByRole("region", { name: "Apparence" }).or(page.locator('[aria-label="Apparence"]')).first();
  const failures: string[] = [];
  for (const [label, key, low, high] of SLIDERS) {
    const input = panel.getByLabel(label, { exact: true });
    await input.fill(String(low));
    const a = await shot(page);
    await input.fill(String(high));
    const b = await shot(page);
    if (a.equals(b)) failures.push(`${label} : aucun effet visible`);
    if ((await stored(page))[key] !== high) failures.push(`${label} : non enregistré`);
  }
  for (const mode of ["Clair", "Sombre", "Auto"]) {
    await panel.getByRole("radio", { name: mode }).click();
    if ((await panel.getByRole("radio", { name: mode }).getAttribute("aria-checked")) !== "true") failures.push(`Mode ${mode}`);
  }
  await panel.getByRole("radio", { name: "Clair" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  await panel.getByRole("button", { name: "Océan", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-wall", "ocean");
  await panel.getByRole("button", { name: "Fond Prisme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-wall", "prisme");
  await panel.getByRole("button", { name: "Couleur #e8b84a" }).first().click();
  expect((await stored(page)).accent).toBe("#e8b84a");
  await panel.getByRole("switch", { name: /Réfraction/ }).setChecked(false, { force: true });
  await expect(page.locator("html")).not.toHaveClass(/refract/);
  const before = await stored(page);
  await page.reload();
  await page.waitForTimeout(500);
  expect(await stored(page)).toEqual(before);
  await expect(page.locator("html")).toHaveAttribute("data-wall", "prisme");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  expect(failures).toEqual([]);
});

test("la photo importée garde sa vignette quand un autre fond est choisi", async ({ page }) => {
  await login(page);
  await page.goto("/reglages");
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 120, height: 90 } });
  await page.locator('input[type="file"][accept="image/*"]').first().setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });
  const tile = page.getByRole("button", { name: "Ma photo" }).first();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Fond Aurore" }).first().click();
  const image = () => tile.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(await image()).toMatch(/^url\(/);
  await page.reload();
  await expect(tile).toBeVisible();
  expect(await image()).toMatch(/^url\(/);
  await tile.click();
  await expect.poll(() => page.locator(".wallpaper").evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(/^url\(/);
  await page.getByRole("button", { name: "Supprimer ma photo" }).first().click();
  await expect(tile).toHaveCount(0);
});
