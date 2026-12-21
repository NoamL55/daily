import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ScheduleEvent } from "@/lib/schema/briefing";
import { habitualSchedule } from "@/lib/habitual";
import { eventDuration, nextEvent, phaseOf, sortEvents } from "@/lib/schedule";
import { addDays, formatDuration, formatLongDate, formatTime, freshnessOf, parisParts, relativeTime, toMinutes, todayParis, weekdayOf } from "@/lib/time";

describe("todayParis", () => {
  it("donne la date de Paris et non la date UTC (heure d'hiver, UTC+1)", () => {
    expect(todayParis(new Date("2026-12-20T22:59:59Z"))).toBe("2026-12-20");
    expect(todayParis(new Date("2026-12-20T23:00:00Z"))).toBe("2026-12-21");
    expect(todayParis(new Date("2026-12-21T12:00:00Z"))).toBe("2026-12-21");
  });
  it("tient compte de l'heure d'été (UTC+2)", () => {
    expect(todayParis(new Date("2026-06-30T21:59:59Z"))).toBe("2026-06-30");
    expect(todayParis(new Date("2026-06-30T22:00:00Z"))).toBe("2026-07-01");
  });
  it("passe correctement d'une année à l'autre", () => {
    expect(todayParis(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
  it("renvoie par défaut une date au format AAAA-MM-JJ", () => {
    expect(todayParis()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("outils de date", () => {
  it("parisParts donne l'heure, les minutes et le jour de la semaine à Paris", () => {
    expect(parisParts(new Date("2026-12-21T07:05:00Z"))).toEqual({ hour: 8, minute: 5, minutes: 485, weekday: 1 });
    // Minuit à Paris : l'heure vaut 0 (et non 24) et le jour a déjà changé.
    expect(parisParts(new Date("2026-12-20T23:00:00Z"))).toEqual({ hour: 0, minute: 0, minutes: 0, weekday: 1 });
    expect(parisParts(new Date("2026-12-20T22:59:00Z"))).toEqual({ hour: 23, minute: 59, minutes: 1439, weekday: 0 });
  });
  it("weekdayOf et addDays", () => {
    expect(weekdayOf("2026-12-21")).toBe(1);
    expect(weekdayOf("2026-12-26")).toBe(6);
    expect(weekdayOf("2026-12-27")).toBe(0);
    expect(addDays("2026-12-21", -1)).toBe("2026-12-20");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30"); // changement d'heure
    expect(addDays("2026-12-21", 0)).toBe("2026-12-21");
  });
  it("toMinutes, formatDuration, formatTime, formatLongDate", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(toMinutes("00:00")).toBe(0);
    expect(toMinutes(undefined)).toBeNull();
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(120)).toBe("2 h");
    expect(formatDuration(125)).toBe("2 h 05");
    expect(formatTime("2026-12-21T08:00:00+01:00")).toBe("08:00");
    expect(formatTime("2026-12-21T20:15:00Z")).toBe("21:15");
    expect(formatTime("n'importe quoi")).toBe("");
    expect(formatTime(null)).toBe("");
    expect(formatLongDate("2026-12-21")).toBe("lundi 21 décembre 2026");
  });
});

describe("freshnessOf", () => {
  const now = new Date("2026-12-21T09:00:00+01:00");
  it("classe selon l'âge de la dernière vérification", () => {
    expect(freshnessOf("2026-12-21T08:50:00+01:00", 30, 120, now)).toBe("fresh");
    expect(freshnessOf("2026-12-21T08:00:00+01:00", 30, 120, now)).toBe("aging");
    expect(freshnessOf("2026-12-21T06:00:00+01:00", 30, 120, now)).toBe("stale");
    expect(freshnessOf("2026-12-20T09:00:00+01:00", 30, 120, now)).toBe("stale");
  });
  it("respecte les bornes incluses", () => {
    expect(freshnessOf("2026-12-21T08:30:00+01:00", 30, 120, now)).toBe("fresh");
    expect(freshnessOf("2026-12-21T08:29:59+01:00", 30, 120, now)).toBe("aging");
    expect(freshnessOf("2026-12-21T07:00:00+01:00", 30, 120, now)).toBe("aging");
    expect(freshnessOf("2026-12-21T06:59:59+01:00", 30, 120, now)).toBe("stale");
  });
  it("ne présente jamais comme fraîche une information sans date ou à la date illisible", () => {
    expect(freshnessOf(undefined, 30, 120, now)).toBe("unknown");
    expect(freshnessOf(null, 30, 120, now)).toBe("unknown");
    expect(freshnessOf("", 30, 120, now)).toBe("unknown");
    expect(freshnessOf("ce matin", 30, 120, now)).toBe("unknown");
  });
  it("relativeTime", () => {
    expect(relativeTime(undefined, now)).toBe("jamais");
    expect(relativeTime("???", now)).toBe("inconnu");
    expect(relativeTime("2026-12-21T08:59:50+01:00", now)).toBe("à l'instant");
    expect(relativeTime("2026-12-21T08:48:00+01:00", now)).toBe("il y a 12 min");
    expect(relativeTime("2026-12-21T06:00:00+01:00", now)).toBe("il y a 3 h");
    expect(relativeTime("2026-12-18T09:00:00+01:00", now)).toBe("il y a 3 j");
  });
});

describe("habitualSchedule", () => {
  // Planning fictif fourni par la configuration serveur (jamais dans le code).
  beforeAll(() => {
    process.env.DAILY_HABITUAL_SCHEDULE = JSON.stringify([
      { days: [1, 2, 3], start: "09:30", end: "17:30", title: "Entreprise", category: "work" },
      { days: [4, 5], title: "École", category: "school" },
    ]);
  });
  afterAll(() => {
    delete process.env.DAILY_HABITUAL_SCHEDULE;
  });
  it("sans configuration ou configuration invalide : aucun créneau", () => {
    const saved = process.env.DAILY_HABITUAL_SCHEDULE;
    process.env.DAILY_HABITUAL_SCHEDULE = "pas du json";
    expect(habitualSchedule("2026-12-21")).toEqual([]);
    delete process.env.DAILY_HABITUAL_SCHEDULE;
    expect(habitualSchedule("2026-12-21")).toEqual([]);
    process.env.DAILY_HABITUAL_SCHEDULE = saved;
  });
  const week = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]; // dimanche → samedi

  it("n'est jamais présenté comme confirmé : tout est « assumed »", () => {
    for (const date of week) for (const event of habitualSchedule(date)) expect(event.status).toBe("assumed");
    // Vérification sur une année entière.
    let date = "2026-01-01";
    for (let i = 0; i < 366; i++, date = addDays(date, 1)) {
      expect(habitualSchedule(date).every((e) => e.status === "assumed")).toBe(true);
    }
  });
  it("lundi à mercredi : travail 09:30-17:30", () => {
    for (const date of week.slice(1, 4)) {
      const events = habitualSchedule(date);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ category: "work", start: "09:30", end: "17:30" });
    }
  });
  it("jeudi et vendredi : école sans horaire inventé", () => {
    for (const date of week.slice(4, 6)) {
      const events = habitualSchedule(date);
      expect(events).toHaveLength(1);
      expect(events[0].category).toBe("school");
      expect(events[0].start).toBeUndefined();
      expect(events[0].end).toBeUndefined();
    }
  });
  it("week-end : rien", () => {
    expect(habitualSchedule(week[0])).toEqual([]);
    expect(habitualSchedule(week[6])).toEqual([]);
  });
});

describe("nextEvent et phases", () => {
  const ev = (id: string, start?: string, end?: string, status: ScheduleEvent["status"] = "confirmed"): ScheduleEvent => ({ id, start, end, title: id, category: "other", status });
  const events = [ev("soir", "19:00", "20:00"), ev("sans-heure"), ev("matin", "09:30", "12:00"), ev("annule", "12:30", "13:00", "cancelled"), ev("midi", "12:45", "13:15")];

  it("trie par heure de début, les événements sans horaire à la fin, sans modifier l'entrée", () => {
    expect(sortEvents(events).map((e) => e.id)).toEqual(["matin", "annule", "midi", "soir", "sans-heure"]);
    expect(events[0].id).toBe("soir");
  });
  it("renvoie le prochain événement strictement à venir", () => {
    expect(nextEvent(events, 8 * 60)?.id).toBe("matin");
    expect(nextEvent(events, 9 * 60 + 30)?.id).toBe("midi"); // 09:30 a commencé : ce n'est plus « le prochain »
    expect(nextEvent(events, 13 * 60)?.id).toBe("soir");
  });
  it("ignore les événements annulés et ceux sans horaire", () => {
    expect(nextEvent(events, 12 * 60)?.id).toBe("midi");
    expect(nextEvent(events, 19 * 60)).toBeNull();
    expect(nextEvent([ev("sans-heure")], 0)).toBeNull();
    expect(nextEvent([], 600)).toBeNull();
  });
  it("accepte un événement à 00:00 comme prochain événement en tout début de journée", () => {
    expect(nextEvent([ev("minuit", "00:00")], -1)?.id).toBe("minuit");
  });
  it("eventDuration", () => {
    expect(eventDuration(ev("a", "09:30", "17:30"))).toBe(480);
    expect(eventDuration(ev("a", "09:30"))).toBeNull();
    expect(eventDuration(ev("a", "10:00", "09:00"))).toBeNull();
  });
  it("phaseOf", () => {
    const matin = events[2];
    expect(phaseOf(matin, 8 * 60, true, "matin")).toBe("next");
    expect(phaseOf(matin, 8 * 60, true, "autre")).toBe("upcoming");
    expect(phaseOf(matin, 10 * 60, true, null)).toBe("current");
    expect(phaseOf(matin, 12 * 60, true, null)).toBe("past");
    expect(phaseOf(matin, 23 * 60, false, null)).toBe("upcoming"); // autre jour : jamais « passé »
    expect(phaseOf(events[1], 600, true, null)).toBe("untimed");
    expect(phaseOf(ev("sans-fin", "10:00"), 10 * 60 + 59, true, null)).toBe("current"); // durée d'une heure supposée
    expect(phaseOf(ev("sans-fin", "10:00"), 11 * 60, true, null)).toBe("past");
  });
});
