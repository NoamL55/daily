import path from "node:path";
import { expect, test } from "@playwright/test";
import { findOverlaps, login } from "../e2e/helpers";

/** Réglages de trajet : saisis à l'écran, enregistrés en base, relus partout. Stations fictives. */
test("les trajets se règlent à l'écran et servent au calcul", async ({ page }) => {
  await login(page);
  await page.goto("/reglages");
  const group = (name: string) => page.getByRole("group", { name, exact: true });
  await group("Maison").getByLabel("Station de la ligne 8").selectOption("Commerce");
  await group("Maison").getByLabel("Marche jusqu'à la station").fill("6");
  await group("Travail").getByLabel("Station de la ligne 8").selectOption("Opéra");
  await group("Travail").getByLabel("Marche jusqu'à la station").fill("4");
  await page.getByLabel(/Début du travail/).fill("10:00");
  await page.getByRole("radio", { name: /Tranquille/ }).click();
  await page.getByRole("button", { name: "Enregistrer mes trajets" }).click();
  await expect(page.getByText("Enregistré", { exact: true })).toBeVisible();
  await page.reload();
  await expect(group("Maison").getByLabel("Station de la ligne 8")).toHaveValue("Commerce");
  await expect(page.getByRole("radio", { name: /Tranquille/ })).toHaveAttribute("aria-checked", "true");

  await page.goto("/transports");
  await page.getByRole("radio", { name: "Maison → travail" }).click();
  await page.getByRole("button", { name: "Je pars maintenant" }).click();
  await expect(page.getByText("Arrivée vers")).toBeVisible();
  await expect(page.getByText(/Estimation sans horaires réels/)).toBeVisible();
  await page.getByRole("radio", { name: "Maison → école" }).click();
  await page.getByRole("button", { name: "Je pars maintenant" }).click();
  await expect(page.getByText(/Il manque/)).toBeVisible();

  for (const [w, h] of [[430, 932], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const p of ["/reglages", "/transports"]) {
      await page.goto(p);
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", `trajets-${p.slice(1)}-${w}.png`), fullPage: true });
      expect(await findOverlaps(page), `${p} en ${w}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${p} déborde en ${w}`).toBeLessThanOrEqual(0);
    }
  }
});
