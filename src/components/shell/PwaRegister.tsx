"use client";

import { useEffect } from "react";

/**
 * Enregistre le service worker (public/sw.js) : fichiers statiques en cache, pages consultées et pages
 * essentielles gardées dans le navigateur pour la lecture hors connexion, jamais les routes /api/.
 * updateViaCache « none » : une nouvelle version du worker est prise en compte dès le déploiement.
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    // Copies d'avance : après l'affichage, au retour sur l'app, et jamais en mode économie de données.
    const save = () => {
      const { saveData } = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection ?? {};
      if (document.visibilityState !== "visible" || !navigator.onLine || saveData) return;
      void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "daily:save-pages" }));
    };
    const first = setTimeout(save, 5000);
    document.addEventListener("visibilitychange", save);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", save);
    };
  }, []);
  return null;
}
