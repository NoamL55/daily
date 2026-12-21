import "server-only";
import { databaseConfigured } from "../db/client";
import { storedCourses } from "../myges/sync";
import { addDays } from "../time";
import { dayType, type DayInputs, type DayType } from "./daytype";
import { listItems } from "./repo";

const parisDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });
const dayOf = (iso: string) => parisDay.format(new Date(iso));

/**
 * Type de chaque journée de [from, to] (dates AAAA-MM-JJ incluses) : férié, congé, école, travail ou repos.
 * Sans base de données, seuls les fériés et le rythme de semaine sont connus.
 */
export async function loadDayTypes(from: string, to: string): Promise<Map<string, DayType>> {
  const inputs: DayInputs = { schoolCourseDays: new Set(), schoolPeriods: [], leaves: [] };
  if (databaseConfigured()) {
    try {
      const start = new Date(`${addDays(from, -1)}T00:00:00Z`);
      const end = new Date(`${addDays(to, 2)}T00:00:00Z`);
      const [courses, items] = await Promise.all([storedCourses(start, end), listItems(new Date(`${addDays(from, -400)}T00:00:00Z`), end, { includeUndated: false })]);
      for (const c of courses) if (c.status !== "cancelled") inputs.schoolCourseDays.add(dayOf(c.startAt));
      for (const i of items) {
        if ((i.kind !== "leave" && i.kind !== "school-period") || !i.startAt) continue;
        const range = { from: dayOf(i.startAt), to: dayOf(i.endAt ?? i.startAt), label: i.title };
        (i.kind === "leave" ? inputs.leaves : inputs.schoolPeriods).push(range);
      }
    } catch {
      // Base indisponible : on garde fériés et rythme de semaine.
    }
  }
  const out = new Map<string, DayType>();
  for (let d = from; d <= to; d = addDays(d, 1)) out.set(d, dayType(d, inputs));
  return out;
}
