import { entriesToSchedule, entryOnDay, parisDate, parisHHMM, parisInstant } from "../../components/sections/agenda/shared";
import type { Match } from "../football/types";
import { defaultDaySchedule, mergeDayDefaults } from "../habitual";
import type { ScheduleEvent } from "../schema/briefing";
import type { AgendaEntry } from "./agenda";
import type { DayInputs, DayType } from "./daytype";
import type { WeekRhythm } from "./rhythm";

/**
 * Composition d'une journée à partir de toutes les sources (fonctions pures, testées) :
 * cours MyGES et éléments du planificateur (déjà présents dans `base`), créneaux du briefing,
 * journée par défaut (type de jour : férié, congé, école, travail, vacances…) et matchs du PSG (option).
 * Planning, agenda et accueil passent tous par ici : une même date donne partout le même contenu.
 */

const PERIOD_KINDS = new Set(["leave", "school-period", "work-period", "vacation"]);
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Dernier jour (Paris) touché par une entrée : une fin à minuit pile ne déborde pas sur le lendemain. */
function lastDay(e: AgendaEntry): string {
  if (!e.start) return parisDate(e.due!);
  if (!e.end) return parisDate(e.start);
  const end = parisDate(new Date(Date.parse(e.end) - (e.allDay ? 0 : 1)));
  const start = parisDate(e.start);
  return end < start ? start : end;
}

/** Entrées du type de jour : jours de cours MyGES et périodes posées dans le planificateur. */
export function dayInputsFromEntries(entries: AgendaEntry[], rhythm?: WeekRhythm): DayInputs {
  const inputs: Required<Pick<DayInputs, "schoolCourseDays" | "schoolPeriods" | "leaves" | "workPeriods" | "vacations">> & { rhythm?: WeekRhythm } = {
    schoolCourseDays: new Set(),
    schoolPeriods: [],
    leaves: [],
    workPeriods: [],
    vacations: [],
    rhythm,
  };
  for (const e of entries) {
    if (e.status === "cancelled") continue;
    if (e.source === "myges" && e.start) inputs.schoolCourseDays.add(parisDate(e.start));
    if (e.source !== "manual" || !e.kind || !PERIOD_KINDS.has(e.kind) || !e.start) continue;
    const range = { from: parisDate(e.start), to: lastDay(e), label: e.title };
    if (e.kind === "leave") inputs.leaves.push(range);
    else if (e.kind === "school-period") inputs.schoolPeriods.push(range);
    else if (e.kind === "work-period") inputs.workPeriods.push(range);
    else inputs.vacations.push(range);
  }
  return inputs;
}

const SCHEDULE_TO_AGENDA: Record<ScheduleEvent["category"], AgendaEntry["category"]> = {
  work: "work",
  school: "school",
  rest: "holiday",
  appointment: "appointment",
  personal: "personal",
  other: "personal",
};

/** Créneau du briefing ou de la journée par défaut → entrée d'agenda (journée entière s'il n'a pas d'horaire). */
export function scheduleToEntry(date: string, ev: ScheduleEvent, source: "briefing" | "default"): AgendaEntry {
  const timed = Boolean(ev.start);
  const start = timed ? parisInstant(date, ev.start!) : parisInstant(date);
  const end = timed ? (ev.end ? parisInstant(date, ev.end) : null) : parisInstant(date, "23:59");
  return {
    key: `${source}:${date}:${ev.id}`,
    source,
    id: ev.id,
    title: ev.title,
    category: SCHEDULE_TO_AGENDA[ev.category],
    scheduleCategory: ev.category,
    confirmation: ev.status,
    start: start.toISOString(),
    end: end && end.getTime() >= start.getTime() ? end.toISOString() : null,
    allDay: !timed,
    due: null,
    location: ev.location,
    status: ev.status === "cancelled" ? "cancelled" : undefined,
    priority: ev.priority === "high" ? "high" : undefined,
    notes: ev.description ? [ev.description] : undefined,
  };
}

