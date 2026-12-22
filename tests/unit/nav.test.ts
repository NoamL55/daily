import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { SCHOOL_VIEWS } from "@/components/sections/school/shared";
import { NAV_ICONS } from "@/components/shell/icons";
import { MOBILE_TABS, NAV, NAV_GROUPS, QUICK_TASK_HREF, activeNavItem, withEdition } from "@/lib/nav";

const ROOT = path.resolve(__dirname, "..", "..");
const APP = path.join(ROOT, "src", "app", "(app)");

function pageFile(pathname: string): string {
  return path.join(APP, ...pathname.split("/").filter(Boolean), "page.tsx");
}

function split(href: string) {
  const [p, q = ""] = href.split("?");
  return { pathname: p, query: new URLSearchParams(q) };
}

/** Valeurs acceptées par chaque page pour ses paramètres de vue. */
function acceptedValues(pathname: string, key: string): string[] {
  if (pathname === "/ecole" && key === "vue") return SCHOOL_VIEWS.map((v) => v.id);
  const source = readFileSync(pageFile(pathname), "utf8");
  if (!new RegExp(`params\\.${key}\\b`).test(source)) return [];
  return [...source.matchAll(/(?:key|id):\s*"([^"]+)"/g)].map((m) => m[1]);
}

describe("menu de navigation", () => {
  it("contient les six groupes attendus, dans l'ordre", () => {
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(["Mon quotidien", "École", "Actualités", "Sport", "Mes projets", "Personnel"]);
  });

  it("chaque entrée pointe vers une page qui existe dans src/app/(app)", () => {
    for (const item of NAV) {
      const { pathname } = split(item.href);
      expect(existsSync(pageFile(pathname)), `${item.label} → ${item.href}`).toBe(true);
    }
  });

  it("chaque paramètre de vue correspond à une vue réellement gérée par la page", () => {
    for (const item of NAV) {
      const { pathname, query } = split(item.href);
      for (const [key, value] of query) {
        expect(acceptedValues(pathname, key), `${item.label} → ${item.href}`).toContain(value);
      }
    }
  });

  it("aucune adresse en double, chaque icône existe", () => {
    expect(new Set(NAV.map((i) => i.href)).size).toBe(NAV.length);
    for (const item of NAV) expect(NAV_ICONS[item.icon], item.icon).toBeTruthy();
    for (const tab of MOBILE_TABS) expect(NAV_ICONS[tab.icon], tab.icon).toBeTruthy();
  });

  it("la barre mobile compte quatre onglets (plus « Plus ») vers des pages existantes", () => {
    expect(MOBILE_TABS.map((t) => t.label)).toEqual(["Accueil", "Agenda", "Actus", "Sport"]);
    for (const tab of MOBILE_TABS) expect(existsSync(pageFile(tab.href))).toBe(true);
    expect(existsSync(pageFile(split(QUICK_TASK_HREF).pathname))).toBe(true);
  });

  it("retrouve l'entrée active, la plus précise l'emportant", () => {
    const at = (href: string) => {
      const { pathname, query } = split(href);
      return activeNavItem(pathname, query)?.href ?? null;
    };
    expect(at("/")).toBe("/");
    expect(at("/ecole")).toBe("/ecole");
    expect(at("/ecole?vue=notes")).toBe("/ecole?vue=notes");
    expect(at("/ecole?vue=inconnue")).toBe("/ecole");
    expect(at("/actus?c=paris&d=2026-12-01")).toBe("/actus?c=paris");
    expect(at("/innovations/dars?vue=propositions")).toBe("/innovations/dars");
    expect(at("/innovations")).toBe("/innovations");
    expect(at("/psg/match/123")).toBe("/psg");
    expect(at("/psg?vue=direct")).toBe("/psg?vue=direct");
    expect(at("/football")).toBe("/football");
    expect(at("/football?vue=classement")).toBe("/football");
    expect(at("/article/2026-12-01/a1")).toBeNull();
    expect(activeNavItem("/actus", new URLSearchParams("c=monde"))?.group).toBe("actus");
  });

  it("withEdition ajoute l'édition, avec ou sans paramètre existant", () => {
    expect(withEdition("/actus?c=monde", "2026-12-01")).toBe("/actus?c=monde&d=2026-12-01");
    expect(withEdition("/meteo", "2026-12-01")).toBe("/meteo?d=2026-12-01");
    expect(withEdition("/meteo", null)).toBe("/meteo");
  });
});

/* ------------------------------------------------------------ Service worker */

type Handler = (event: Record<string, unknown>) => void;

