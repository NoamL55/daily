import type { ScheduleEvent } from "./schema/briefing";
import { toMinutes } from "./time";

export function sortEvents(events: ScheduleEvent[]): ScheduleEvent[] {
  return [...events].sort((a, b) => (toMinutes(a.start) ?? 9999) - (toMinutes(b.start) ?? 9999));
}

export function eventDuration(event: ScheduleEvent): number | null {
  const s = toMinutes(event.start);
  const e = toMinutes(event.end);
  return s !== null && e !== null && e > s ? e - s : null;
}

export type EventPhase = "past" | "current" | "next" | "upcoming" | "untimed";

export function phaseOf(event: ScheduleEvent, nowMinutes: number, isToday: boolean, nextId: string | null): EventPhase {
  const s = toMinutes(event.start);
  if (s === null) return "untimed";
  if (!isToday) return "upcoming";
  const e = toMinutes(event.end) ?? s + 60;
  if (nowMinutes >= e) return "past";
  if (nowMinutes >= s) return "current";
  return event.id === nextId ? "next" : "upcoming";
}

export function nextEvent(events: ScheduleEvent[], nowMinutes: number): ScheduleEvent | null {
  return sortEvents(events).find((e) => e.status !== "cancelled" && (toMinutes(e.start) ?? -1) > nowMinutes) ?? null;
}

export const CATEGORY_META: Record<ScheduleEvent["category"], { label: string; color: string }> = {
  work: { label: "Travail", color: "#4c8dff" },
  school: { label: "École", color: "#a56bff" },
  rest: { label: "Repos", color: "#2fd08f" },
  appointment: { label: "Rendez-vous", color: "#ff9d3d" },
  personal: { label: "Personnel", color: "#ff5c9a" },
  other: { label: "Autre", color: "#94a3b8" },
};

export const STATUS_LABEL: Record<ScheduleEvent["status"], string> = {
  confirmed: "Confirmé",
  assumed: "Habituel, non confirmé",
  tentative: "À confirmer",
  cancelled: "Annulé",
};
