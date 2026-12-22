import { expandRecurrence } from "@/lib/planner/agenda";
import type { PlannerItem } from "@/lib/planner/schema";
import type { ScheduleEvent } from "@/lib/schema/briefing";
import { formatTime, todayParis } from "@/lib/time";
import { parisInstant } from "./policy";
import { cut } from "./details";
import type { Category, Draft, Prefs } from "./types";

/**
 * Rappels calculés à partir des éléments ACTUELS du planificateur : une tâche modifiée, terminée ou supprimée
 * change ou retire donc ses rappels d'elle-même, sans file à nettoyer.
 */
export type Reminder = Draft & { dueAt: string; expiresAt: string };

const MIN = 60_000;
const NOT_REMINDED = new Set(["course-note", "holiday", "leave", "vacation", "school-period", "work-period"]);
const ALL_DAY_TIME = "09:00";

export function categoryOf(item: Pick<PlannerItem, "kind" | "startAt">): Category {
  if (item.kind === "homework") return "devoirs";
  return item.kind === "appointment" || item.kind === "event" ? "agenda" : "taches";
}

function dayLabel(target: Date, now: Date): string {
  const day = todayParis(target);
  if (day === todayParis(now)) return `aujourd'hui à ${formatTime(target)}`;
  if (day === todayParis(new Date(now.getTime() + 86400_000))) return `demain à ${formatTime(target)}`;
  return `${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }).format(target)} à ${formatTime(target)}`;
}

/** Matière, lieu, durée prévue, étapes restantes, début de la description. */
function extras(item: PlannerItem): string {
  const left = item.subtasks?.filter((s) => !s.done).length ?? 0;
  const parts = [
    item.subject,
    item.location,
    item.estimateMinutes ? `environ ${item.estimateMinutes >= 60 ? `${Math.floor(item.estimateMinutes / 60)} h${item.estimateMinutes % 60 ? ` ${item.estimateMinutes % 60}` : ""}` : `${item.estimateMinutes} min`}` : null,
    left ? `${left} étape${left > 1 ? "s" : ""} restante${left > 1 ? "s" : ""}` : null,
    item.priority === "high" ? "prioritaire" : null,
    item.description ? cut(item.description, 110) : null,
  ].filter(Boolean);
  return parts.length ? ` · ${parts.join(" · ")}` : "";
}

/** Rappels dont l'heure tombe dans [from, to]. */
export function planReminders(items: PlannerItem[], prefs: Prefs, from: Date, to: Date): Reminder[] {
  const out: Reminder[] = [];
  for (const item of items) {
    if (NOT_REMINDED.has(item.kind) || item.status === "done" || item.status === "cancelled") continue;
    const category = categoryOf(item);
    const fallback = category === "devoirs" ? prefs.reminders.homework : category === "agenda" ? prefs.reminders.appointment : prefs.reminders.task;
    const manual = item.reminders.map((r) => r.minutesBefore);
    const minutes = [...new Set(manual.length ? manual : fallback)];
    if (!minutes.length) continue;
    const longest = Math.max(...minutes) * MIN;
    // Une échéance l'emporte sur le début (devoir avec créneau de travail) ; sinon, chaque occurrence compte.
    const targets =
      item.dueAt && (category === "devoirs" || !item.startAt)
        ? [new Date(item.dueAt)]
        : expandRecurrence(item, from, new Date(to.getTime() + longest + MIN)).map((o) => (item.allDay ? parisInstant(todayParis(o.start), ALL_DAY_TIME) : o.start));
    for (const target of targets) {
      for (const m of minutes) {
        const due = target.getTime() - m * MIN;
        if (due < from.getTime() || due > to.getTime()) continue;
        // Élément créé ou modifié après l'heure du rappel : le rappel n'a plus de sens.
        if (item.updatedAt && due < Date.parse(item.updatedAt) - MIN) continue;
        const at = new Date(due);
        out.push({
          dedupeKey: `rappel:${item.id}:${target.toISOString()}:${m}`,
          category,
          title: item.title,
          body: `${category === "devoirs" ? "À rendre" : item.dueAt && !item.startAt ? "Échéance" : item.allDay ? "Toute la journée," : "Prévu"} ${item.allDay ? dayLabel(target, at).replace(/ à \d.*$/, "") : dayLabel(target, at)}${extras(item)}`,
          href: category === "agenda" ? "/agenda" : "/taches",
          dueAt: at.toISOString(),
          expiresAt: new Date(Math.max(target.getTime(), due + 30 * MIN)).toISOString(),
        });
      }
    }
  }
  return out.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

/** Rendez-vous confirmés publiés dans le briefing du jour (trouvés dans un mail, par exemple). */
export function planBriefingReminders(date: string, events: ScheduleEvent[], prefs: Prefs, from: Date, to: Date): Reminder[] {
  const out: Reminder[] = [];
  for (const e of events) {
    if (e.category !== "appointment" || e.status !== "confirmed" || !e.start) continue;
    const target = parisInstant(date, e.start);
    for (const m of prefs.reminders.appointment) {
      const due = target.getTime() - m * MIN;
      if (due < from.getTime() || due > to.getTime()) continue;
      out.push({ dedupeKey: `rappel-briefing:${date}:${e.id}:${e.start}:${m}`, category: "agenda", title: e.title, body: `Prévu ${dayLabel(target, new Date(due))}${e.location ? ` · ${e.location}` : ""}${e.description ? ` · ${cut(e.description, 110)}` : ""}`, href: "/planning", dueAt: new Date(due).toISOString(), expiresAt: new Date(Math.max(target.getTime(), due + 30 * MIN)).toISOString() });
    }
  }
  return out;
}
