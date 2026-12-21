"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/**
 * Liens profonds (/tech#alerte-…, /mails?id=…#mail-…) : fait défiler jusqu'à l'élément visé
 * et l'entoure brièvement d'un anneau d'accent. L'élément peut arriver après coup (rendu en flux) :
 * on le cherche pendant quelques secondes. Rien ne bouge si l'adresse n'a pas d'ancre.
 */
export function DeepLinkFocus() {
  const pathname = usePathname();
  const params = useSearchParams();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;

    const highlight = (el: HTMLElement) => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
      const accent = getComputedStyle(el).getPropertyValue("--accent").trim() || "#0a84ff";
      const on = { outline: `3px solid ${accent}`, outlineOffset: "3px" };
      const off = { outline: "3px solid transparent", outlineOffset: reduce ? "3px" : "8px" };
      el.animate([off, { ...on, offset: 0.12 }, { ...on, offset: 0.78 }, { ...off, outlineOffset: "3px" }], { duration: reduce ? 1800 : 2400, easing: "ease-out" });
    };

    const find = () => {
      clearTimeout(timer);
      let id = "";
      try {
        id = decodeURIComponent(window.location.hash.slice(1));
      } catch {
        return;
      }
      if (!id) return;
      const el = document.getElementById(id);
      if (el) return highlight(el);
      if (tries++ < 40) timer = setTimeout(find, 100);
    };

    const onHash = () => {
      tries = 0;
      find();
    };

    // Laisse le routeur mettre l'adresse à jour avant de lire l'ancre.
    timer = setTimeout(find, 80);
    window.addEventListener("hashchange", onHash);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", onHash);
    };
  }, [pathname, params]);

  return null;
}
