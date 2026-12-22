import { LINE8, stationIndex, stationRef, tripConfig, type Trip } from "./line8";
import type { DayKind } from "./planner/daytype";
import { TZ } from "./time";

/**
 * Trajet domicile ↔ travail sur la ligne 8 : sens de circulation, durée estimée et heure de départ conseillée.
 * Fonctions pures (aucun accès réseau) : utilisables côté serveur comme côté client.
 * Toutes les valeurs personnelles viennent de variables d'environnement serveur, jamais du code.
 */

type Env = Record<string, string | undefined>;

export type LegId = "aller" | "retour";

export type CommuteLeg = {
  id: LegId;
  label: string;
  from: string;
  to: string;
  fromIndex: number;
  toIndex: number;
  /** Terminus vers lequel roulent les rames utiles (direction affichée sur les quais). */
  terminus: string;
  /** Nombre d'inter-stations parcourues. */
  stops: number;
};

/** Terminus de la direction à prendre pour aller de la station d'index `from` à celle d'index `to`. */
export function directionTerminus(from: number, to: number): string {
  return to > from ? LINE8[LINE8.length - 1] : LINE8[0];
}

/** Aller (matin, DAILY_TRIP_FROM → DAILY_TRIP_TO) et retour (soir, sens inverse). Null si le trajet n'est pas configuré. */
/** Trajet affiché sur le plan de la ligne, d'après les sens calculés. */
export function tripOf(legs: Array<{ from: string; to: string; fromIndex: number; toIndex: number }> | null | undefined): Trip | null {
  const l = legs?.[0];
  return l ? { from: l.from, to: l.to, range: [Math.min(l.fromIndex, l.toIndex), Math.max(l.fromIndex, l.toIndex)] } : null;
}

export function commuteLegs(env: Env = process.env): [CommuteLeg, CommuteLeg] | null {
  const trip = tripConfig(env);
  if (!trip) return null;
  const a = stationIndex(trip.from);
  const b = stationIndex(trip.to);
  const leg = (id: LegId, label: string, from: number, to: number): CommuteLeg => ({
    id,
    label,
    from: LINE8[from],
    to: LINE8[to],
    fromIndex: from,
    toIndex: to,
    terminus: directionTerminus(from, to),
    stops: Math.abs(to - from),
  });
  return [leg("aller", "Aller (matin)", a, b), leg("retour", "Retour (soir)", b, a)];
}

/**
 * Une rame dont le terminus est `destinationIndex` dessert-elle `to` en partant de `from` ?
 * Elle doit rouler dans le bon sens et ne pas s'arrêter avant la station d'arrivée (missions partielles).
 */
export function servesLeg(destinationIndex: number, from: number, to: number): boolean {
  if (destinationIndex < 0 || from === to) return false;
  return to > from ? destinationIndex >= to : destinationIndex <= to;
}

