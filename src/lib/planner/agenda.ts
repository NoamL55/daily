import type { ScheduleEvent } from "../schema/briefing";
import type { PlannerItem } from "./schema";

/**
 * Entrée d'agenda unifiée. Sources :
 * - "myges" : cours MyGES ; "manual" : élément du planificateur (tâche, rendez-vous, congé, période…) ;
 * - "briefing" : créneau publié dans le briefing du jour ; "default" : journée par défaut (rythme, férié), jamais confirmée ;
 * - "football" : match du PSG (option).
 */
export type AgendaEntry = {
  key: string;
  source: "myges" | "manual" | "briefing" | "default" | "football";
  /** Type de l'élément du planificateur (source "manual"). */
  kind?: PlannerItem["kind"];
  /** Catégorie d'origine d'un créneau du briefing ou de la journée par défaut (pour le planning). */
  scheduleCategory?: ScheduleEvent["category"];
  /** Niveau de confirmation d'un créneau du briefing ou par défaut ("assumed" = non vérifié). */
  confirmation?: ScheduleEvent["status"];
  id: string;
  title: string;
  category: "school" | "work" | "appointment" | "task" | "leisure" | "holiday" | "personal";
  start: string | null;
  end: string | null;
  allDay: boolean;
  due: string | null;
  location?: string;
  campus?: string;
  /** Couleur du campus (voir campus.ts) ; sinon, celle de la catégorie. */
  color?: string;
  /** Mode du cours transmis par MyGES (présentiel, distanciel). */
  modality?: string;
  teacher?: string;
  subject?: string;
  status?: string;
  priority?: string;
  changes?: Array<{ field: string; from: string | null; to: string | null; at: string }>;
  notes?: string[];
  /** Résumé du cours : écrit ou dicté dans DAILY, ou publié par ChatGPT dans le briefing. */
  summary?: { title?: string; summary: string; keyPoints: string[]; homework: Array<{ title: string; due?: string }>; questions: string[]; writtenAt: string; date: string };
  /** Cours terminé sans résumé : DAILY invite à l'écrire ou à le dicter. */
  awaitingSummary?: boolean;
  occurrence?: string;
};

export type CourseLike = { reservationId: string; name: string; type?: string; modality?: string; startAt: string; endAt: string; teacher?: string; room?: string; campus?: string; status: string; changes: AgendaEntry["changes"] };

export const CATEGORY_STYLE: Record<AgendaEntry["category"], { label: string; color: string }> = {
  school: { label: "Cours", color: "#a56bff" },
  work: { label: "Alternance", color: "#4c8dff" },
  appointment: { label: "Rendez-vous", color: "#ff9d3d" },
  task: { label: "Tâche", color: "#2fd08f" },
  leisure: { label: "Loisir", color: "#ff5c9a" },
  holiday: { label: "Vacances, congés", color: "#e8b84a" },
  personal: { label: "Personnel", color: "#94a3b8" },
};

/** Couleur d'une entrée : son campus, sinon sa catégorie. */
export const colorOf = (e: Pick<AgendaEntry, "category" | "color">) => e.color ?? CATEGORY_STYLE[e.category].color;

const DAY = 86400_000;

