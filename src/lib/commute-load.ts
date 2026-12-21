import "server-only";
import { commuteSettings, parisMoment, plannedAdvice, realAdvice, rideMinutes, servesLeg, type CommuteLeg, type CommuteSnapshot, type LegSnapshot } from "./commute";
import { defaultDaySchedule } from "./habitual";
import { loadDayTypes } from "./planner/days";
import { dayType, type DayType } from "./planner/daytype";
import { PRIM_SOURCE, stopMonitoring, type StopMonitoring } from "./services/prim";
import { todayParis } from "./time";

/** Début du créneau « travail » du planning habituel (DAILY_HABITUAL_SCHEDULE), s'il est configuré. */
function habitualWorkStart(date: string): string | null {
  const work = defaultDaySchedule({ date, kind: "work", label: "Travail", reasons: [] }).find((e) => e.category === "work");
  return work?.start ?? null;
}

function legSnapshot(leg: CommuteLeg, minutesPerStop: number, live: StopMonitoring, now: Date): LegSnapshot {
  const departures = live.ok
    ? live.departures
        .filter((d) => servesLeg(d.destinationIndex, leg.fromIndex, leg.toIndex) && Date.parse(d.at) >= now.getTime() - 30_000)
        .slice(0, 4)
        .map((d) => ({ at: d.at, destination: d.destination, realtime: d.realtime }))
    : [];
  return { ...leg, rideMinutes: rideMinutes(leg.stops, minutesPerStop), departures, live: live.ok ? { ok: true, fetchedAt: live.fetchedAt } : { ok: false, message: live.message } };
}

/** Trajet du jour : deux sens, prochains passages réels et conseil de départ (jours de travail seulement). */
export async function loadCommute(now: Date = new Date()): Promise<CommuteSnapshot> {
  const date = todayParis(now);
  const settings = commuteSettings(process.env, habitualWorkStart(date));
  let day: DayType;
  try {
    day = (await loadDayTypes(date, date)).get(date) ?? dayType(date, { schoolCourseDays: new Set(), schoolPeriods: [], leaves: [] });
  } catch {
    day = dayType(date, { schoolCourseDays: new Set(), schoolPeriods: [], leaves: [] });
  }

  const legs: LegSnapshot[] = [];
  if (settings.legs) {
    const [aller, retour] = settings.legs;
    const [liveFrom, liveTo] = await Promise.all([stopMonitoring(settings.refs.from), stopMonitoring(settings.refs.to)]);
    legs.push(legSnapshot(aller, settings.minutesPerStop, liveFrom, now), legSnapshot(retour, settings.minutesPerStop, liveTo, now));
  }

  let advice: CommuteSnapshot["advice"] = null;
  const plan = day.kind === "work" && settings.legs ? plannedAdvice(settings, settings.legs[0]) : null;
  if (plan && settings.homeWalk !== null) {
    const aller = legs[0];
    const passed = (parisMoment(now)?.minutes ?? 0) > plan.arrival;
    advice = { planned: plan, passed, real: !passed && aller?.departures.length ? realAdvice(plan, settings.homeWalk, aller.departures, now) : null };
  }

  const { legs: _legs, refs: _refs, ...rest } = settings;
  void _legs;
  void _refs;
  return {
    generatedAt: now.toISOString(),
    configured: Boolean(settings.legs),
    legs,
    day: { date, kind: day.kind, label: day.label },
    settings: rest,
    advice,
    source: { ...PRIM_SOURCE },
  };
}
