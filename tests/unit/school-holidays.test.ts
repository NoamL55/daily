import { describe, expect, it } from "vitest";
import { dayType } from "@/lib/planner/daytype";
import { DEFAULT_RHYTHM } from "@/lib/planner/rhythm";
import { SCHOOL_HOLIDAYS, officialVacations, schoolZone } from "@/lib/school-holidays";

const school = DEFAULT_RHYTHM.map((d) => (d === "work" ? "school" : d)) as typeof DEFAULT_RHYTHM;
const inputs = (date: string, over = {}) => ({ schoolCourseDays: new Set<string>(), schoolPeriods: [], leaves: [], rhythm: school, vacations: officialVacations(date, date, "C"), ...over });

describe("vacances scolaires officielles", () => {
  it("un jour d'école habituel pendant les vacances de Noël n'est plus annoncé comme école", () => {
    const d = dayType("2026-12-24", inputs("2026-12-24"));
    expect(d).toMatchObject({ kind: "vacation", label: "Vacances de Noël", presumed: true });
    expect(d.reasons).toContain("à confirmer avec ton école");
    expect(dayType("2026-12-25", inputs("2026-12-25")).kind).toBe("holiday");
    expect(dayType("2027-01-04", inputs("2027-01-04")).kind).toBe("school");
  });
  it("un cours MyGES l'emporte, sans fausse alerte ; un jour de travail le reste", () => {
    const d = dayType("2026-12-22", inputs("2026-12-22", { schoolCourseDays: new Set(["2026-12-22"]) }));
    expect(d.kind).toBe("school");
    expect(d.conflict).toBeUndefined();
    expect(dayType("2026-12-24", inputs("2026-12-24", { rhythm: DEFAULT_RHYTHM })).kind).toBe("work");
  });
  it("zones, désactivation et périodes cohérentes", () => {
    expect([schoolZone(""), schoolZone("b"), schoolZone("aucune")]).toEqual(["C", "B", null]);
    expect(officialVacations("2026-12-24", "2026-12-24", null)).toEqual([]);
    for (const rows of Object.values(SCHOOL_HOLIDAYS)) rows.forEach(([from, to], i) => expect(from <= to && (i === 0 || rows[i - 1][1] < from)).toBe(true));
  });
});
