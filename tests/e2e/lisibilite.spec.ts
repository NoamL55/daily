import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { login, PAGES } from "./helpers";

/** Textes réellement raccourcis par « … » : la règle CSS seule ne compte pas, seulement ce qui manque à l'écran. */
const shortened = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("main *, header *, nav *")) {
    const s = getComputedStyle(el);
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest(".sr-only,svg,[data-court]")) continue;
    const line = s.textOverflow === "ellipsis" && s.overflowX !== "visible" && el.scrollWidth > el.clientWidth + 1;
    const lines = s.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + 2;
    if (line || lines) found.push(`${lines ? "lignes" : "ligne"} : ${el.innerText.trim().slice(0, 70)}`);
  }
  return [...new Set(found)];
});

test.describe("lisibilité", () => {
  test.describe.configure({ mode: "parallel" });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "ordinateur", "une seule passe suffit"));
  const GROUPS = 4;
  for (const width of [390, 430, 768, 1440]) for (let g = 0; g < GROUPS; g++) {
    test(`aucun texte raccourci à ${width} px, pages ${g + 1}/${GROUPS}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 768 ? 932 : 900 });
      await login(page, 15_000);
      const problems: string[] = [];
      for (const [i, p] of PAGES.entries()) {
        if (i % GROUPS !== g) continue;
        await page.goto(p);
        await page.waitForTimeout(300);
        for (const x of await shortened(page)) problems.push(`${p} : ${x}`);
        if (process.env.PHOTOS === String(width)) await page.screenshot({ path: path.join(__dirname, ".screenshots", `lis-${width}-${String(i).padStart(2, "0")}.png`), fullPage: true });
      }
      expect(problems).toEqual([]);
    });
  }
});
