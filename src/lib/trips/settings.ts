import { z } from "zod";
import { LINE8, stationIndex } from "../line8";

/**
 * Réglages privés des trajets, du réveil et des briefings du soir et du matin.
 * Enregistrés en base depuis Réglages › Trajets ; les variables DAILY_* servent de valeurs de départ.
 * Module pur, utilisable côté navigateur : aucune valeur personnelle n'est écrite ici.
 */
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure attendue (HH:MM)");
const minutes = (max: number) => z.number().int().min(0).max(max).nullable().default(null);
const station = z.enum(LINE8).nullable().default(null);
/** `walk` : porte à station ; `total` : durée complète, pour un lieu qui n'est pas sur la ligne 8. */
const Place = z.object({ station, walk: minutes(120) });
const Destination = Place.extend({ total: minutes(300) });

export const TripSettingsSchema = z.object({
  home: Place.prefault({}),
  work: Destination.prefault({}),
  school: Destination.prefault({}),
  custom: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), label: z.string().trim().min(1).max(60), from: Place.prefault({}), to: Destination.prefault({}) })).max(5).default([]),
  workStart: hhmm.nullable().default(null),
  workEnd: hhmm.nullable().default(null),
  margin: z.number().int().min(0).max(60).default(5),
  /** Temps entre l'entrée de la station et le quai. */
  access: z.number().int().min(0).max(30).default(0),
  minutesPerStop: z.number().min(0.5).max(10).default(1.6),
  prep: z.object({ mode: z.enum(["short", "normal", "calm"]).default("normal"), short: z.number().int().min(5).max(180).default(20), normal: z.number().int().min(5).max(180).default(25), calm: z.number().int().min(5).max(180).default(30) }).prefault({}),
  sleepHours: z.number().min(4).max(12).default(8),
  /** Minutes ajoutées quand une perturbation confirmée touche une partie du trajet. */
  disruptionExtra: z.number().int().min(0).max(120).default(10),
  evening: z.object({ enabled: z.boolean().default(true), time: hhmm.refine((v) => v >= "17:00", "Entre 17:00 et 23:59").default("21:00") }).prefault({}),
  /** Alerte du matin si le départ avance d'au moins `threshold` minutes par rapport à la veille. */
  morning: z.object({ enabled: z.boolean().default(true), threshold: z.number().int().min(1).max(60).default(5) }).prefault({}),
  leaveAlert: z.object({ enabled: z.boolean().default(false), before: z.number().int().min(1).max(60).default(10) }).prefault({}),
  /** Dépose un résumé quotidien dans le dépôt privé, pour ChatGPT quand il ne peut pas appeler DAILY. */
  shareSnapshot: z.boolean().default(false),
});
export type TripSettings = z.infer<typeof TripSettingsSchema>;
export type TripPlace = { station: (typeof LINE8)[number] | null; walk: number | null; total?: number | null };
export const DEFAULT_TRIP_SETTINGS: TripSettings = TripSettingsSchema.parse({});

type Env = Record<string, string | undefined>;
const num = (env: Env, name: string, max: number) => {
  const raw = env[name]?.trim();
  const n = raw ? Number(raw.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};
const time = (v: string | null | undefined) => (v && hhmm.safeParse(v).success ? v : null);

/** Valeurs de départ tirées des variables d'environnement, tant que rien n'est enregistré en base. */
export function settingsFromEnv(env: Env, habitual?: { start?: string; end?: string } | null): TripSettings {
  const at = (name: string) => LINE8[stationIndex(env[name])] ?? null;
  const round = (v: number | null) => (v === null ? null : Math.round(v));
  return TripSettingsSchema.parse({
    home: { station: at("DAILY_TRIP_FROM"), walk: round(num(env, "DAILY_HOME_WALK_MINUTES", 120)) },
    work: { station: at("DAILY_TRIP_TO"), walk: round(num(env, "DAILY_WORK_WALK_MINUTES", 120)) },
    workStart: time(env.DAILY_WORK_START?.trim()) ?? time(habitual?.start),
    workEnd: time(habitual?.end),
    margin: round(num(env, "DAILY_COMMUTE_MARGIN_MINUTES", 60)) ?? undefined,
    minutesPerStop: Math.max(0.5, num(env, "DAILY_METRO_MINUTES_PER_STOP", 10) ?? 1.6),
  });
}

/** Traduit les réglages enregistrés vers les variables lues par le moteur de trajet (commute.ts). */
export function toCommuteEnv(s: TripSettings, env: Env): Env {
  const text = (v: string | number | null) => (v === null ? undefined : String(v));
  // Un identifiant d'arrêt saisi à la main ne vaut que pour la station qu'il décrit.
  const same = (name: string, station: string | null) => LINE8[stationIndex(env[name])] === station;
  return {
    DAILY_PRIM_API_KEY: env.DAILY_PRIM_API_KEY,
    DAILY_TRIP_FROM: text(s.home.station),
    DAILY_TRIP_TO: text(s.work.station),
    DAILY_TRIP_FROM_REF: same("DAILY_TRIP_FROM", s.home.station) ? env.DAILY_TRIP_FROM_REF : undefined,
    DAILY_TRIP_TO_REF: same("DAILY_TRIP_TO", s.work.station) ? env.DAILY_TRIP_TO_REF : undefined,
    DAILY_WORK_START: text(s.workStart),
    DAILY_HOME_WALK_MINUTES: s.home.walk === null ? undefined : String(s.home.walk + s.access),
    DAILY_WORK_WALK_MINUTES: text(s.work.walk),
    DAILY_COMMUTE_MARGIN_MINUTES: String(s.margin),
    DAILY_METRO_MINUTES_PER_STOP: String(s.minutesPerStop),
  };
}