const parisWall = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Décalage de Paris avec UTC, en minutes, à cet instant (60 en hiver, 120 en été). */
export function parisOffsetMinutes(at: Date): number {
  const p = Object.fromEntries(parisWall.formatToParts(at).map((x) => [x.type, x.value]));
  const wall = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  return Math.round((wall - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

/** Déplie les occurrences d'un élément récurrent dans [from, to[ (au plus 400). */
export function expandRecurrence(item: PlannerItem, from: Date, to: Date): Array<{ start: Date; end: Date | null }> {
  if (!item.startAt) return [];
  const start = new Date(item.startAt);
  const duration = item.endAt ? Date.parse(item.endAt) - start.getTime() : null;
  const r = item.recurrence;
  if (!r) return [{ start, end: duration !== null ? new Date(start.getTime() + duration) : null }];
  const until = r.until ? Math.min(Date.parse(r.until), to.getTime()) : to.getTime();
  const out: Array<{ start: Date; end: Date | null }> = [];
  // Un rendez-vous de 9 h reste à 9 h à Paris après un changement d'heure (été/hiver).
  const baseOffset = parisOffsetMinutes(start);
  const push = (d: Date) => {
    const t = d.getTime() + (baseOffset - parisOffsetMinutes(d)) * 60_000;
    const endT = duration !== null ? t + duration : t;
    if (t <= until && endT >= from.getTime() && t < to.getTime()) out.push({ start: new Date(t), end: duration !== null ? new Date(endT) : null });
  };
  const cursor = new Date(start);
  for (let i = 0; i < 2000 && cursor.getTime() <= until && out.length < 400; i++) {
    if (r.freq === "weekly" && r.byWeekday?.length) {
      // Une semaine sur `interval` : chaque jour demandé de la semaine du curseur.
      for (let d = 0; d < 7; d++) {
        const day = new Date(cursor.getTime() + d * DAY);
        if (r.byWeekday.includes(day.getUTCDay())) push(day);
      }
      cursor.setTime(cursor.getTime() + 7 * r.interval * DAY);
    } else {
      push(cursor);
      if (r.freq === "daily") cursor.setTime(cursor.getTime() + r.interval * DAY);
      else if (r.freq === "weekly") cursor.setTime(cursor.getTime() + 7 * r.interval * DAY);
      else cursor.setUTCMonth(cursor.getUTCMonth() + r.interval);
    }
  }
  return out;
}

/** Catégorie d'agenda d'un élément du planificateur selon son type. */
export function categoryOfKind(i: Pick<PlannerItem, "kind" | "category">): AgendaEntry["category"] {
  switch (i.kind) {
    case "holiday":
    case "leave":
    case "vacation":
      return "holiday";
    case "school-period":
      return "school";
    case "work-period":
    case "work-task":
      return "work";
    case "appointment":
      return "appointment";
    case "homework":
      return "task";
    default:
      return i.category;
  }
}

export function buildAgenda(courses: CourseLike[], items: PlannerItem[], from: Date, to: Date): AgendaEntry[] {
  const notes = new Map<string, string[]>();
  for (const i of items) if (i.kind === "course-note" && i.externalId) notes.set(i.externalId, [...(notes.get(i.externalId) ?? []), i.title]);

  const entries: AgendaEntry[] = courses.map((c) => ({
    key: `myges:${c.reservationId}`,
    source: "myges",
    id: c.reservationId,
    title: c.name,
    category: "school",
    start: c.startAt,
    end: c.endAt,
    allDay: false,
    due: null,
    location: c.room,
    campus: c.campus,
    modality: c.modality,
    teacher: c.teacher,
    subject: c.name,
    status: c.status,
    changes: c.changes,
    notes: notes.get(c.reservationId),
  }));

  for (const i of items) {
    if (i.kind === "course-note") continue;
    const category = categoryOfKind(i);
    if (i.startAt) {
      for (const occ of expandRecurrence(i, from, to)) {
        entries.push({ key: `manual:${i.id}:${occ.start.toISOString()}`, source: "manual", kind: i.kind, id: i.id, title: i.title, category, start: occ.start.toISOString(), end: occ.end?.toISOString() ?? null, allDay: i.allDay, due: i.dueAt ?? null, location: i.location ?? undefined, subject: i.subject ?? undefined, status: i.status, priority: i.priority, occurrence: i.recurrence ? occ.start.toISOString() : undefined });
      }
    } else if (i.dueAt) {
      entries.push({ key: `manual:${i.id}`, source: "manual", kind: i.kind, id: i.id, title: i.title, category, start: null, end: null, allDay: false, due: i.dueAt, subject: i.subject ?? undefined, status: i.status, priority: i.priority });
    }
  }
  return entries.sort((a, b) => Date.parse(a.start ?? a.due ?? "9999") - Date.parse(b.start ?? b.due ?? "9999"));
}

/** Charge de travail estimée par jour sur les 7 prochains jours (minutes de tâches non terminées dues ce jour-là). */
const parisDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });

/** Charge par jour calendaire de Paris (une échéance à 23 h 30 à Paris compte pour ce jour-là, pas le lendemain UTC). */
export function workload(items: PlannerItem[], from: Date): Array<{ date: string; minutes: number; count: number }> {
  const days = Array.from({ length: 7 }, (_, k) => parisDay.format(new Date(from.getTime() + k * DAY)));
  const acc = new Map(days.map((d) => [d, { minutes: 0, count: 0 }]));
  for (const i of items) {
    if (i.status === "done" || i.status === "cancelled" || !i.dueAt) continue;
    const d = parisDay.format(new Date(i.dueAt));
    const slot = acc.get(d);
    if (slot) {
      slot.count++;
      slot.minutes += i.estimateMinutes ?? 0;
    }
  }
  return days.map((d) => ({ date: d, ...acc.get(d)! }));
}
