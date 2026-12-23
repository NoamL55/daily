import "server-only";
import { parisInstant } from "../../components/sections/agenda/shared";
import { databaseConfigured } from "../db/client";
import { storedCourses } from "../myges/sync";
import { officialVacations } from "../school-holidays";
import { addDays } from "../time";
import { buildAgenda, type AgendaEntry } from "./agenda";
import { dayInputsFromEntries } from "./compose";
import { dayType, type DayType } from "./daytype";
import { listItems } from "./repo";
import { parseWeekRhythm } from "./rhythm";

/** Rythme de la semaine lu dans DAILY_WEEK_RHYTHM (défaut : lundi–vendredi travail). */
export function weekRhythm() {
  return parseWeekRhythm(process.env.DAILY_WEEK_RHYTHM);
}

/** Types de journée de [from, to] calculés à partir d'entrées d'agenda déjà chargées (même règle partout). */
export function dayTypesFromEntries(from: string, to: string, entries: AgendaEntry[]): Map<string, DayType> {
  const inputs = dayInputsFromEntries(entries, weekRhythm().rhythm);
  // Les vacances posées par le propriétaire passent avant le calendrier officiel.
  inputs.vacations = [...(inputs.vacations ?? []), ...officialVacations(from, to)];
  const out = new Map<string, DayType>();
  for (let d = from; d <= to; d = addDays(d, 1)) out.set(d, dayType(d, inputs));
  return out;
}

/**
 * Type de chaque journée de [from, to] (dates AAAA-MM-JJ incluses) : férié, congé, école, travail, vacances ou repos.
 * Sans base de données, seuls les fériés et le rythme de semaine sont connus.
 * (Planning et agenda passent par loadDays de day.ts, qui applique exactement la même règle.)
 */
export async function loadDayTypes(from: string, to: string): Promise<Map<string, DayType>> {
  let entries: AgendaEntry[] = [];
  if (databaseConfigured()) {
    try {
      const start = parisInstant(from);
      const end = parisInstant(addDays(to, 1));
      const [courses, items] = await Promise.all([storedCourses(start, end), listItems(start, end, { includeUndated: false })]);
      entries = buildAgenda(courses, items, start, end);
    } catch {
      // Base indisponible : on garde fériés et rythme de semaine.
    }
  }
  return dayTypesFromEntries(from, to, entries);
}
