import type { CourseSummary } from "../schema/briefing";
import type { AgendaEntry } from "./agenda";

const parisDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Rattache les résumés de cours aux cours MyGES : par identifiant de réservation d'abord,
 * sinon par intitulé et date (et heure de début si elle est donnée). Le résumé le plus récent l'emporte.
 */
export function attachSummaries(entries: AgendaEntry[], summaries: Array<CourseSummary & { title?: string }>, now = Date.now()): AgendaEntry[] {
  const finished = (e: AgendaEntry) => e.source === "myges" && e.status !== "cancelled" && !!e.end && Date.parse(e.end) < now && Date.parse(e.end) > now - 14 * 86400_000;
  const sorted = [...summaries].sort((a, b) => Date.parse(b.writtenAt) - Date.parse(a.writtenAt));
  return entries.map((e) => {
    if (e.source !== "myges" || !e.start) return e;
    if (!summaries.length) return finished(e) ? { ...e, awaitingSummary: true } : e;
    const date = parisDay.format(new Date(e.start));
    const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(e.start));
    const match =
      sorted.find((s) => s.reservationId && s.reservationId.replace(/^myges:/, "") === e.id) ??
      sorted.find((s) => s.date === date && norm(s.course) === norm(e.title) && (!s.start || s.start === hhmm));
    if (!match) return finished(e) ? { ...e, awaitingSummary: true } : e;
    return { ...e, summary: { title: match.title, summary: match.summary, keyPoints: match.keyPoints, homework: match.homework, questions: match.questions, writtenAt: match.writtenAt, date: match.date } };
  });
}
