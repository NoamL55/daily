import "server-only";
import { databaseConfigured, db } from "@/lib/db/client";

/**
 * Journal des tentatives auprès des services externes (table service_runs), pour la page
 * Réglages › Intégrations : dernière réussite, dernière erreur, quota connu.
 *
 * - Jamais bloquant : recordRun() n'échoue jamais et n'attend pas la base chez l'appelant (`void recordRun(...)`).
 * - Aucune donnée personnelle ni secret : les messages sont nettoyés (URL réduites à leur hôte,
 *   jetons, clés, adresses e-mail et chemins de données retirés) et tronqués.
 * - Écritures limitées : une réussite n'est notée qu'une fois par minute et par service sur une instance.
 */

export const SERVICES = ["github", "neon", "myges", "thesportsdb", "espn", "weather", "wikimedia", "hebcal", "youtube", "push"] as const;
export type ServiceId = (typeof SERVICES)[number];

const MAX_TEXT = 300;
const SUCCESS_THROTTLE_MS = 60_000;
const RETENTION_DAYS = 30;

const lastSuccessWrite = new Map<string, number>();
let writes = 0;

/** Réinitialise la limitation des écritures (tests). */
export function resetRunThrottle() {
  lastSuccessWrite.clear();
  writes = 0;
}

/** Retire d'un message tout ce qui pourrait être un secret ou une donnée personnelle. */
export function sanitizeRunText(input: unknown): string | null {
  if (input === null || input === undefined) return null;
  let s = input instanceof Error ? input.message : String(input);
  s = s
    // URL complètes → hôte seul (les chemins et requêtes peuvent contenir clés, identifiants ou noms).
    .replace(/\bhttps?:\/\/([^/\s?#]+)[^\s]*/gi, "$1")
    .replace(/\b(bearer|token|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [masqué]")
    .replace(/\b(key|apikey|api_key|token|access_token|password|passwd|secret|auth)=([^&\s]+)/gi, "$1=[masqué]")
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,})\b/g, "[jeton masqué]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[adresse masquée]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[valeur masquée]")
    .replace(/\s+/g, " ")
    .trim();
  return s ? s.slice(0, MAX_TEXT) : null;
}

/**
 * Note une tentative. `detail` : information technique non personnelle (ex. « quota restant : 4 980 »).
 * Ne lève jamais d'erreur ; sans base configurée, ne fait rien.
 */
export async function recordRun(service: ServiceId, ok: boolean, info: { error?: unknown; detail?: string } = {}): Promise<void> {
  try {
    if (!databaseConfigured()) return;
    const now = Date.now();
    if (ok) {
      const last = lastSuccessWrite.get(service);
      if (last !== undefined && now - last < SUCCESS_THROTTLE_MS) return;
      lastSuccessWrite.set(service, now);
    }
    const d = await db();
    await d.query(`INSERT INTO service_runs (service, ok, at, error, detail) VALUES ($1, $2, now(), $3, $4)`, [service, ok, ok ? null : (sanitizeRunText(info.error) ?? "Échec sans message"), sanitizeRunText(info.detail)]);
    writes += 1;
    if (writes % 50 === 0) await d.query(`DELETE FROM service_runs WHERE at < now() - ($1 || ' days')::interval`, [String(RETENTION_DAYS)]);
  } catch {
    // Le journal ne doit jamais casser l'affichage : on ignore l'échec d'écriture.
  }
}

export type ServiceRunSummary = {
  service: string;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  lastDetail: string | null;
  attempts24h: number;
  failures24h: number;
};

const iso = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : typeof v === "string" && v ? new Date(v).toISOString() : null);

/** Résumé par service : dernière tentative, dernière réussite, dernière erreur et volume sur 24 h. */
export async function serviceRunSummaries(): Promise<Map<string, ServiceRunSummary>> {
  const d = await db();
  const rows = await d.query<Record<string, unknown>>(
    `SELECT s.service,
            s.last_attempt, s.last_success, s.last_error_at, s.attempts_24h, s.failures_24h,
            (SELECT error FROM service_runs e WHERE e.service = s.service AND e.ok = FALSE ORDER BY e.at DESC, e.id DESC LIMIT 1) AS last_error,
            (SELECT detail FROM service_runs t WHERE t.service = s.service AND t.detail IS NOT NULL ORDER BY t.at DESC, t.id DESC LIMIT 1) AS last_detail
       FROM (
         SELECT service,
                max(at) AS last_attempt,
                max(at) FILTER (WHERE ok) AS last_success,
                max(at) FILTER (WHERE NOT ok) AS last_error_at,
                count(*) FILTER (WHERE at > now() - interval '24 hours')::int AS attempts_24h,
                count(*) FILTER (WHERE NOT ok AND at > now() - interval '24 hours')::int AS failures_24h
           FROM service_runs GROUP BY service
       ) s`,
  );
  const out = new Map<string, ServiceRunSummary>();
  for (const r of rows) {
    out.set(String(r.service), {
      service: String(r.service),
      lastAttemptAt: iso(r.last_attempt),
      lastSuccessAt: iso(r.last_success),
      lastErrorAt: iso(r.last_error_at),
      lastError: typeof r.last_error === "string" ? r.last_error : null,
      lastDetail: typeof r.last_detail === "string" ? r.last_detail : null,
      attempts24h: Number(r.attempts_24h ?? 0),
      failures24h: Number(r.failures_24h ?? 0),
    });
  }
  return out;
}