export type CommuteSettings = {
  legs: [CommuteLeg, CommuteLeg] | null;
  /** Heure d'arrivée visée au travail (HH:MM), null si inconnue. */
  workStart: string | null;
  workStartSource: "env" | "habitual" | null;
  homeWalk: number | null;
  workWalk: number | null;
  margin: number;
  minutesPerStop: number;
  /** Identifiants d'arrêt PRIM des deux stations (non secrets, mais jamais requis côté client). */
  refs: { from: string | null; to: string | null };
  primKey: boolean;
  /** Variables à définir pour obtenir un conseil complet. */
  missing: string[];
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MONITORING_REF = /^STIF:[A-Za-z]+:[A-Za-z]*:\d+:$/;

function envNumber(env: Env, name: string, min: number, max: number): number | null {
  const raw = env[name]?.trim();
  if (!raw) return null;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/**
 * Configuration du trajet. `habitualWorkStart` : début du créneau « travail » du planning habituel
 * (DAILY_HABITUAL_SCHEDULE), utilisé si DAILY_WORK_START n'est pas défini.
 */
export function commuteSettings(env: Env = process.env, habitualWorkStart?: string | null): CommuteSettings {
  const legs = commuteLegs(env);
  const envStart = env.DAILY_WORK_START?.trim();
  const workStart = envStart && HHMM.test(envStart) ? envStart : habitualWorkStart && HHMM.test(habitualWorkStart) ? habitualWorkStart : null;
  const workStartSource = envStart && HHMM.test(envStart) ? "env" : workStart ? "habitual" : null;
  const homeWalk = envNumber(env, "DAILY_HOME_WALK_MINUTES", 0, 120);
  const workWalk = envNumber(env, "DAILY_WORK_WALK_MINUTES", 0, 120);
  const margin = envNumber(env, "DAILY_COMMUTE_MARGIN_MINUTES", 0, 60) ?? 5;
  const minutesPerStop = envNumber(env, "DAILY_METRO_MINUTES_PER_STOP", 0.5, 10) ?? 1.6;
  const ref = (name: string) => {
    const v = env[name]?.trim();
    return v && MONITORING_REF.test(v) ? v : null;
  };
  const refs = { from: ref("DAILY_TRIP_FROM_REF") ?? (legs ? stationRef(legs[0].fromIndex) : null), to: ref("DAILY_TRIP_TO_REF") ?? (legs ? stationRef(legs[0].toIndex) : null) };
  const missing: string[] = [];
  if (!legs) missing.push("DAILY_TRIP_FROM", "DAILY_TRIP_TO");
  if (!workStart) missing.push("DAILY_WORK_START");
  if (homeWalk === null) missing.push("DAILY_HOME_WALK_MINUTES");
  if (workWalk === null) missing.push("DAILY_WORK_WALK_MINUTES");
  return { legs, workStart, workStartSource, homeWalk, workWalk, margin, minutesPerStop, refs, primKey: Boolean(env.DAILY_PRIM_API_KEY?.trim()), missing };
}

/** Durée estimée en métro (minutes entières, arrondies au supérieur). C'est une estimation, pas un horaire. */
export function rideMinutes(stops: number, minutesPerStop: number): number {
  return Math.ceil(stops * minutesPerStop);
}

export const toClock = (minutes: number): string => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

const clockToMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export type PlannedAdvice = {
  /** Métro à prendre au plus tard (minutes depuis minuit, heure de Paris). */
  latestTrain: number;
  /** Heure à laquelle quitter la maison (minutes depuis minuit). */
  leaveHome: number;
  ride: number;
  arrival: number;
};

/**
 * Conseil estimé : arrivée visée − marche station → travail − marge − trajet en métro = dernier métro ;
 * dernier métro − marche domicile → station = départ de la maison. Null si une donnée manque.
 */
export function plannedAdvice(s: Pick<CommuteSettings, "workStart" | "homeWalk" | "workWalk" | "margin" | "minutesPerStop">, leg: CommuteLeg): PlannedAdvice | null {
  if (!s.workStart || s.homeWalk === null || s.workWalk === null) return null;
  const arrival = clockToMinutes(s.workStart);
  const ride = rideMinutes(leg.stops, s.minutesPerStop);
  const latestTrain = arrival - s.workWalk - s.margin - ride;
  return { latestTrain, leaveHome: latestTrain - s.homeWalk, ride, arrival };
}

const parisDate = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const parisClock = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

/** Date (AAAA-MM-JJ) et minutes depuis minuit à Paris d'un instant. */
export function parisMoment(at: Date | string): { date: string; minutes: number } | null {
  const d = typeof at === "string" ? new Date(at) : at;
  if (Number.isNaN(d.getTime())) return null;
  const [h, m] = parisClock.format(d).split(":").map(Number);
  return { date: parisDate.format(d), minutes: (h % 24) * 60 + m };
}

export type LiveDeparture = { at: string; destination: string; realtime: boolean };

export type RealAdvice =
  | { kind: "train"; train: LiveDeparture; leaveHome: number; trainAt: number }
  | { kind: "late"; message: string }
  | { kind: "beyond"; message: string };

/**
 * Conseil à partir des prochains passages réels : le dernier métro qu'on peut encore attraper
 * (départ ≥ maintenant + marche domicile → station) et qui part au plus tard à l'heure du dernier métro estimé.
 * « beyond » : les passages publiés ne couvrent pas encore l'heure utile (trop tôt) ; « late » : plus aucun métro à temps.
 */
export function realAdvice(plan: PlannedAdvice, homeWalk: number, departures: LiveDeparture[], now: Date): RealAdvice | null {
  const nowP = parisMoment(now);
  if (!nowP) return null;
  const items = departures
    .map((d) => ({ d, p: parisMoment(d.at) }))
    .filter((x): x is { d: LiveDeparture; p: { date: string; minutes: number } } => Boolean(x.p) && x.p!.date === nowP.date)
    .sort((a, b) => a.p.minutes - b.p.minutes);
  if (nowP.minutes + homeWalk > plan.latestTrain) return { kind: "late", message: "Plus aucun métro ne permet d'arriver à l'heure, même en partant maintenant." };
  if (!items.length) return null;
  const reachable = items.filter((x) => x.p.minutes >= nowP.minutes + homeWalk && x.p.minutes <= plan.latestTrain);
  const last = reachable[reachable.length - 1];
  if (last && items[items.length - 1].p.minutes > plan.latestTrain) {
    return { kind: "train", train: last.d, trainAt: last.p.minutes, leaveHome: last.p.minutes - homeWalk };
  }
  if (items[items.length - 1].p.minutes <= plan.latestTrain) {
    return { kind: "beyond", message: "Les prochains passages publiés ne vont pas encore jusqu'à l'heure utile : l'heure conseillée reste une estimation." };
  }
  return { kind: "late", message: "Aucun des prochains métros ne permet d'arriver à l'heure." };
}

/** « dans X min » d'un passage, arrondi à la minute inférieure ; « à quai » sous 30 s. */
export function minutesAway(at: string, now: Date): number | null {
  const t = Date.parse(at);
  if (Number.isNaN(t)) return null;
  return Math.floor((t - now.getTime()) / 60000);
}

export function awayLabel(at: string, now: Date): string {
  const m = minutesAway(at, now);
  if (m === null) return "";
  if (m <= 0) return "à l'approche";
  return `dans ${m} min`;
}

/** Données du trajet envoyées à l'interface (aucun secret : ni clé PRIM, ni identifiant d'arrêt). */
export type LegSnapshot = CommuteLeg & {
  rideMinutes: number;
  /** Prochains passages utiles dans ce sens (au plus 4), déjà filtrés. */
  departures: LiveDeparture[];
  live: { ok: true; fetchedAt: string } | { ok: false; message: string };
};

export type CommuteSnapshot = {
  generatedAt: string;
  configured: boolean;
  legs: LegSnapshot[];
  day: { date: string; kind: DayKind; label: string };
  settings: { workStart: string | null; workStartSource: CommuteSettings["workStartSource"]; homeWalk: number | null; workWalk: number | null; margin: number; minutesPerStop: number; primKey: boolean; missing: string[] };
  /** Conseil de départ du matin : null en dehors des jours de travail ou si une donnée manque. */
  advice: { planned: PlannedAdvice; real: RealAdvice | null; /** L'heure d'arrivée visée est déjà passée aujourd'hui. */ passed: boolean } | null;
  source: { name: string; url: string };
};
