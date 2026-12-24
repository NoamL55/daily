/** Demande au service worker de garder tout de suite une copie à jour de ces pages (public/sw.js). */
export function keepOffline(paths: string[]) {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || !navigator.onLine) return;
  void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "daily:save-now", paths }));
}
