import "server-only";
import { randomUUID } from "node:crypto";
import { db, type Row } from "../db/client";
import type { MygesGrade } from "../myges/client";
import { DEFAULT_WEIGHTING, deduceTrimester, type EntryKind, type GradeBlock, type GradeEntry, type GradeSubject, type Weighting } from "./compute";
import { BlockInputSchema, BlockPatchSchema, EntryInputSchema, EntryPatchSchema, SettingsSchema, SubjectInputSchema, SubjectPatchSchema, WeightingSchema, issues } from "./schema";

export type Outcome<T> = { ok: true; value: T } | { ok: false; status: 404 | 409 | 422; error: string; details?: string[] };

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const json = <T,>(v: unknown): T | null => (v === null || v === undefined ? null : typeof v === "string" ? (JSON.parse(v) as T) : (v as T));

function blockFrom(r: Row): GradeBlock {
  return { id: String(r.id), name: String(r.name), trimester: num(r.trimester), position: num(r.position) ?? 0, ectsTarget: num(r.ects_target) };
}

function subjectFrom(r: Row): GradeSubject {
  const w = json<Weighting>(r.weighting);
  return {
    id: String(r.id),
    name: String(r.name),
    mygesCourse: (r.myges_course as string | null) ?? null,
    blockId: (r.block_id as string | null) ?? null,
    trimester: num(r.trimester),
    coef: num(r.coef),
    ects: num(r.ects),
    mygesCoef: num(r.myges_coef),
    mygesEcts: num(r.myges_ects),
    mygesAverage: num(r.myges_average),
    teacher: (r.teacher as string | null) ?? null,
    weighting: w && WeightingSchema.safeParse(w).success ? w : null,
    hidden: Boolean(r.hidden),
    position: num(r.position) ?? 0,
  };
}

function entryFrom(r: Row): GradeEntry {
  return {
    id: String(r.id),
    subjectId: String(r.subject_id),
    label: String(r.label),
    kind: r.kind as EntryKind,
    value: Number(r.value),
    outOf: num(r.out_of) ?? 20,
    weight: num(r.weight),
    date: (r.date as string | null) ?? null,
    source: r.source === "myges" ? "myges" : "manual",
    mygesKey: (r.myges_key as string | null) ?? null,
  };
}

export type GradeState = { blocks: GradeBlock[]; subjects: GradeSubject[]; entries: GradeEntry[]; weighting: Weighting };

export async function loadGradeState(): Promise<GradeState> {
  const d = await db();
  const [blocks, subjects, entries, settings] = await Promise.all([
    d.query(`SELECT * FROM grade_blocks ORDER BY position, name`),
    d.query(`SELECT * FROM grade_subjects ORDER BY position, name`),
    d.query(`SELECT * FROM grade_entries ORDER BY subject_id, created_at, myges_key NULLS LAST, id`),
    d.query(`SELECT weighting FROM grade_settings WHERE id='owner'`),
  ]);
  const stored = json<Weighting>(settings[0]?.weighting);
  return {
    blocks: blocks.map(blockFrom),
    subjects: subjects.map(subjectFrom),
    entries: entries.map(entryFrom),
    weighting: stored && WeightingSchema.safeParse(stored).success ? stored : DEFAULT_WEIGHTING,
  };
}

const invalid = (error: Parameters<typeof issues>[0]): Outcome<never> => ({ ok: false, status: 422, error: "Données refusées", details: issues(error) });

/* ---------- Réglage global ---------- */

export async function setGlobalWeighting(input: unknown): Promise<Outcome<Weighting>> {
  const parsed = SettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = await db();
  await d.query(`INSERT INTO grade_settings (id, weighting, updated_at) VALUES ('owner', $1, now()) ON CONFLICT (id) DO UPDATE SET weighting=EXCLUDED.weighting, updated_at=now()`, [JSON.stringify(parsed.data.weighting)]);
  return { ok: true, value: parsed.data.weighting };
}

/* ---------- Blocs ---------- */

