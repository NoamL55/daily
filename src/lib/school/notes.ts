import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "../db/client";
import { storedCourses } from "../myges/sync";
import { todayParis } from "../time";
import { courseBlocks, type CourseBlock } from "./blocks";

/** Résumés écrits ou dictés par le propriétaire à la fin d'un cours. Gardés dans la base privée, jamais publiés. */
export const CourseNoteInput = z.object({
  courseId: z.string().min(1).max(60),
  title: z.string().trim().max(160).default(""),
  text: z.string().trim().min(1, "Le résumé est vide").max(8000),
});
export type CourseNote = { id: string; courseIds: string[]; course: string; startAt: string; endAt: string; title: string; text: string; updatedAt: string };

const DAY = 86400_000;
const iso = (v: unknown) => new Date(v as string).toISOString();
const view = (r: Record<string, unknown>): CourseNote => ({
  id: String(r.id),
  courseIds: (typeof r.course_ids === "string" ? JSON.parse(r.course_ids) : r.course_ids) as string[],
  course: String(r.course),
  startAt: iso(r.start_at),
  endAt: iso(r.end_at),
  title: String(r.title),
  text: String(r.body),
  updatedAt: iso(r.updated_at),
});

export async function listCourseNotes(from?: Date, to?: Date): Promise<CourseNote[]> {
  const rows = await (await db()).query(
    `SELECT * FROM course_notes WHERE ($1::timestamptz IS NULL OR end_at >= $1) AND ($2::timestamptz IS NULL OR start_at < $2) ORDER BY start_at DESC LIMIT 400`,
    [from?.toISOString() ?? null, to?.toISOString() ?? null],
  );
  return rows.map(view);
}

/** Bloc de cours auquel appartient une réservation MyGES. */
export async function blockOf(courseId: string): Promise<CourseBlock | null> {
  const rows = await (await db()).query(`SELECT start_at FROM myges_events WHERE reservation_id=$1`, [courseId]);
  if (!rows[0]) return null;
  const at = new Date(rows[0].start_at as string).getTime();
  return courseBlocks(await storedCourses(new Date(at - DAY), new Date(at + DAY))).find((b) => b.ids.includes(courseId)) ?? null;
}

export async function saveCourseNote(input: unknown, now = new Date()): Promise<{ ok: true; note: CourseNote } | { ok: false; status: number; errors: string[] }> {
  const parsed = CourseNoteInput.safeParse(input);
  if (!parsed.success) return { ok: false, status: 422, errors: parsed.error.issues.map((i) => i.message) };
  const block = await blockOf(parsed.data.courseId);
  if (!block) return { ok: false, status: 404, errors: ["Cours introuvable dans l'agenda MyGES"] };
  if (Date.parse(block.startAt) > now.getTime()) return { ok: false, status: 422, errors: ["Ce cours n'a pas encore commencé"] };
  const existing = (await listCourseNotes(new Date(Date.parse(block.startAt) - DAY), new Date(Date.parse(block.endAt) + DAY))).find((n) => n.courseIds.some((id) => block.ids.includes(id)));
  const rows = await (await db()).query(
    `INSERT INTO course_notes (id, course_ids, course, start_at, end_at, title, body, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (id) DO UPDATE SET course_ids=EXCLUDED.course_ids, start_at=EXCLUDED.start_at, end_at=EXCLUDED.end_at, title=EXCLUDED.title, body=EXCLUDED.body, updated_at=EXCLUDED.updated_at RETURNING *`,
    [existing?.id ?? randomUUID(), JSON.stringify(block.ids), block.name, block.startAt, block.endAt, parsed.data.title, parsed.data.text, now.toISOString()],
  );
  return { ok: true, note: view(rows[0]) };
}

export async function deleteCourseNote(id: string): Promise<boolean> {
  return (await (await db()).query(`DELETE FROM course_notes WHERE id=$1 RETURNING id`, [id])).length > 0;
}

/** Cours terminés depuis `days` jours, avec leur résumé s'il existe. */
export async function recentBlocks(now = new Date(), days = 14): Promise<Array<CourseBlock & { note: CourseNote | null }>> {
  const from = new Date(now.getTime() - days * DAY);
  const [sessions, notes] = await Promise.all([storedCourses(from, now), listCourseNotes(from, now)]);
  return courseBlocks(sessions)
    .filter((b) => Date.parse(b.startAt) <= now.getTime())
    .map((b) => ({ ...b, note: notes.find((n) => n.courseIds.some((id) => b.ids.includes(id))) ?? null }))
    .reverse();
}

/** Forme commune avec les résumés publiés par ChatGPT : chaque séance du bloc reçoit le résumé. */
export function notesAsSummaries(notes: CourseNote[]) {
  return notes.flatMap((n) => n.courseIds.map((id) => ({ id: `${n.id}-${id}`, reservationId: id, course: n.course, date: todayParis(new Date(n.startAt)), title: n.title || undefined, summary: n.text, keyPoints: [], homework: [], questions: [], writtenAt: n.updatedAt })));
}
