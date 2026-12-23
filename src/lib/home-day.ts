import type { PlannerItem } from "./planner/schema";
import type { Briefing } from "./schema/briefing";
import type { DayPlan } from "./trips/plan";
import { addDays, formatDay, todayParis } from "./time";

export type PriorityAction = { key: string; label: string; detail: string | null; href: string; late: boolean };
const DAY = 86_400_000;

/** Ce qui presse vraiment : en retard, dû sous deux jours ou priorité haute, puis les suggestions du briefing du jour. */
export function priorityActions(tasks: PlannerItem[], suggested: NonNullable<Briefing["actions"]>, now: Date, limit = 5): PriorityAction[] {
  const due = (t: PlannerItem) => (t.dueAt ? Date.parse(String(t.dueAt)) : null);
  const mine = tasks
    .filter((t) => { const d = due(t); return (d !== null && d < now.getTime() + 2 * DAY) || t.priority === "high" || t.priority === "urgent"; })
    .sort((a, b) => (due(a) ?? Infinity) - (due(b) ?? Infinity))
    .map((t) => {
      const d = due(t);
      const late = d !== null && d < now.getTime();
      return { key: t.id, label: t.title, detail: d === null ? "Priorité haute" : late ? `En retard, prévu ${formatDay(new Date(d).toISOString())}` : `Pour ${formatDay(new Date(d).toISOString())}`, href: "/taches", late };
    });
  const extra = suggested.map((a, i) => ({ key: a.id ?? `briefing-${i}`, label: a.label, detail: a.due ?? "Suggéré par le briefing", href: a.href ?? "/taches", late: false }));
  return [...mine, ...extra].slice(0, limit);
}

/** Journée utile pour le réveil : aujourd'hui tant que le départ (ou le début) n'est pas passé, demain ensuite. */
export function wakeDay(today: DayPlan | null, tomorrow: DayPlan | null, now: Date): { plan: DayPlan; when: "Aujourd'hui" | "Demain" } | null {
  const next = today?.leaveAt ?? today?.start;
  if (today && today.date === todayParis(now) && next && Date.parse(next) > now.getTime()) return { plan: today, when: "Aujourd'hui" };
  if (tomorrow && tomorrow.date === addDays(todayParis(now), 1)) return { plan: tomorrow, when: "Demain" };
  return null;
}
