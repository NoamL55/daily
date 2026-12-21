import { expect, test } from "@playwright/test";
import { findOverlaps, login } from "./helpers";

// Pages principales à toutes les largeurs du cahier des charges : aucun débordement ni chevauchement.
const WIDTHS = [375, 390, 430, 768, 1366, 1440, 1920, 2560];
const MAIN = ["/", "/planning", "/agenda", "/taches", "/transports", "/meteo", "/actus", "/psg", "/football", "/ecole", "/reglages/integrations"];

test.describe("résolutions", () => {
  test.describe.configure({ mode: "parallel" });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "ordinateur", "une seule passe suffit"));
  for (const width of WIDTHS) {
    test(`${width} px`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await login(page);
      const problems: string[] = [];
      for (const path of MAIN) {
        await page.goto(path);
        await page.waitForLoadState("networkidle").catch(() => {});
        // Laisse finir les animations d'entrée (pas celles en boucle, qui ne finissent jamais), 2 s au plus.
        await page.evaluate(() => Promise.race([
          Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => null))),
          new Promise((done) => setTimeout(done, 2000)),
        ]).then(() => null));
        for (const p of await findOverlaps(page)) problems.push(`${path} : ${p}`);
      }
      expect(problems).toEqual([]);
    });
  }
});
