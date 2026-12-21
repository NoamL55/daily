import "server-only";
import { databaseConfigured, db } from "../db/client";

/**
 * Cache des résolutions d'images et accès réseau des fournisseurs.
 * - succès : 7 jours en mémoire ET en base (table media_cache), partagé entre instances ;
 * - absence définitive (page inexistante, homonymie, licence non libre) : 1 h, mémoire seulement ;
 * - échec temporaire (délai dépassé, 429, 5xx) : 10 min, mémoire seulement — jamais 24 h ;
 * - résolution par lots (une requête pour plusieurs sujets) et requêtes simultanées dédupliquées ;
 * - appels réseau sérialisés par fournisseur (Wikimedia limite fortement les appels anonymes en
 *   parallèle : HTTP 429 dès quelques requêtes simultanées), délai d'attente court (4 s), une nouvelle
 *   tentative après un échec temporaire en respectant Retry-After, puis pause du fournisseur.
 */

export const TTL_OK = 7 * 24 * 3600_000;
export const TTL_MISS = 3600_000;
export const TTL_ERROR = 10 * 60_000;
const TIMEOUT_MS = 4000;
const MAX_ENTRIES = 5000;

/** Échec passager : la valeur n'est pas mémorisée longtemps et l'appel pourra être retenté. */
export class TemporaryError extends Error {}

type Entry = { value: unknown; at: number; ttl: number };
const memory = new Map<string, Entry>();
const inflight = new Map<string, Promise<Outcome<unknown>>>();

let now = () => Date.now();
/** Tests : horloge simulée. */
export function setMediaClock(fn: (() => number) | null) {
  now = fn ?? (() => Date.now());
}

export function clearMediaCache() {
  memory.clear();
  inflight.clear();
  hosts.clear();
}

export type Outcome<T> = { value: T | null; temporaryFailure: boolean };

function remember(key: string, value: unknown, ttl: number) {
  if (memory.size >= MAX_ENTRIES) memory.delete(memory.keys().next().value as string);
  memory.set(key, { value, at: now(), ttl });
}

function fresh(key: string): Outcome<unknown> | undefined {
  const hit = memory.get(key);
  if (!hit || now() - hit.at >= hit.ttl) return undefined;
  return { value: hit.value, temporaryFailure: hit.ttl === TTL_ERROR };
}

async function readPersisted(keys: string[]): Promise<Map<string, { value: unknown; at: number }>> {
  const out = new Map<string, { value: unknown; at: number }>();
  if (!keys.length || !databaseConfigured()) return out;
  try {
    const d = await db();
    const rows = await d.query(`SELECT key, value, fetched_at FROM media_cache WHERE key = ANY($1::text[])`, [keys]);
    for (const r of rows) {
      const raw = r.value;
      const at = new Date(r.fetched_at as string).getTime();
      if (now() - at < TTL_OK) out.set(String(r.key), { value: typeof raw === "string" ? JSON.parse(raw) : raw, at });
    }
  } catch {
    // Base indisponible : cache mémoire seul.
  }
  return out;
}

function writePersisted(entries: Array<[string, unknown]>) {
  if (!entries.length || !databaseConfigured()) return;
  void db()
    .then((d) =>
      Promise.all(entries.map(([key, value]) => d.query(`INSERT INTO media_cache (key, value, fetched_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, fetched_at = now()`, [key, JSON.stringify(value)]))),
    )
    .catch(() => {});
}

/**
 * Résout plusieurs clés d'un coup. `load` reçoit les clés absentes du cache et renvoie, pour chacune,
 * la valeur ou null (absence définitive) ; une clé omise ou une erreur levée = échec temporaire.
 */
