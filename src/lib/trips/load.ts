import "server-only";
import { loadBriefing } from "../briefings";
import { decrypt, encrypt } from "../crypto";
import { databaseConfigured } from "../db/client";
import { defaultDaySchedule } from "../habitual";
import { stationRef } from "../line8";
import { parisInstant } from "../notifications/policy";
import { readShabbat } from "../notifications/shabbat";
import { getState, setState } from "../notifications/store";
import { loadDay } from "../planner/day";
import { resetPrimCache, stopMonitoring } from "../services/prim";
import { todayParis } from "../time";
import { NO_IMPACT, planDay, planNow, routes, routeTime, type DayPlan, type Impact, type NowPlan } from "./plan";
import { settingsFromEnv, TripSettingsSchema, type TripSettings } from "./settings";

const KEY = "trips";

function envSettings(): TripSettings {
  const work = defaultDaySchedule({ date: todayParis(), kind: "work", label: "Travail", reasons: [] }).find((e) => e.category === "work");
  return settingsFromEnv(process.env, work ?? null);
}

/** Réglages enregistrés, sinon valeurs des variables d'environnement. */
export async function loadTripSettings(): Promise<TripSettings> {
  if (!databaseConfigured()) return envSettings();
  const parsed = TripSettingsSchema.safeParse(await getState(KEY).catch(() => null));
  return parsed.success ? parsed.data : envSettings();
}

export async function saveTripSettings(input: unknown): Promise<{ ok: true; settings: TripSettings } | { ok: false; errors: string[] }> {
  const parsed = TripSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`) };
  await setState(KEY, parsed.data);
  return { ok: true, settings: parsed.data };
}

/** Environnement complété par la clé enregistrée depuis les réglages (chiffrée en base). La variable du serveur l'emporte. */
export async function primEnv(): Promise<Record<string, string | undefined>> {
  if (process.env.DAILY_PRIM_API_KEY?.trim() || !databaseConfigured()) return process.env;
  try {
    const stored = await getState<{ value: string | null }>("prim-key");
    return stored?.value ? { ...process.env, DAILY_PRIM_API_KEY: decrypt(stored.value) } : process.env;
  } catch {
    return process.env;
  }
}

export async function savePrimKey(key: string | null): Promise<void> {
  await setState("prim-key", { value: key === null ? null : encrypt(key) });
  resetPrimCache();
}

/** Perturbation du briefing du jour, seulement si elle a été vérifiée depuis moins de 4 h. */
export async function currentImpact(s: TripSettings, now = new Date()): Promise<Impact> {
  const loaded = await loadBriefing(todayParis(now)).catch(() => null);
  const t = loaded?.ok ? loaded.value.briefing.transport : null;
  if (!t || now.getTime() - Date.parse(t.checkedAt) > 4 * 3600_000) return NO_IMPACT;
  const hit = t.disruptions.find((d) => d.impactOnTrip === "blocking") ?? t.disruptions.find((d) => d.impactOnTrip === "partial");
  if (!hit) return NO_IMPACT;
  return { kind: hit.impactOnTrip === "blocking" ? "blocking" : "partial", extra: hit.impactOnTrip === "blocking" ? 0 : s.disruptionExtra, text: hit.title };
}

/** Plan d'une journée. Ne dépend pas du briefing : reste disponible le soir même si celui du matin a échoué. */
export async function loadPlan(date: string, now = new Date(), settings?: TripSettings): Promise<DayPlan> {
  const s = settings ?? (await loadTripSettings());
  const [day, impact, shabbat] = await Promise.all([
    loadDay(date, { sync: false, football: false }),
    // Un trafic relevé aujourd'hui ne dit rien de demain.
    date === todayParis(now) ? currentImpact(s, now) : NO_IMPACT,
    databaseConfigured() ? readShabbat().catch(() => null) : null,
  ]);
  return planDay({ date, day: day.day, entries: day.entries, settings: s, at: (t) => parisInstant(date, t), impact, rest: shabbat?.windows });
}

export async function loadNow(routeId: string, now = new Date()): Promise<NowPlan | null> {
  const s = await loadTripSettings();
  const route = routes(s).find((r) => r.id === routeId);
  if (!route) return null;
  const t = routeTime(route, s);
  const [live, impact] = await Promise.all(["leg" in t && t.leg ? stopMonitoring(stationRef(t.leg.fromIndex), await primEnv()) : null, "leg" in t && t.leg ? currentImpact(s, now) : NO_IMPACT]);
  return planNow(route, s, now, live?.ok ? live.departures : null, impact);
}
