import "server-only";

/**
 * Cache partagé des appels aux fournisseurs (par instance serverless) :
 * - déduplication des requêtes simultanées ;
 * - durée de vie par entrée, rafraîchissement adaptatif décidé par l'appelant ;
 * - en cas d'erreur, l'ancienne valeur est servie et marquée « périmée » ;
 * - limiteur de débit par fournisseur et pause exponentielle après un 429.
 */

type Entry = { value: unknown; at: number; ttl: number };
const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 1500;

type Limiter = { perMinute: number; calls: number[]; pausedUntil: number; failures: number; remaining?: number; lastError?: string };
const limiters = new Map<string, Limiter>();

export class ProviderError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
  }
}

export function configureLimiter(provider: string, perMinute: number) {
  if (!limiters.has(provider)) limiters.set(provider, { perMinute, calls: [], pausedUntil: 0, failures: 0 });
}

export function providerHealth(provider: string) {
  const l = limiters.get(provider);
  if (!l) return null;
  const now = Date.now();
  return { callsLastMinute: l.calls.filter((t) => now - t < 60_000).length, perMinute: l.perMinute, pausedUntil: l.pausedUntil > now ? new Date(l.pausedUntil).toISOString() : null, remaining: l.remaining ?? null, lastError: l.lastError ?? null };
}

/** Appel HTTP soumis au limiteur du fournisseur, avec pause exponentielle sur 429 et 5xx. */
export async function limitedFetch(provider: string, url: string, init: RequestInit = {}): Promise<Response> {
  const l = limiters.get(provider) ?? { perMinute: 20, calls: [], pausedUntil: 0, failures: 0 };
  limiters.set(provider, l);
  const now = Date.now();
  if (l.pausedUntil > now) throw new ProviderError(`Fournisseur en pause jusqu'à ${new Date(l.pausedUntil).toISOString()} (limite atteinte)`, 429);
  l.calls = l.calls.filter((t) => now - t < 60_000);
  if (l.calls.length >= l.perMinute) throw new ProviderError("Limite de requêtes par minute atteinte, donnée en cache servie", 429);
  l.calls.push(now);
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(8000) });
  } catch {
    l.failures += 1;
    l.lastError = "Fournisseur injoignable";
    throw new ProviderError("Fournisseur injoignable");
  }
  const remaining = res.headers.get("x-ratelimit-requests-remaining") ?? res.headers.get("x-requests-available-minute") ?? res.headers.get("x-requests-available");
  if (remaining !== null && !Number.isNaN(Number(remaining))) l.remaining = Number(remaining);
  if (res.status === 429 || res.status >= 500) {
    l.failures += 1;
    const retryAfter = Number(res.headers.get("retry-after"));
    const backoff = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : Math.min(15 * 60_000, 5_000 * 2 ** Math.min(l.failures, 8));
    l.pausedUntil = Date.now() + backoff;
    l.lastError = `HTTP ${res.status}`;
    throw new ProviderError(`Le fournisseur a répondu ${res.status}`, res.status);
  }
  l.failures = 0;
  l.lastError = undefined;
  if (!res.ok) throw new ProviderError(`Le fournisseur a répondu ${res.status}`, res.status);
  return res;
}

export type Cached<T> = { value: T; fetchedAt: string; stale: boolean; error?: string };

/**
 * Renvoie la valeur en cache si elle a moins de `ttlMs`, sinon la recalcule.
 * Si le recalcul échoue et qu'une ancienne valeur existe, elle est servie marquée périmée.
 */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<Cached<T>> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && now - hit.at < ttlMs) return { value: hit.value as T, fetchedAt: new Date(hit.at).toISOString(), stale: false };
  let running = inflight.get(key) as Promise<T> | undefined;
  if (!running) {
    running = load();
    inflight.set(key, running);
    running.finally(() => inflight.delete(key)).catch(() => {});
  }
  try {
    const value = await running;
    if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
    store.set(key, { value, at: Date.now(), ttl: ttlMs });
    return { value, fetchedAt: new Date().toISOString(), stale: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur du fournisseur";
    if (hit) return { value: hit.value as T, fetchedAt: new Date(hit.at).toISOString(), stale: true, error: message };
    throw error;
  }
}

/** Lit une entrée du cache sans jamais appeler le fournisseur (null si absente). */
export function peekCache<T>(key: string): { value: T; at: number } | null {
  const hit = store.get(key);
  return hit ? { value: hit.value as T, at: hit.at } : null;
}

export function clearFootballCache() {
  store.clear();
  limiters.clear();
}