export async function createBlock(input: unknown): Promise<Outcome<GradeBlock>> {
  const parsed = BlockInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const d = await db();
  const rows = await d.query(`INSERT INTO grade_blocks (id, name, trimester, position, ects_target) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [randomUUID(), v.name, v.trimester, v.position, v.ectsTarget]);
  return { ok: true, value: blockFrom(rows[0]) };
}

export async function updateBlock(id: string, patch: unknown): Promise<Outcome<GradeBlock>> {
  const parsed = BlockPatchSchema.safeParse(patch);
  if (!parsed.success) return invalid(parsed.error);
  const d = await db();
  const current = (await d.query(`SELECT * FROM grade_blocks WHERE id=$1`, [id]))[0];
  if (!current) return { ok: false, status: 404, error: "Bloc introuvable" };
  const v = { ...blockFrom(current), ...parsed.data };
  const rows = await d.query(`UPDATE grade_blocks SET name=$2, trimester=$3, position=$4, ects_target=$5, updated_at=now() WHERE id=$1 RETURNING *`, [id, v.name, v.trimester, v.position, v.ectsTarget]);
  return { ok: true, value: blockFrom(rows[0]) };
}

/** Supprimer un bloc ne supprime aucune matière : elles redeviennent « sans bloc ». */
export async function deleteBlock(id: string): Promise<Outcome<{ deleted: true }>> {
  const d = await db();
  await d.query(`UPDATE grade_subjects SET block_id=NULL, updated_at=now() WHERE block_id=$1`, [id]);
  const rows = await d.query(`DELETE FROM grade_blocks WHERE id=$1 RETURNING id`, [id]);
  return rows.length ? { ok: true, value: { deleted: true } } : { ok: false, status: 404, error: "Bloc introuvable" };
}

/* ---------- Matières ---------- */

async function blockExists(id: string | null | undefined): Promise<boolean> {
  if (!id) return true;
  const d = await db();
  return (await d.query(`SELECT 1 FROM grade_blocks WHERE id=$1`, [id])).length > 0;
}

export async function createSubject(input: unknown): Promise<Outcome<GradeSubject>> {
  const parsed = SubjectInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  if (!(await blockExists(v.blockId))) return { ok: false, status: 422, error: "Données refusées", details: ["blockId : bloc introuvable"] };
  const d = await db();
  const rows = await d.query(
    `INSERT INTO grade_subjects (id, name, block_id, trimester, coef, ects, weighting, hidden, position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [randomUUID(), v.name, v.blockId, v.trimester, v.coef, v.ects, v.weighting ? JSON.stringify(v.weighting) : null, v.hidden, v.position],
  );
  return { ok: true, value: subjectFrom(rows[0]) };
}

export async function updateSubject(id: string, patch: unknown): Promise<Outcome<GradeSubject>> {
  const parsed = SubjectPatchSchema.safeParse(patch);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await blockExists(parsed.data.blockId))) return { ok: false, status: 422, error: "Données refusées", details: ["blockId : bloc introuvable"] };
  const d = await db();
  const current = (await d.query(`SELECT * FROM grade_subjects WHERE id=$1`, [id]))[0];
  if (!current) return { ok: false, status: 404, error: "Matière introuvable" };
  const v = { ...subjectFrom(current), ...parsed.data };
  const rows = await d.query(
    `UPDATE grade_subjects SET name=$2, block_id=$3, trimester=$4, coef=$5, ects=$6, weighting=$7, hidden=$8, position=$9, updated_at=now() WHERE id=$1 RETURNING *`,
    [id, v.name, v.blockId, v.trimester, v.coef, v.ects, v.weighting ? JSON.stringify(v.weighting) : null, v.hidden, v.position],
  );
  return { ok: true, value: subjectFrom(rows[0]) };
}

/** Une matière venue de MyGES serait recréée à la prochaine synchro : on la masque plutôt. */
export async function deleteSubject(id: string): Promise<Outcome<{ deleted: true }>> {
  const d = await db();
  const current = (await d.query(`SELECT myges_course FROM grade_subjects WHERE id=$1`, [id]))[0];
  if (!current) return { ok: false, status: 404, error: "Matière introuvable" };
  if (current.myges_course) return { ok: false, status: 409, error: "Matière synchronisée depuis MyGES : masque-la plutôt que de la supprimer" };
  await d.query(`DELETE FROM grade_subjects WHERE id=$1`, [id]);
  return { ok: true, value: { deleted: true } };
}

/* ---------- Notes ---------- */

export async function createEntry(input: unknown): Promise<Outcome<GradeEntry>> {
  const parsed = EntryInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const d = await db();
  if (!(await d.query(`SELECT 1 FROM grade_subjects WHERE id=$1`, [v.subjectId])).length) return { ok: false, status: 422, error: "Données refusées", details: ["subjectId : matière introuvable"] };
  const rows = await d.query(
    `INSERT INTO grade_entries (id, subject_id, label, kind, value, out_of, weight, date, source) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'manual') RETURNING *`,
    [randomUUID(), v.subjectId, v.label, v.kind, v.value, v.outOf, v.weight, v.date],
  );
  return { ok: true, value: entryFrom(rows[0]) };
}

/**
 * Une note manuelle se modifie librement. Pour une note MyGES, seuls l'intitulé, le type,
 * le poids et la date sont modifiables (la valeur reste celle de MyGES).
 */
export async function updateEntry(id: string, patch: unknown): Promise<Outcome<GradeEntry>> {
  const parsed = EntryPatchSchema.safeParse(patch);
  if (!parsed.success) return invalid(parsed.error);
  const d = await db();
  const current = (await d.query(`SELECT * FROM grade_entries WHERE id=$1`, [id]))[0];
  if (!current) return { ok: false, status: 404, error: "Note introuvable" };
  const prev = entryFrom(current);
  if (prev.source === "myges" && (parsed.data.value !== undefined || parsed.data.outOf !== undefined)) return { ok: false, status: 409, error: "Note MyGES : sa valeur ne se modifie pas dans DAILY" };
  const v = { ...prev, ...parsed.data };
  if (v.value > v.outOf) return { ok: false, status: 422, error: "Données refusées", details: ["value : la note dépasse le barème"] };
  const rows = await d.query(`UPDATE grade_entries SET label=$2, kind=$3, value=$4, out_of=$5, weight=$6, date=$7, updated_at=now() WHERE id=$1 RETURNING *`, [id, v.label, v.kind, v.value, v.outOf, v.weight, v.date]);
  return { ok: true, value: entryFrom(rows[0]) };
}

