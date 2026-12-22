import type { GradeEntry, GradeSubject } from "./compute";

const rank = (e: GradeEntry) => Number(/(\d+)/.exec(e.label)?.[1] ?? 99);

/**
 * Range les notes comme le relevé MyGES : contrôles continus dans l'ordre (CC1, CC2…), examens à part.
 * Une note manuelle vient après celles de MyGES : elle ne décale jamais leurs colonnes.
 */
export function transcriptRows(subjects: GradeSubject[], entries: GradeEntry[]) {
  const rows = new Map(
    subjects.map((s) => {
      const own = entries.filter((e) => e.subjectId === s.id);
      const cc = own.filter((e) => e.kind !== "partiel").sort((a, b) => Number(a.source === "manual") - Number(b.source === "manual") || (a.source === "myges" ? rank(a) - rank(b) : 0));
      return [s.id, { cc, exams: own.filter((e) => e.kind === "partiel") }] as const;
    }),
  );
  return { rows, ccColumns: Math.max(1, ...[...rows.values()].map((r) => r.cc.length)) };
}