function loadServiceWorker(network: (req: { url: string; mode?: string }) => Promise<Response>) {
  const stores = new Map<string, Map<string, Response>>();
  const key = (r: string | { url: string }) => (typeof r === "string" ? new URL(r, "https://daily.test").href : r.url);
  const cacheApi = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      put: async (r: { url: string }, res: Response) => void store.set(key(r), res),
      match: async (r: string | { url: string }) => store.get(key(r))?.clone(),
      delete: async (r: string | { url: string }) => store.delete(key(r)),
      keys: async () => [...store.keys()].map((url) => ({ url })),
      addAll: async (urls: string[]) => urls.forEach((u) => store.set(key(u), new Response(`static ${u}`))),
    };
  };
  const caches = {
    open: async (name: string) => cacheApi(name),
    delete: async (name: string) => stores.delete(name),
    keys: async () => [...stores.keys()],
    match: async (r: string | { url: string }) => {
      for (const store of stores.values()) {
        const hit = store.get(key(r));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  const handlers: Record<string, Handler> = {};
  const self = { location: { origin: "https://daily.test" }, addEventListener: (type: string, fn: Handler) => (handlers[type] = fn), skipWaiting: () => undefined, clients: { claim: () => undefined } };
  vm.runInNewContext(readFileSync(path.join(ROOT, "public", "sw.js"), "utf8"), { self, caches, fetch: network, URL, Response, Request, Headers, Set, Math, Promise, Date, Number, String, RegExp, setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms).unref() });

  async function dispatch(url: string, init: { method?: string; mode?: string; headers?: Record<string, string> } = {}) {
    let responded = null as Promise<Response> | null;
    const waits: Promise<unknown>[] = [];
    const headers = new Headers(init.headers);
    handlers.fetch({ request: { url: new URL(url, "https://daily.test").href, method: init.method ?? "GET", mode: init.mode ?? "cors", headers }, respondWith: (p: Promise<Response>) => (responded = p), waitUntil: (p: Promise<unknown>) => waits.push(p) });
    const response = responded ? await responded : null;
    await Promise.all(waits);
    return response;
  }
  async function install() {
    const waits: Promise<unknown>[] = [];
    handlers.install({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  }
  return { dispatch, install, stores };
}

function htmlResponse(body: string, extra: Partial<{ redirected: boolean; url: string }> = {}): Response {
  const res = new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  Object.defineProperty(res, "type", { value: "basic" });
  Object.defineProperty(res, "redirected", { value: extra.redirected ?? false });
  Object.defineProperty(res, "url", { value: extra.url ?? "" });
  return res;
}

describe("service worker hors connexion", () => {
  it("garde les pages consultées et les ressert hors connexion", async () => {
    let online = true;
    const sw = loadServiceWorker(async (req) => {
      if (!online) throw new TypeError("offline");
      return htmlResponse(`page ${req.url}`, { url: req.url });
    });
    expect(await (await sw.dispatch("/actus", { mode: "navigate" }))!.text()).toContain("/actus");
    online = false;
    expect(await (await sw.dispatch("/actus", { mode: "navigate" }))!.text()).toContain("/actus");
    // Page jamais ouverte : page d'attente installée avec le worker
    await sw.install();
    expect(await (await sw.dispatch("/meteo", { mode: "navigate" }))!.text()).toBe("static /offline.html");
  });

  it("ne touche jamais aux routes /api/, à la connexion ni aux requêtes RSC", async () => {
    const calls: string[] = [];
    const sw = loadServiceWorker(async (req) => {
      calls.push(req.url);
      return htmlResponse("x");
    });
    expect(await sw.dispatch("/api/v1/briefings/latest", { mode: "navigate" })).toBeNull();
    expect(await sw.dispatch("/api/auth/login", { method: "POST" })).toBeNull();
    expect(await sw.dispatch("/login", { mode: "navigate" })).toBeNull();
    // Préchargement : le worker ne s'en mêle pas. Changement de page : relayé au réseau, jamais gardé.
    expect(await sw.dispatch("/actus?_rsc=abc", { headers: { "Next-Router-Prefetch": "1" } })).toBeNull();
    expect(calls).toEqual([]);
    expect(await (await sw.dispatch("/actus", { headers: { RSC: "1" } }))!.text()).toBe("x");
    expect(calls).toHaveLength(1);
    expect(sw.stores.get("daily-pages-v1")?.size ?? 0).toBe(0);
  });

  it("vide les pages gardées à la déconnexion et à l'expiration de session", async () => {
    let redirect = false;
    const sw = loadServiceWorker(async (req) => (redirect ? htmlResponse("login", { redirected: true, url: "https://daily.test/login" }) : htmlResponse(`page ${req.url}`, { url: req.url })));
    await sw.dispatch("/agenda", { mode: "navigate" });
    expect(sw.stores.get("daily-pages-v1")?.size).toBe(1);
    await sw.dispatch("/api/auth/logout", { method: "POST" });
    expect(sw.stores.has("daily-pages-v1")).toBe(false);

    await sw.dispatch("/agenda", { mode: "navigate" });
    expect(sw.stores.get("daily-pages-v1")?.size).toBe(1);
    redirect = true;
    await sw.dispatch("/taches", { mode: "navigate" });
    expect(sw.stores.has("daily-pages-v1")).toBe(false);
  });
});