export async function batchResolve<T>(keys: string[], load: (missing: string[]) => Promise<Map<string, T | null>>): Promise<Map<string, Outcome<T>>> {
  const out = new Map<string, Outcome<T>>();
  const waits: Array<Promise<void>> = [];
  let missing: string[] = [];
  for (const key of new Set(keys)) {
    const hit = fresh(key);
    if (hit) {
      out.set(key, hit as Outcome<T>);
      continue;
    }
    const running = inflight.get(key);
    if (running) waits.push(running.then((v) => void out.set(key, v as Outcome<T>)));
    else missing.push(key);
  }
  if (missing.length) {
    let release!: (m: Map<string, Outcome<T>>) => void;
    const batch = new Promise<Map<string, Outcome<T>>>((r) => (release = r));
    for (const key of missing) inflight.set(key, batch.then((m) => m.get(key) ?? { value: null, temporaryFailure: true }));
    const results = new Map<string, Outcome<T>>();
    try {
      const stored = await readPersisted(missing);
      for (const [key, s] of stored) {
        memory.set(key, { value: s.value, at: s.at, ttl: TTL_OK });
        results.set(key, { value: s.value as T, temporaryFailure: false });
      }
      missing = missing.filter((k) => !stored.has(k));
      if (missing.length) {
        let loaded: Map<string, T | null> | null = null;
        try {
          loaded = await load(missing);
        } catch {
          loaded = null;
        }
        const toPersist: Array<[string, unknown]> = [];
        for (const key of missing) {
          if (!loaded || !loaded.has(key)) {
            remember(key, null, TTL_ERROR);
            results.set(key, { value: null, temporaryFailure: true });
            continue;
          }
          const value = loaded.get(key) ?? null;
          if (value === null) remember(key, null, TTL_MISS);
          else {
            remember(key, value, TTL_OK);
            toPersist.push([key, value]);
          }
          results.set(key, { value, temporaryFailure: false });
        }
        writePersisted(toPersist);
      }
    } finally {
      release(results);
      for (const key of results.keys()) inflight.delete(key);
    }
    for (const [k, v] of results) out.set(k, v);
  }
  await Promise.all(waits);
  return out;
}

/** Variante pour une seule clé. */
export async function cachedResolve<T>(key: string, load: () => Promise<T | null>): Promise<Outcome<T>> {
  const r = await batchResolve<T>([key], async () => new Map([[key, await load()]]));
  return r.get(key) ?? { value: null, temporaryFailure: true };
}

/* ---------- Accès réseau : une requête à la fois par fournisseur ---------- */

type Host = { chain: Promise<unknown>; pausedUntil: number };
const hosts = new Map<string, Host>();

function hostOf(url: string): string {
  const h = new URL(url).host;
  return /(^|\.)(wikipedia|wikimedia)\.org$/.test(h) ? "wikimedia" : h;
}

/** User-Agent ASCII exigé par Wikimedia ; contact facultatif via DAILY_WIKIMEDIA_CONTACT (URL ou e-mail). */
export function mediaUserAgent(): string {
  const contact = (process.env.DAILY_WIKIMEDIA_CONTACT ?? "").replace(/[^\x20-\x7e]/g, "").replace(/[()]/g, "").trim().slice(0, 120);
  return `daily-app/1.0 (${contact || "personal private dashboard; image illustration"})`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function serialize<T>(host: string, fn: () => Promise<T>): Promise<T> {
  const h = hosts.get(host) ?? { chain: Promise.resolve(), pausedUntil: 0 };
  hosts.set(host, h);
  const run = h.chain.then(fn, fn);
  h.chain = run.then(
    () => sleep(80),
    () => sleep(80),
  );
  return run;
}

/**
 * GET JSON : délai d'attente de 4 s, une nouvelle tentative après un échec temporaire (réseau, 429, 5xx)
 * en respectant Retry-After (3 s au plus), puis pause du fournisseur. 404 et autres 4xx = null.
 */
export async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<unknown | null> {
  const host = hostOf(url);
  return serialize(host, async () => {
    const state = hosts.get(host)!;
    if (state.pausedUntil > now()) throw new TemporaryError("Fournisseur d'images en pause (limite atteinte)");
    let wait = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (wait) await sleep(wait);
      try {
        const ua = mediaUserAgent();
        const res = await fetch(url, { headers: { "User-Agent": ua, "Api-User-Agent": ua, Accept: "application/json", ...headers }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (res.status === 429 || res.status >= 500) {
          const retry = Number(res.headers.get("retry-after"));
          wait = Number.isFinite(retry) && retry > 0 ? Math.min(3000, retry * 1000) : 1000;
          if (attempt === 1) state.pausedUntil = now() + Math.max(wait, 30_000);
          continue;
        }
        if (!res.ok) return null;
        return await res.json();
      } catch {
        wait = 500;
      }
    }
    throw new TemporaryError("Fournisseur d'images injoignable ou saturé");
  });
}
