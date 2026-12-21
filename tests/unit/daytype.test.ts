import { describe, expect, it } from "vitest";
import { frenchHolidays, holidayOn } from "@/lib/holidays";
import { dayType, type DayInputs } from "@/lib/planner/daytype";

describe("jours fériés", () => {
  it("dates fixes et mobiles 2027 (Pâques le 28 mars)", () => {
    const names = Object.fromEntries(frenchHolidays(2027).map((h) => [h.name, h.date]));
    expect(names["Lundi de Pâques"]).toBe("2027-03-29");
    expect(names["Ascension"]).toBe("2027-05-06");
    expect(names["Lundi de Pentecôte"]).toBe("2027-05-17");
    expect(frenchHolidays(2027)).toHaveLength(11);
    expect(holidayOn("2026-12-25")).toBe("Noël");
    expect(holidayOn("2026-12-24")).toBeNull();
  });
  it("Pâques 2026 (5 avril) et 2028 (16 avril)", () => {
    expect(holidayOn("2026-04-06")).toBe("Lundi de Pâques");
    expect(holidayOn("2028-04-17")).toBe("Lundi de Pâques");
  });
});

describe("type de journée", () => {
  const base: DayInputs = { schoolCourseDays: new Set(), schoolPeriods: [], leaves: [] };
  it("travail par défaut en semaine, repos le week-end", () => {
    expect(dayType("2027-01-05", base).kind).toBe("work");
    expect(dayType("2027-01-09", base).kind).toBe("rest");
  });
  it("école si MyGES a des cours ou si le calendrier d'alternance le dit", () => {
    expect(dayType("2027-01-11", { ...base, schoolCourseDays: new Set(["2027-01-11"]) }).kind).toBe("school");
    expect(dayType("2027-01-12", { ...base, schoolPeriods: [{ from: "2027-01-11", to: "2027-01-15" }] }).kind).toBe("school");
  });
  it("férié prioritaire sur tout", () => {
    expect(dayType("2027-05-06", { ...base, schoolCourseDays: new Set(["2027-05-06"]), leaves: [{ from: "2027-05-01", to: "2027-05-10" }] }).kind).toBe("holiday");
  });
  it("congé prioritaire sur le travail ; un jour d'école, il est appliqué mais signalé", () => {
    const work = dayType("2027-01-05", { ...base, leaves: [{ from: "2027-01-04", to: "2027-01-08", label: "Congés d'hiver" }] });
    expect(work).toMatchObject({ kind: "leave", label: "Congés d'hiver" });
    expect(work.conflict).toBeUndefined();
    const school = dayType("2027-01-11", { ...base, schoolCourseDays: new Set(["2027-01-11"]), leaves: [{ from: "2027-01-11", to: "2027-01-11" }] });
    expect(school.kind).toBe("leave");
    expect(school.conflict).toMatch(/école/);
  });
});

import { mergeDayDefaults } from "@/lib/habitual";
describe("journée par défaut sans doublon", () => {
  const work = { id: "w", title: "Entreprise", category: "work" as const, status: "assumed" as const, start: "09:30", end: "17:30" };
  it("pas de second créneau de travail si le briefing en a déjà un", () => {
    expect(mergeDayDefaults([{ ...work, id: "briefing" }], [work])).toHaveLength(1);
  });
  it("ajouté quand la journée n'a qu'un rendez-vous", () => {
    expect(mergeDayDefaults([{ id: "r", title: "Rendez-vous", category: "appointment", status: "confirmed" }], [work])).toHaveLength(2);
  });
});
