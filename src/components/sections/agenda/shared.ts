import type { AgendaEntry } from "@/lib/planner/agenda";
import type { ScheduleEvent } from "@/lib/schema/briefing";
import { TZ, addDays } from "@/lib/time";

/** Fonctions pures partagées entre serveur et client : tout est calculé à l'heure de Paris. */

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const partsFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

function parisFields(d: Date) {
  const parts = partsFmt.formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour") % 24, mi: get("minute") };
}

/** Décalage de Paris par rapport à UTC à cet instant, en minutes (60 ou 120). */
function parisOffset(d: Date): number {
  const f = parisFields(d);
  return Math.round((Date.UTC(f.y, f.mo - 1, f.d, f.h, f.mi) - Math.floor(d.getTime() / 60000) * 60000) / 60000);
}

/** Instant absolu correspondant à une date et une heure de Paris (AAAA-MM-JJ, HH:MM). */
export function parisInstant(date: string, hhmm = "00:00"): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let t = wall - parisOffset(new Date(wall)) * 60000;
  t = wall - parisOffset(new Date(t)) * 60000;
  return new Date(t);
}

/** Date de Paris (AAAA-MM-JJ) d'un instant. */
export function parisDate(iso: string | Date): string {
  const f = parisFields(typeof iso === "string" ? new Date(iso) : iso);
  return `${f.y}-${String(f.mo).padStart(2, "0")}-${String(f.d).padStart(2, "0")}`;
}

/** Heure de Paris HH:MM d'un instant. */
export function parisHHMM(iso: string | Date): string {
  const f = parisFields(typeof iso === "string" ? new Date(iso) : iso);
  return `${String(f.h).padStart(2, "0")}:${String(f.mi).padStart(2, "0")}`;
}

/** Minutes écoulées depuis minuit (Paris). */
export function parisMinutes(iso: string | Date): number {
  const f = parisFields(typeof iso === "string" ? new Date(iso) : iso);
  return f.h * 60 + f.mi;
}

/** Valeur d'un champ datetime-local (heure de Paris) depuis un ISO, et inversement. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  return `${parisDate(iso)}T${parisHHMM(iso)}`;
}
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const [date, time] = value.split("T");
  if (!DATE_RE.test(date)) return null;
  return parisInstant(date, time || "00:00").toISOString();
}

export function mondayOf(date: string): string {
  const wd = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDays(date, -((wd + 6) % 7));
}

export function daysBetween(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

/** L'entrée touche-t-elle ce jour de Paris ? (début, plage multi-jours ou échéance) */
export function entryOnDay(e: AgendaEntry, date: string): boolean {
  if (e.start) {
    const s = parisDate(e.start);
    const end = e.end ? parisDate(new Date(Date.parse(e.end) - (e.allDay ? 0 : 1))) : s;
    return s <= date && date <= (end < s ? s : end);
  }
  return e.due ? parisDate(e.due) === date : false;
}

export const isCancelled = (e: AgendaEntry) => e.status === "cancelled";

export function durationMinutes(e: AgendaEntry): number {
  if (!e.start || !e.end) return 0;
  return Math.max(0, Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60000));
}

const CATEGORY_TO_SCHEDULE: Record<AgendaEntry["category"], ScheduleEvent["category"]> = {
  school: "school",
  work: "work",
  appointment: "appointment",
  task: "other",
  leisure: "personal",
  holiday: "rest",
  personal: "personal",
};

/** Entrées d'agenda d'un jour, au format de la frise existante (seulement celles qui ont un horaire). */
export function toScheduleEvents(entries: AgendaEntry[], date: string): ScheduleEvent[] {
  return entries
    .filter((e) => e.start && !e.allDay && parisDate(e.start) === date)
    .map((e) => {
      const place = [e.location, e.campus].filter(Boolean).join(", ");
      const details = [e.teacher ? `Intervenant : ${e.teacher}` : "", e.status === "changed" && e.changes?.length ? `Modifié : ${e.changes.map(describeChange).join(" ; ")}` : "", ...(e.notes ?? [])].filter(Boolean).join(" · ");
      return {
        id: e.key.replace(/[^a-z0-9._-]/gi, "-").replace(/^[^a-z0-9]+/i, "x").slice(0, 120),
        start: parisHHMM(e.start!),
        end: e.end ? parisHHMM(e.end) : undefined,
        title: e.title.slice(0, 200),
        location: place ? place.slice(0, 200) : undefined,
        category: CATEGORY_TO_SCHEDULE[e.category],
        priority: e.priority === "high" || e.priority === "urgent" ? "high" : undefined,
        description: details ? details.slice(0, 1000) : undefined,
        status: e.status === "cancelled" ? "cancelled" : "confirmed",
      } satisfies ScheduleEvent;
    });
}

function formatChangeValue(field: string, v: string | null): string {
  if (v === null || v === "") return "non renseigné";
  if (/horaire/.test(field) && !Number.isNaN(Date.parse(v)) && v.includes("T")) {
    return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(v));
  }
  return v;
}

/** « salle : B12, désormais C04 » (pas de flèche). */
export function describeChange(c: { field: string; from: string | null; to: string | null }): string {
  return `${c.field} : ${formatChangeValue(c.field, c.from)}, désormais ${formatChangeValue(c.field, c.to)}`;
}

export const AGENDA_VIEWS = [
  { id: "aujourdhui", label: "Aujourd'hui" },
  { id: "demain", label: "Demain" },
  { id: "semaine", label: "Semaine" },
  { id: "mois", label: "Mois" },
  { id: "annee", label: "Année" },
  { id: "liste", label: "Liste" },
] as const;

export type AgendaViewId = (typeof AGENDA_VIEWS)[number]["id"] | "jour";

export const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const WEEKDAYS_SHORT = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
