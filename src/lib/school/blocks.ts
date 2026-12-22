/** Séances d'un même cours qui se suivent (« 9h30–11h » puis « 11h15–13h ») regroupées en un seul bloc. Fonctions pures. */
export type Session = { reservationId: string; name: string; startAt: string; endAt: string; status: string; teacher?: string; room?: string };
export type CourseBlock = { id: string; ids: string[]; name: string; startAt: string; endAt: string; teacher: string | null; room: string | null };

const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });
export const courseKey = (s: string) => s.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Une pause, déjeuner compris, ne coupe pas le cours. */
const MAX_GAP = 90 * 60_000;

export function courseBlocks(sessions: Session[]): CourseBlock[] {
  const out: CourseBlock[] = [];
  const sorted = sessions.filter((s) => s.status !== "cancelled").sort((a, b) => a.startAt.localeCompare(b.startAt));
  for (const s of sorted) {
    // Seul le cours juste avant compte : une autre matière entre deux séances ferme le bloc.
    const last = out[out.length - 1];
    if (last && courseKey(last.name) === courseKey(s.name) && day.format(new Date(last.startAt)) === day.format(new Date(s.startAt)) && Date.parse(s.startAt) - Date.parse(last.endAt) <= MAX_GAP) {
      last.ids.push(s.reservationId);
      if (s.endAt > last.endAt) last.endAt = s.endAt;
      last.teacher ??= s.teacher ?? null;
      last.room ??= s.room ?? null;
    } else out.push({ id: s.reservationId, ids: [s.reservationId], name: s.name, startAt: s.startAt, endAt: s.endAt, teacher: s.teacher ?? null, room: s.room ?? null });
  }
  return out;
}
