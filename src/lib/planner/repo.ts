import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "../db/client";
import { PlannerInputSchema, type PlannerInput, type PlannerItem } from "./schema";

type DbRow = Record<string, unknown>;

const toIso = (v: unknown) => (v instanceof Date ? v.toISOString() : typeof v === "string" ? new Date(v).toISOString() : null);
const toJson = <T,>(v: unknown, fallback: T): T => (v === null || v === undefined ? fallback : typeof v === "string" ? (JSON.parse(v) as T) : (v as T));

function fromRow(r: DbRow): PlannerItem {
  return {
    id: String(r.id),
    kind: r.kind as PlannerItem["kind"],
    title: String(r.title),
    description: (r.description as string | null) ?? null,
    category: r.category as PlannerItem["category"],
    subject: (r.subject as string | null) ?? null,
    startAt: toIso(r.start_at),
    endAt: toIso(r.end_at),
    allDay: Boolean(r.all_day),
    dueAt: toIso(r.due_at),
    priority: r.priority as PlannerItem["priority"],
    status: r.status as PlannerItem["status"],
    estimateMinutes: (r.estimate_minutes as number | null) ?? null,
    location: (r.location as string | null) ?? null,
    recurrence: toJson(r.recurrence, null),
    subtasks: toJson(r.subtasks, []),
    links: toJson(r.links, []),
    reminders: toJson(r.reminders, []),
    position: Number(r.position ?? 0),
    externalId: (r.external_id as string | null) ?? null,
    source: (r.source as PlannerItem["source"]) ?? "manual",
    createdAt: toIso(r.created_at) ?? "",
    updatedAt: toIso(r.updated_at) ?? "",
  };
}

function values(v: PlannerInput) {
  return [v.kind, v.title, v.description ?? null, v.category, v.subject ?? null, v.startAt ?? null, v.endAt ?? null, v.allDay, v.dueAt ?? null, v.priority, v.status, v.estimateMinutes ?? null, v.location ?? null, v.recurrence ? JSON.stringify(v.recurrence) : null, JSON.stringify(v.subtasks), JSON.stringify(v.links), JSON.stringify(v.reminders), v.position, v.externalId ?? null];
}

export type ValidationFailure = { ok: false; errors: string[] };

export async function createItem(input: unknown): Promise<{ ok: true; item: PlannerItem } | ValidationFailure> {
  const parsed = PlannerInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`) };
  const d = await db();
  const id = randomUUID();
  const source = parsed.data.kind === "course-note" ? "override" : "manual";
  const rows = await d.query(
    `INSERT INTO planner_items (id, kind, title, description, category, subject, start_at, end_at, all_day, due_at, priority, status, estimate_minutes, location, recurrence, subtasks, links, reminders, position, external_id, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) RETURNING *`,
    [id, ...values(parsed.data), source],
  );
  return { ok: true, item: fromRow(rows[0]) };
}

export async function updateItem(id: string, patch: unknown): Promise<{ ok: true; item: PlannerItem } | ValidationFailure | null> {
  const current = await getItem(id);
  if (!current) return null;
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { ok: false, errors: ["Objet attendu"] };
  const merged = { ...current, ...(patch as Record<string, unknown>) };
  const parsed = PlannerInputSchema.safeParse(merged);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`) };
  const d = await db();
  const rows = await d.query(
    `UPDATE planner_items SET kind=$2, title=$3, description=$4, category=$5, subject=$6, start_at=$7, end_at=$8, all_day=$9, due_at=$10, priority=$11, status=$12, estimate_minutes=$13, location=$14, recurrence=$15, subtasks=$16, links=$17, reminders=$18, position=$19, external_id=$20, updated_at=now()
     WHERE id=$1 AND deleted=FALSE RETURNING *`,
    [id, ...values(parsed.data)],
  );
  return rows[0] ? { ok: true, item: fromRow(rows[0]) } : null;
}

/** Suppression douce : récupérable, jamais confondue avec un élément MyGES. */
export async function deleteItem(id: string): Promise<boolean> {
  const d = await db();
  const rows = await d.query(`UPDATE planner_items SET deleted=TRUE, updated_at=now() WHERE id=$1 AND deleted=FALSE RETURNING id`, [id]);
  return rows.length > 0;
}

export async function restoreItem(id: string): Promise<boolean> {
  const d = await db();
  const rows = await d.query(`UPDATE planner_items SET deleted=FALSE, updated_at=now() WHERE id=$1 AND deleted=TRUE RETURNING id`, [id]);
  return rows.length > 0;
}

export async function getItem(id: string): Promise<PlannerItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const d = await db();
  const rows = await d.query(`SELECT * FROM planner_items WHERE id=$1 AND deleted=FALSE`, [id]);
  return rows[0] ? fromRow(rows[0]) : null;
}

/** Éléments qui touchent la période (début, fin ou échéance dedans), plus les récurrents et les tâches sans date. */
export async function listItems(from: Date, to: Date, options: { includeUndated?: boolean } = {}): Promise<PlannerItem[]> {
  const d = await db();
  const rows = await d.query(
    `SELECT * FROM planner_items WHERE deleted=FALSE AND (
       (start_at IS NOT NULL AND start_at < $2 AND COALESCE(end_at, start_at) >= $1)
       OR (due_at IS NOT NULL AND due_at >= $1 AND due_at < $2)
       OR recurrence IS NOT NULL
       OR ($3 AND start_at IS NULL AND due_at IS NULL)
     ) ORDER BY COALESCE(start_at, due_at) NULLS LAST, position`,
    [from.toISOString(), to.toISOString(), options.includeUndated ?? true],
  );
  return rows.map(fromRow);
}

export async function listOpenTasks(): Promise<PlannerItem[]> {
  const d = await db();
  const rows = await d.query(`SELECT * FROM planner_items WHERE deleted=FALSE AND status IN ('todo','doing') AND kind <> 'course-note' ORDER BY due_at NULLS LAST, position`);
  return rows.map(fromRow);
}
