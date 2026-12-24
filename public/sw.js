/* Service worker DAILY.
 *
 * Stratégies :
 * - fichiers statiques publics (/_next/static, icônes) : cache d'abord (ils sont versionnés) ;
 * - pages HTML : réseau d'abord, copie datée gardée dans le navigateur ; si le réseau traîne, la copie s'affiche ;
 * - pages essentielles (briefing, articles du jour, agenda, tâches) : gardées d'avance, au plus toutes les 15 minutes ;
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
const MAX_PAGES = 60;
const MAX_STATIC = 300;
/** Pages gardées d'avance, même jamais ouvertes sur l'appareil. */
const ESSENTIAL = ["/", "/agenda", "/taches", "/planning", "/ecole", "/ecole?vue=planning", "/actus", "/tech", "/psg", "/transports"];
const MAX_ARTICLES = 20;
const SAVE_EVERY_MS = 15 * 60_000;
/** Réseau présent mais muet (métro, ascenseur) : au-delà, la copie s'affiche. */
const PATIENCE_MS = 4000;
/** Date de la copie, lue par la page pour l'annoncer (src/components/shell/OfflineNotice.tsx). */
const COPY_META = "daily-copie";
const COPY_HEADER = "x-daily-copie";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll([OFFLINE, "/icon.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/** Change à chaque effacement : une copie commencée avant une déconnexion n'est jamais enregistrée après. */
let session = 0;
/** Dernière fois que le réseau n'a pas répondu à temps : la page suivante n'attend pas une seconde fois. */
let mutedAt = 0;
function clearPages() {
  session += 1;
  return caches.delete(PAGES_CACHE);
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "daily:clear-pages") event.waitUntil(clearPages());
  if (event.data && event.data.type === "daily:save-pages") event.waitUntil(saveEssentials());
  if (event.data && event.data.type === "daily:save-now" && Array.isArray(event.data.paths)) {
    const paths = event.data.paths.filter((p) => ESSENTIAL.includes(p));
    event.waitUntil((saving || Promise.resolve()).then(() => savePages(paths)).catch(() => {}));
  }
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

const isLogin = (response) => response.redirected && /^\/login(\/|$)/.test(new URL(response.url).pathname);
const isPage = (response) => response.ok && response.type === "basic" && !response.redirected && (response.headers.get("content-type") || "").includes("text/html");

/** Garde une copie datée. Renvoie le HTML, ou null si la session a changé entre-temps. */
async function keepPage(request, response, started) {
  const now = Date.now();
  const html = await response.text();
  if (started !== session) return null;
  const headers = new Headers(response.headers);
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.set(COPY_HEADER, String(now));
  const body = html.replace(/<head([^>]*)>/, `<head$1><meta name="${COPY_META}" content="${new Date(now).toISOString()}">`);
  const cache = await caches.open(PAGES_CACHE);
  await cache.delete(request);
  await cache.put(request, new Response(body, { status: 200, headers }));
  await trimPages(cache);
  if (started !== session) await caches.delete(PAGES_CACHE);
  return html;
}

async function copyOf(request) {
  const cache = await caches.open(PAGES_CACHE);
  return (await cache.match(request)) || (await cache.match(new URL(request.url).pathname));
}

async function networkFirstPage(event) {
  const { request } = event;
  const started = session;
  const network = fetch(request).then((response) => {
    // Session terminée : plus aucune page privée ne doit rester lisible sur l'appareil.
    if (isLogin(response)) event.waitUntil(clearPages());
    else if (isPage(response)) event.waitUntil(keepPage(request, response.clone(), started).catch(() => {}));
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  const patience = Date.now() - mutedAt < 5000 ? 300 : PATIENCE_MS;
  const late = new Promise((resolve) => setTimeout(resolve, patience)).then(() => copyOf(request)).then((copy) => copy || network);
  try {
    return await Promise.race([network, late]);
  } catch {
    return (await copyOf(request)) || (await caches.match(OFFLINE)) || Response.error();
  }
}

/** Changement de page dans l'app : jamais mis en cache. Si le réseau est muet et qu'une copie de la page
 * demandée existe, on échoue vite : le routeur ouvre alors la page normalement, donc sa copie. */
async function impatientData(event, url) {
  const network = fetch(event.request);
  const late = (async () => {
    await new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
    // Rafraîchir la page affichée ne doit jamais la recharger : une saisie en cours serait perdue.
    const client = await self.clients.get(event.clientId);
    if (!client || new URL(client.url).pathname === url.pathname) return network;
    if (!(await copyOf(new Request(url.origin + url.pathname)))) return network;
    mutedAt = Date.now();
    network.catch(() => {});
    return Response.error();
  })();
  return Promise.race([network, late]);
}

/** Fichiers (scripts, styles) cités par une page : sans eux, sa copie ne fonctionnerait pas. */
function assetsOf(html) {
  return new Set([...html.matchAll(/(?:\/_next\/)?static\/(?:chunks|css|media)\/[\w./~()%-]+\.(?:js|css|woff2)/g)].map((m) => (m[0].startsWith("/") ? m[0] : `/_next/${m[0]}`)));
}

let saving = null;
/** Garde d'avance les pages essentielles et les articles de l'édition, une page à la fois. */
function saveEssentials() {
  saving ??= doSave().catch(() => {}).finally(() => { saving = null; });
  return saving;
}

/** Copie immédiate de pages dont les données viennent d'être actualisées (planning après MyGES). */
async function savePages(paths) {
  const started = session;
  const statics = await caches.open(STATIC_CACHE);
  for (const path of paths) {
    const response = await fetch(path, { credentials: "same-origin", headers: { Accept: "text/html" } });
    if (isLogin(response)) return clearPages();
    if (!isPage(response)) continue;
    const html = await keepPage(new Request(path), response, started);
    if (html === null) return;
    for (const asset of assetsOf(html)) if (!(await statics.match(asset))) await statics.add(asset).catch(() => {});
  }
}

async function doSave() {
  const started = session;
  const pages = await caches.open(PAGES_CACHE);
  const last = await pages.match("/taches");
  if (last && Date.now() - Number(last.headers.get(COPY_HEADER)) < SAVE_EVERY_MS) return;
  const statics = await caches.open(STATIC_CACHE);
  const used = new Set([OFFLINE, "/icon.svg"]);
  const articles = new Set();

  // Renvoie false quand il faut tout arrêter (hors connexion, session terminée).
  const save = async (path) => {
    const response = await fetch(path, { credentials: "same-origin", headers: { Accept: "text/html" } });
    if (isLogin(response)) {
      await clearPages();
      return false;
    }
    if (!isPage(response)) return true;
    const html = await keepPage(new Request(path), response, started);
    if (html === null) return false;
    for (const m of html.matchAll(/href="(\/article\/[^"?#]+)"/g)) articles.add(m[1]);
    for (const asset of assetsOf(html)) {
      used.add(asset);
      if (!(await statics.match(asset))) await statics.add(asset).catch(() => {});
    }
    return true;
  };

  // Les tâches en dernier : leur date indique que tout a été gardé.
  for (const path of ESSENTIAL.filter((p) => p !== "/taches")) if (!(await save(path))) return;
  for (const path of [...articles].slice(0, MAX_ARTICLES)) if (!(await pages.match(path)) && !(await save(path))) return;
  if (!(await save("/taches"))) return;

  // Fichiers des anciennes versions : retirés du plus ancien au plus récent, jamais ceux encore utilisés.
  const old = (await statics.keys()).filter((r) => !used.has(new URL(r.url).pathname));
  for (const request of old.slice(0, Math.max(0, old.length + used.size - MAX_STATIC))) await statics.delete(request);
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
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) {
    if (!request.headers.get("Next-Router-Prefetch") && !request.headers.get("Next-Router-Segment-Prefetch")) event.respondWith(impatientData(event, url));
    return;
  }

  if (request.mode === "navigate") event.respondWith(networkFirstPage(event));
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
