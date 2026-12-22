import { describe, expect, it } from "vitest";
import type { GradeEntry, GradeSubject } from "@/lib/grades/compute";
import { transcriptRows } from "@/lib/grades/transcript";

const subject = (id: string) => ({ id, name: id }) as GradeSubject;
const entry = (id: string, subjectId: string, o: Partial<GradeEntry>): GradeEntry => ({ id, subjectId, label: id, kind: "cc", value: 10, outOf: 20, weight: null, date: null, source: "myges", mygesKey: null, ...o });

describe("relevé de notes", () => {
  it("range les CC dans l'ordre de MyGES, l'examen à part et les notes manuelles après", () => {
    const { rows, ccColumns } = transcriptRows([subject("a"), subject("b")], [
      entry("m", "a", { source: "manual", kind: "oral", label: "Oral 1" }),
      entry("2", "a", { label: "CC 2" }),
      entry("x", "a", { label: "Examen", kind: "partiel" }),
      entry("1", "a", { label: "CC 1" }),
    ]);
    expect(rows.get("a")!.cc.map((e) => e.id)).toEqual(["1", "2", "m"]);
    expect(rows.get("a")!.exams.map((e) => e.id)).toEqual(["x"]);
    expect(rows.get("b")).toEqual({ cc: [], exams: [] });
    expect(ccColumns).toBe(3);
  });
  it("garde au moins une colonne de CC sans aucune note", () => expect(transcriptRows([subject("a")], []).ccColumns).toBe(1));
});
