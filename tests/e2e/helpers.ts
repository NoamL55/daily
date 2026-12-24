import { expect, type Page } from "@playwright/test";

export async function login(page: Page, timeout = 15_000) {
  await page.goto("/login");
  await page.getByLabel("Mot de passe").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout });
}

/**
 * Contrôle automatique de chevauchement : compare les rectangles des éléments
 * de texte visibles frères. Deux textes qui se recouvrent = défaut d'interface.
 */
export async function findOverlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const issues: string[] = [];
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }) && r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05 && r.bottom > 0 && r.top < innerHeight * 6;
    };
    // Partie réellement affichée : un texte coupé par un parent (overflow) ne recouvre rien au-delà de ce parent.
    const shown = (el: Element) => {
      let rects = [...el.getClientRects()].map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }));
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.overflowX === "visible" && s.overflowY === "visible") continue;
        const c = p.getBoundingClientRect();
        rects = rects.map((r) => ({ left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }));
      }
      return rects.filter((r) => r.right > r.left && r.bottom > r.top);
    };
    const containers = document.querySelectorAll("main .glass, main .well, header, nav");
    for (const box of containers) {
      const leaves = [...box.querySelectorAll("h1,h2,h3,p,span,a,button,li,td,th,time,label")].filter((el) => visible(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 1) && !el.closest(".sr-only,.recharts-wrapper,svg,.scroll-x"));
      for (let i = 0; i < leaves.length; i++) {
        for (let j = i + 1; j < leaves.length; j++) {
          const a = leaves[i], b = leaves[j];
          if (a.contains(b) || b.contains(a)) continue;
          // Rectangles ligne par ligne : un texte en ligne qui passe à la ligne n'est pas un chevauchement.
          const hit = shown(a).some((ra) => shown(b).some((rb) => Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 4 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 5));
          if (hit) issues.push(`« ${a.textContent!.trim().slice(0, 30)} » chevauche « ${b.textContent!.trim().slice(0, 30)} »`);
        }
      }
    }
    // Texte coupé net : il dépasse d'un parent qui masque ce qui sort, sans points de suspension ni défilement.
    for (const el of document.querySelectorAll("main span, main p, main a, main h1, main h2, main h3, header span, nav span")) {
      if (!visible(el) || el.closest(".sr-only,.recharts-wrapper,svg,.scroll-x,[aria-hidden=true]") || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 1)) continue;
      const r = el.getBoundingClientRect();
      if (getComputedStyle(el).textOverflow === "ellipsis") continue;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.overflowX === "auto" || s.overflowX === "scroll" || s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none") break;
        if (s.overflowX === "visible") continue;
        if (r.right > p.getBoundingClientRect().right + 1) issues.push(`texte coupé à droite : « ${el.textContent!.trim().slice(0, 50)} »`);
        break;
      }
    }
    // Débordement horizontal : une surface de verre qui sort de l'écran, ou la page plus large que l'écran
    for (const el of document.querySelectorAll("main .glass, main .glass-thick, header .glass-clear")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > document.documentElement.clientWidth + 2) issues.push(`débordement à droite : ${el.getAttribute("aria-label") ?? el.className.toString().slice(0, 40)} (${Math.round(r.right)}px > ${document.documentElement.clientWidth}px)`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 2) issues.push(`débordement horizontal : ${document.documentElement.scrollWidth}px > ${innerWidth}px`);
    return [...new Set(issues)].slice(0, 15);
  });
}

export const PAGES = ["/", "/planning", "/mails", "/meteo", "/transports", "/actus", "/tech", "/psg", "/psg?vue=infirmerie", "/agenda", "/taches", "/ecole", "/ecole?vue=notes", "/football", "/football?ligue=premier-league", "/innovations/dars?vue=propositions", "/videos", "/reglages/integrations/myges", "/jeux", "/innovations", "/innovations/dars", "/innovations/dernier-soleil", "/chabbat", "/projets", "/archives", "/recherche?q=démo", "/favoris", "/memoire", "/reglages", "/admin"];
