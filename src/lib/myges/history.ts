import { databaseConfigured, db } from "../db/client";

/** Journal des changements de cours relevés à chaque synchronisation MyGES (colonne `changes`). */
export type CourseChange = { field: string; from: string | null; to: string | null };
export type ChangeEntry = { key: string; courseId: string; course: string; courseStart: string; at: string; kind: "annulé" | "rétabli" | "horaire" | "salle" | "autre"; changes: CourseChange[] };

type Row = { id: string; name: string; startAt: string; changes: Array<CourseChange & { at: string }> };

/** Un même relevé (même cours, même instant) forme une seule ligne. Le plus récent en premier. */
export function historyOf(rows: Row[]): ChangeEntry[] {
  const out: ChangeEntry[] = [];
  for (const r of rows) {
    const byAt = new Map<string, CourseChange[]>();
    for (const { at, ...c } of r.changes) if (at) byAt.set(at, [...(byAt.get(at) ?? []), c]);
    for (const [at, changes] of byAt) {
      const status = changes.find((c) => c.field === "statut")?.to;
      const fields = changes.map((c) => c.field);
      const kind = status === "annulé" ? "annulé" : status ? "rétabli" : fields.some((f) => f.startsWith("horaire")) ? "horaire" : fields.some((f) => f === "salle" || f === "campus") ? "salle" : "autre";
      out.push({ key: `${r.id}:${at}`, courseId: r.id, course: r.name, courseStart: r.startAt, at, kind, changes });
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at) || a.courseStart.localeCompare(b.courseStart));
}

export async function courseHistory(limit = 200): Promise<ChangeEntry[]> {
  if (!databaseConfigured()) return [];
  const rows = await (await db()).query(`SELECT reservation_id, name, start_at, changes FROM myges_events WHERE jsonb_typeof(changes::jsonb) = 'array' AND jsonb_array_length(changes::jsonb) > 0`);
  return historyOf(rows.map((r) => ({ id: String(r.reservation_id), name: String(r.name), startAt: new Date(r.start_at as string).toISOString(), changes: (typeof r.changes === "string" ? JSON.parse(r.changes) : r.changes) as Row["changes"] }))).slice(0, limit);
}
