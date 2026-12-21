"use client";

import { useEffect } from "react";

/** Enregistre le service worker (coquille statique uniquement, jamais de données personnelles). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