const startOf = (e: AgendaEntry) => (e.start && !e.allDay ? parisHHMM(e.start) : null);
const scheduleCategoryOf = (e: AgendaEntry): ScheduleEvent["category"] =>
  e.scheduleCategory ?? (e.category === "school" ? "school" : e.category === "work" ? "work" : e.category === "appointment" ? "appointment" : e.category === "holiday" ? "rest" : e.category === "task" ? "other" : "personal");

/**
 * Un créneau du briefing double-t-il une entrée déjà connue ? Identité stable :
 * même intitulé (au même horaire, ou sans horaire), ou même horaire et même catégorie.
 * Un créneau « école » sans horaire est un doublon dès que MyGES publie des cours ce jour.
 */
export function duplicates(ev: ScheduleEvent, known: AgendaEntry[]): boolean {
  const title = norm(ev.title);
  const start = ev.start ?? null;
  if (ev.category === "school" && !start && known.some((e) => e.source === "myges" && e.status !== "cancelled")) return true;
  return known.some((e) => {
    const s = startOf(e);
    const sameTitle = norm(e.title) === title || (title.length > 3 && norm(e.title).includes(title)) || (norm(e.title).length > 3 && title.includes(norm(e.title)));
    if (sameTitle && (s === start || !start || !s)) return true;
    return Boolean(start) && s === start && scheduleCategoryOf(e) === ev.category;
  });
}

/**
 * Contenu d'une journée : `base` (entrées MyGES, planificateur, football qui touchent ce jour), puis les créneaux du briefing
 * qui ne doublent rien, puis la journée par défaut si aucun créneau du même type n'existe déjà.
 */
export function composeDay(date: string, base: AgendaEntry[], briefing: ScheduleEvent[] | null, day: DayType | undefined): AgendaEntry[] {
  const out = base.filter((e) => entryOnDay(e, date));
  for (const ev of briefing ?? []) {
    if (!duplicates(ev, out)) out.push(scheduleToEntry(date, ev, "briefing"));
  }
  if (day) {
    const hasCourses = out.some((e) => e.source === "myges" && e.status !== "cancelled");
    const current = entriesToSchedule(out, date);
    const merged = mergeDayDefaults(current, defaultDaySchedule(day, hasCourses));
    for (const ev of merged.slice(current.length)) out.push(scheduleToEntry(date, ev, "default"));
  }
  return sortEntries(out);
}

export const sortEntries = (list: AgendaEntry[]) => [...list].sort((a, b) => Date.parse(a.start ?? a.due ?? "9999") - Date.parse(b.start ?? b.due ?? "9999") || a.key.localeCompare(b.key));

/** Matchs du PSG → entrées d'agenda (loisir, 2 h par défaut, statut du fournisseur jamais réinterprété). */
export function footballToEntries(matches: Match[]): AgendaEntry[] {
  const seen = new Set<string>();
  const out: AgendaEntry[] = [];
  for (const m of matches) {
    if (seen.has(m.id) || Number.isNaN(Date.parse(m.kickoff))) continue;
    seen.add(m.id);
    const start = new Date(m.kickoff);
    out.push({
      key: `football:${m.provider}:${m.id}`,
      source: "football",
      id: m.id,
      title: `${m.home.name} – ${m.away.name}`,
      category: "leisure",
      start: start.toISOString(),
      end: new Date(start.getTime() + 2 * 3600_000).toISOString(),
      allDay: false,
      due: null,
      location: [m.venue, m.city].filter(Boolean).join(", ") || undefined,
      subject: m.competition.name,
      status: m.status === "postponed" || m.status === "cancelled" ? "cancelled" : undefined,
      notes: [`${m.competition.name}${m.score ? ` · score ${m.score.home}-${m.score.away}` : ""} (fournisseur sportif, fin estimée à 2 h)`],
    });
  }
  return out;
}
