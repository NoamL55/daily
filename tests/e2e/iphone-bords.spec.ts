import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.use({ viewport: { width: 430, height: 932 } });

/** iPhone 14 Pro Max : le fond du document (vu derrière l'encoche et la barre du bas) prolonge le fond d'écran, sans noir. */
test("aucune bande noire en haut ni en bas (430 × 932)", async ({ page }) => {
  await login(page);
  for (const wall of ["nuit", "aurore", "ocean", "graphite"]) {
    const r = await page.evaluate((w) => {
      document.documentElement.dataset.wall = w;
      const box = document.querySelector(".wallpaper")!.getBoundingClientRect();
      const rgb = (getComputedStyle(document.documentElement).backgroundColor.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      return { top: box.top, bottom: box.bottom, height: innerHeight, rgb };
    }, wall);
    expect(r.top, "le fond dépasse en haut").toBeLessThanOrEqual(-60);
    expect(r.bottom, "le fond dépasse en bas").toBeGreaterThanOrEqual(r.height + 60);
    expect(Math.max(...r.rgb), `bord trop sombre pour « ${wall} »`).toBeGreaterThan(50);
  }
});

test("en-tête compact et pastille longue jamais coupée", async ({ page }) => {
  await login(page);
  const card = page.getByRole("region", { name: "Briefing du jour", exact: true }).filter({ visible: true });
  await expect(card).toBeVisible();
  const r = await card.evaluate((el) => {
    const chip = el.querySelector<HTMLElement>("span.font-semibold")!;
    chip.textContent = "Briefing du jour pas encore publié : édition du mercredi 23 septembre 2026";
    return { chip: chip.getBoundingClientRect().right, card: el.getBoundingClientRect().right, header: document.querySelector("header form")!.getBoundingClientRect().bottom, nav: document.querySelector("nav[aria-label='Navigation principale']")!.getBoundingClientRect().height };
  });
  expect(r.chip).toBeLessThan(r.card);
  expect(r.header).toBeLessThanOrEqual(56);
  expect(r.nav).toBeLessThanOrEqual(66);
});
