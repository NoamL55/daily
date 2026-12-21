"use client";

import { useEffect } from "react";

/**
 * Enregistre le service worker (public/sw.js) : fichiers statiques en cache, pages déjà consultées
 * gardées dans le navigateur pour la lecture hors connexion, jamais les routes /api/.
 * updateViaCache « none » : une nouvelle version du worker est prise en compte dès le déploiement.
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
