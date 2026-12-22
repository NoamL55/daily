/* Service worker DAILY.
 *
 * Stratégies :
 * - fichiers statiques publics (/_next/static, icônes) : cache d'abord (ils sont versionnés) ;
 * - pages HTML consultées : réseau d'abord, copie gardée dans le navigateur pour la lecture hors connexion ;
 * - hors connexion, page jamais ouverte : page d'attente /offline.html.
 *
 * Confidentialité : les copies de pages restent uniquement dans le navigateur de l'appareil.
 * Ne sont JAMAIS mises en cache : les routes /api/ (dont l'authentification), la page de connexion,
 * les requêtes de données de navigation (RSC) et toute réponse redirigée (session expirée).
 * Le cache des pages est vidé à la déconnexion, à l'expiration de la session,
 * et sur demande de la page (message { type: "daily:clear-pages" }). */
const STATIC_CACHE = "daily-static-v2";
const PAGES_CACHE = "daily-pages-v1";
const KEEP = new Set([STATIC_CACHE, PAGES_CACHE]);
const OFFLINE = "/offline.html";
const MAX_PAGES = 40;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll([OFFLINE, "/icon.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function clearPages() {
  return caches.delete(PAGES_CACHE);
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "daily:clear-pages") event.waitUntil(clearPages());
});

function isStatic(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/icon.svg" || url.pathname === "/apple-icon";
}

function isPrivateEndpoint(url) {
  return url.pathname.startsWith("/api/") || url.pathname === "/login" || url.pathname.startsWith("/login/");
}

async function trimPages(cache) {
  const keys = await cache.keys();
  // Les entrées sont dans l'ordre d'insertion : on retire les plus anciennes.
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) await cache.delete(key);
}

async function networkFirstPage(request) {
  const url = new URL(request.url);
  try {
    const response = await fetch(request);
    const finalPath = new URL(response.url || request.url).pathname;
    if (response.redirected && (finalPath === "/login" || finalPath.startsWith("/login/"))) {
      // Session terminée : plus aucune page privée ne doit rester lisible sur l'appareil.
      await clearPages();
    } else if (response.ok && response.type === "basic" && !response.redirected && (response.headers.get("content-type") || "").includes("text/html")) {
      const cache = await caches.open(PAGES_CACHE);
      await cache.delete(request);
      await cache.put(request, response.clone());
      await trimPages(cache);
    }
    return response;
  } catch {
    const cache = await caches.open(PAGES_CACHE);
    const hit = (await cache.match(request)) || (await cache.match(url.pathname));
    return hit || (await caches.match(OFFLINE)) || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Déconnexion : on laisse passer la requête et on vide les pages gardées.
  if (url.pathname === "/api/auth/logout") {
    event.waitUntil(clearPages());
    return;
  }
  if (request.method !== "GET" || isPrivateEndpoint(url)) return;

  if (isStatic(url)) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })),
    );
    return;
  }

  // Requêtes de données de la navigation côté client (RSC) : jamais mises en cache.
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") event.respondWith(networkFirstPage(request));
});

/* ---------- Notifications ----------
 * Chaque message affiche toujours une notification (exigé par iOS) et confirme sa réception au serveur :
 * c'est la seule preuve qu'elle est vraiment arrivée. */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    /* Message illisible : on affiche un texte neutre. */
  }
  const work = [
    self.registration.showNotification(data.title || "DAILY", {
      body: data.body || "Nouvelle notification.",
      icon: "/icons/192.png",
      badge: "/icons/192.png",
      tag: data.id || "daily",
      lang: "fr",
      data: { href: data.href || "/notifications", id: data.id },
    }),
  ];
  if (typeof data.badge === "number" && self.navigator.setAppBadge) work.push(self.navigator.setAppBadge(data.badge).catch(() => {}));
  if (data.id && data.device) {
    work.push(
      fetch("/api/v1/notifications/received", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: data.id, device: data.device }) }).catch(() => {}),
      self.clients.matchAll({ type: "window" }).then((list) => list.forEach((c) => c.postMessage({ type: "daily:notification", id: data.id }))),
    );
  }
  event.waitUntil(Promise.all(work));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { href = "/notifications", id } = event.notification.data || {};
  const target = new URL(href, self.location.origin);
  // Une alerte n'ouvre jamais un autre site que DAILY.
  const url = target.origin === self.location.origin ? target.href : `${self.location.origin}/notifications`;
  event.waitUntil(
    Promise.all([
      id ? fetch("/api/v1/notifications", { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [id], read: true }) }).catch(() => {}) : null,
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
        const open = list.find((c) => new URL(c.url).origin === self.location.origin);
        if (!open) return self.clients.openWindow(url);
        await open.focus().catch(() => {});
        return open.navigate(url).catch(() => self.clients.openWindow(url));
      }),
    ]),
  );
});
