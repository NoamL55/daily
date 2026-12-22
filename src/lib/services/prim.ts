import "server-only";
import { LINE8 } from "../line8";

/**
 * Prochains passages en temps réel, API « Prochains passages » (SIRI Lite stop-monitoring)
 * de la plateforme PRIM d'Île-de-France Mobilités. Gratuite, clé personnelle (DAILY_PRIM_API_KEY),
 * utilisée uniquement côté serveur. Aucun horaire n'est jamais inventé : en cas d'échec, on le dit.
 */

export const PRIM_ENDPOINT = "https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring";
/** Identifiant IDFM de la ligne 8 du métro (référentiel des lignes : C01378). */
export const LINE8_CODE = "C01378";
export const PRIM_SOURCE = { name: "Île-de-France Mobilités (PRIM, prochains passages)", url: "https://prim.iledefrance-mobilites.fr/" } as const;

export type Departure = {
  /** Heure de passage (ISO) : attendue si disponible, sinon théorique. */
  at: string;
  /** true si l'heure vient du temps réel (Expected…), false si seulement théorique (Aimed…). */
  realtime: boolean;
  destination: string;
  /** Index du terminus dans LINE8 (-1 si inconnu). */
  destinationIndex: number;
  atStop: boolean;
};

export type MonitoringFailure = "disabled" | "no-key" | "no-ref" | "quota" | "auth" | "error";
export type StopMonitoring = { ok: true; departures: Departure[]; fetchedAt: string } | { ok: false; reason: MonitoringFailure; message: string };

const MESSAGES: Record<MonitoringFailure, string> = {
  disabled: "Prochains passages désactivés (DAILY_DISABLE_LIVE).",
  "no-key": "Prochains passages indisponibles : ajoute ta clé gratuite Île-de-France Mobilités dans les réglages.",
  "no-ref": "Prochains passages indisponibles : station non réglée.",
  quota: "Prochains passages indisponibles : quota quotidien PRIM atteint.",
  auth: "Prochains passages indisponibles : clé PRIM refusée par Île-de-France Mobilités.",
  error: "Prochains passages indisponibles : le service d'Île-de-France Mobilités n'a pas répondu.",
};
export const failure = (reason: MonitoringFailure): StopMonitoring => ({ ok: false, reason, message: MESSAGES[reason] });

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const NORMALIZED = LINE8.map(norm);

/** Index du terminus d'après un libellé de destination (« Balard », « Créteil-Pointe du Lac »…). */
export function destinationIndex(label: string): number {
  const n = norm(label);
  if (!n) return -1;
  const exact = NORMALIZED.indexOf(n);
  if (exact >= 0) return exact;
  let best = -1;
  NORMALIZED.forEach((s, i) => {
    if ((n.includes(s) || s.includes(n)) && (best < 0 || s.length > NORMALIZED[best].length)) best = i;
  });
  return best;
}

/** Les champs SIRI Lite JSON de PRIM sont tantôt une chaîne, tantôt { value }, tantôt un tableau de { value }. */
function text(v: unknown): string {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(text).find(Boolean) ?? "";
  if (v && typeof v === "object" && "value" in v) return text((v as { value: unknown }).value);
  return "";
}
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const validIso = (s: string) => (s && !Number.isNaN(Date.parse(s)) ? s : "");

/**
 * Lit une réponse stop-monitoring : Siri.ServiceDelivery.StopMonitoringDelivery[].MonitoredStopVisit[].MonitoredVehicleJourney.
 * Ne garde que la ligne 8, ignore les passages supprimés et ceux sans heure exploitable. Trié par heure.
 */
export function parseStopMonitoring(json: unknown, lineCode: string = LINE8_CODE): Departure[] {
  const delivery = arr(obj(obj(obj(json).Siri).ServiceDelivery).StopMonitoringDelivery);
  const out: Departure[] = [];
  for (const d of delivery) {
    for (const visit of arr(obj(d).MonitoredStopVisit)) {
      const mvj = obj(obj(visit).MonitoredVehicleJourney);
      if (!text(mvj.LineRef).includes(lineCode)) continue;
      const call = obj(mvj.MonitoredCall);
      const status = `${text(call.DepartureStatus)} ${text(call.ArrivalStatus)}`.toLowerCase();
      if (status.includes("cancel")) continue;
      const expected = validIso(text(call.ExpectedDepartureTime)) || validIso(text(call.ExpectedArrivalTime));
      const aimed = validIso(text(call.AimedDepartureTime)) || validIso(text(call.AimedArrivalTime));
      const at = expected || aimed;
      if (!at) continue;
      const destination = text(mvj.DestinationName) || text(call.DestinationDisplay) || text(mvj.DirectionName);
      out.push({ at, realtime: Boolean(expected), destination, destinationIndex: destinationIndex(destination), atStop: call.VehicleAtStop === true });
    }
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

type Env = Record<string, string | undefined>;
const cache = new Map<string, { at: number; value: StopMonitoring }>();
const inflight = new Map<string, Promise<StopMonitoring>>();

/** Durée du cache serveur : 30 s par défaut (DAILY_PRIM_CACHE_SECONDS, minimum 30) pour ménager le quota quotidien. */
function ttl(env: Env): number {
  const s = Number(env.DAILY_PRIM_CACHE_SECONDS);
  return (Number.isFinite(s) && s >= 30 ? s : 30) * 1000;
}

/** Prochains passages à un arrêt (MonitoringRef STIF:StopPoint:Q:…: ou STIF:StopArea:SP:…:). Cache court, requêtes dédoublonnées. */
export async function stopMonitoring(ref: string | null, env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<StopMonitoring> {
  if (env.DAILY_DISABLE_LIVE === "1") return failure("disabled");
  const key = env.DAILY_PRIM_API_KEY?.trim();
  if (!key) return failure("no-key");
  if (!ref) return failure("no-ref");
  const hit = cache.get(ref);
  if (hit && Date.now() - hit.at < ttl(env)) return hit.value;
  const pending = inflight.get(ref);
  if (pending) return pending;
  const run = (async (): Promise<StopMonitoring> => {
    try {
      const res = await fetchImpl(`${PRIM_ENDPOINT}?MonitoringRef=${encodeURIComponent(ref)}`, {
        headers: { apikey: key, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (res.status === 429) return failure("quota");
      if (res.status === 401 || res.status === 403) return failure("auth");
      if (!res.ok) return failure("error");
      const value: StopMonitoring = { ok: true, departures: parseStopMonitoring(await res.json()), fetchedAt: new Date().toISOString() };
      cache.set(ref, { at: Date.now(), value });
      return value;
    } catch {
      return failure("error");
    } finally {
      inflight.delete(ref);
    }
  })();
  inflight.set(ref, run);
  return run;
}

/** Réservé aux tests. */
export function resetPrimCache() {
  cache.clear();
  inflight.clear();
}