export async function deleteEntry(id: string): Promise<Outcome<{ deleted: true }>> {
  const d = await db();
  const current = (await d.query(`SELECT source FROM grade_entries WHERE id=$1`, [id]))[0];
  if (!current) return { ok: false, status: 404, error: "Note introuvable" };
  if (current.source === "myges") return { ok: false, status: 409, error: "Note MyGES : elle reviendrait à la prochaine synchro. Change son type ou masque la matière" };
  await d.query(`DELETE FROM grade_entries WHERE id=$1`, [id]);
  return { ok: true, value: { deleted: true } };
}

/* ---------- Import MyGES ---------- */

export type ImportSummary = { createdSubjects: number; updatedSubjects: number; added: number; updated: number; removed: number; unchanged: number };

/** Clé stable d'une note importée : matière + type + rang. */
export const mygesKey = (course: string, type: "cc" | "exam", rank: number) => `${course}|${type}|${rank}`;

/**
 * Importe les notes MyGES synchronisées.
 * - Crée la matière si besoin (trimestre déduit du nom), sinon met à jour UNIQUEMENT les valeurs
 *   MyGES (coef, ECTS, moyenne, intervenant) : nom, bloc, trimestre, coef/ECTS saisis, pondération
 *   et visibilité restent ceux de l'utilisateur.
 * - Notes MyGES : ajoutées ou mises à jour (valeur seulement) ; retirées si MyGES ne les publie plus.
 * - Les notes manuelles ne sont jamais lues ni modifiées.
 */
export async function importMygesGrades(grades: MygesGrade[]): Promise<ImportSummary> {
  const d = await db();
  const s: ImportSummary = { createdSubjects: 0, updatedSubjects: 0, added: 0, updated: 0, removed: 0, unchanged: 0 };
  const seenCourses = new Set<string>();
  for (const g of grades) {
    const course = g.course.trim();
    if (!course || seenCourses.has(course)) continue;
    seenCourses.add(course);
    let subject = (await d.query(`SELECT * FROM grade_subjects WHERE myges_course=$1`, [course]))[0];
    if (!subject) {
      subject = (
        await d.query(`INSERT INTO grade_subjects (id, name, myges_course, trimester, myges_coef, myges_ects, myges_average, teacher) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [
          randomUUID(),
          course,
          course,
          deduceTrimester(course, g.trimester),
          g.coef,
          g.ects,
          g.average,
          g.teacher ?? null,
        ])
      )[0];
      s.createdSubjects++;
    } else if (num(subject.myges_coef) !== g.coef || num(subject.myges_ects) !== g.ects || num(subject.myges_average) !== g.average || ((subject.teacher as string | null) ?? null) !== (g.teacher ?? null)) {
      await d.query(`UPDATE grade_subjects SET myges_coef=$2, myges_ects=$3, myges_average=$4, teacher=$5, updated_at=now() WHERE id=$1`, [subject.id, g.coef, g.ects, g.average, g.teacher ?? null]);
      s.updatedSubjects++;
    }
    const subjectId = String(subject.id);
    const wanted = [
      ...g.grades.map((value, i) => ({ key: mygesKey(course, "cc", i), kind: "cc" as const, label: `CC ${i + 1}`, value })),
      ...(g.exam !== null && g.exam !== undefined ? [{ key: mygesKey(course, "exam", 0), kind: "partiel" as const, label: "Examen", value: g.exam }] : []),
    ].filter((w) => Number.isFinite(w.value) && w.value >= 0 && w.value <= 20); // MyGES publie des notes sur 20
    const existing = await d.query(`SELECT * FROM grade_entries WHERE subject_id=$1 AND source='myges'`, [subjectId]);
    const byKey = new Map(existing.map((r) => [String(r.myges_key), r]));
    for (const w of wanted) {
      const prev = byKey.get(w.key);
      byKey.delete(w.key);
      const outOf = 20;
      if (!prev) {
        await d.query(`INSERT INTO grade_entries (id, subject_id, label, kind, value, out_of, source, myges_key) VALUES ($1,$2,$3,$4,$5,$6,'myges',$7)`, [randomUUID(), subjectId, w.label, w.kind, w.value, outOf, w.key]);
        s.added++;
      } else if (Number(prev.value) !== w.value) {
        await d.query(`UPDATE grade_entries SET value=$2, out_of=$3, updated_at=now() WHERE id=$1`, [prev.id, w.value, outOf]);
        s.updated++;
      } else s.unchanged++;
    }
    for (const gone of byKey.values()) {
      await d.query(`DELETE FROM grade_entries WHERE id=$1 AND source='myges'`, [gone.id]);
      s.removed++;
    }
  }
  return s;
}
