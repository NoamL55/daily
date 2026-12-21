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

import { parseWeekRhythm } from "@/lib/planner/rhythm";

describe("rythme de la semaine (DAILY_WEEK_RHYTHM) et exceptions", () => {
  const { rhythm } = parseWeekRhythm("mon:work,tue:work,wed:work,thu:school,fri:school");
  const base: DayInputs = { schoolCourseDays: new Set(), schoolPeriods: [], leaves: [], rhythm };
  // Semaine du lundi 11 au dimanche 17 janvier 2027 (aucun férié).
  it("lecture du format, valeurs françaises et entrées invalides signalées", () => {
    expect(parseWeekRhythm(undefined)).toMatchObject({ configured: false, rhythm: ["rest", "work", "work", "work", "work", "work", "rest"] });
    const fr = parseWeekRhythm("lun:travail, jeu:école ; sam:repos, xyz:work, ven:plage");
    expect(fr.rhythm[1]).toBe("work");
    expect(fr.rhythm[4]).toBe("school");
    expect(fr.rhythm[5]).toBe("work");
    expect(fr.errors).toHaveLength(2);
  });
  it("lundi à mercredi travail, week-end repos", () => {
    expect(dayType("2027-01-11", base)).toMatchObject({ kind: "work", basis: "rhythm", presumed: true });
    expect(dayType("2027-01-13", base).kind).toBe("work");
    expect(dayType("2027-01-16", base).kind).toBe("rest");
  });
  it("jeudi sans cours MyGES = école présumée, horaires non publiés", () => {
    const thu = dayType("2027-01-14", base);
    expect(thu).toMatchObject({ kind: "school", basis: "rhythm", presumed: true });
    expect(thu.reasons.join(" ")).toMatch(/non publiés par MyGES/);
  });
  it("jeudi avec cours MyGES = école confirmée", () => {
    expect(dayType("2027-01-14", { ...base, schoolCourseDays: new Set(["2027-01-14"]) })).toMatchObject({ kind: "school", basis: "myges", presumed: false });
  });
  it("semaine de travail posée : jeudi et vendredi au travail, le week-end reste du repos", () => {
    const inputs = { ...base, workPeriods: [{ from: "2027-01-11", to: "2027-01-17", label: "Semaine entreprise" }] };
    expect(dayType("2027-01-14", inputs)).toMatchObject({ kind: "work", basis: "work-period" });
    expect(dayType("2027-01-15", inputs).kind).toBe("work");
    expect(dayType("2027-01-16", inputs).kind).toBe("rest");
  });
  it("semaine de travail posée mais cours MyGES réels : école, avec avertissement", () => {
    const d = dayType("2027-01-14", { ...base, schoolCourseDays: new Set(["2027-01-14"]), workPeriods: [{ from: "2027-01-11", to: "2027-01-15" }] });
    expect(d).toMatchObject({ kind: "school", basis: "myges" });
    expect(d.conflict).toMatch(/MyGES publie des cours/);
  });
  it("semaine d'école posée : lundi à l'école", () => {
    expect(dayType("2027-01-11", { ...base, schoolPeriods: [{ from: "2027-01-11", to: "2027-01-15" }] })).toMatchObject({ kind: "school", basis: "school-period" });
  });
  it("vacances scolaires : pas d'école présumée le jeudi, le lundi reste travaillé", () => {
    const inputs = { ...base, vacations: [{ from: "2027-01-11", to: "2027-01-17", label: "Vacances d'hiver" }] };
    expect(dayType("2027-01-14", inputs)).toMatchObject({ kind: "vacation", label: "Vacances d'hiver", basis: "vacation" });
    expect(dayType("2027-01-11", inputs).kind).toBe("work");
  });
  it("férié un jeudi d'école : férié", () => {
    // Jeudi 6 mai 2027 : Ascension.
    expect(dayType("2027-05-06", { ...base, schoolCourseDays: new Set(["2027-05-06"]) }).kind).toBe("holiday");
  });
  it("congé un jour de rythme école sans cours : congé, sans avertissement (aucun cours réel)", () => {
    const d = dayType("2027-01-14", { ...base, leaves: [{ from: "2027-01-14", to: "2027-01-14" }] });
    expect(d.kind).toBe("leave");
    expect(d.conflict).toBeUndefined();
  });
});

import { defaultDaySchedule, mergeDayDefaults } from "@/lib/habitual";
describe("journée par défaut des nouveaux types", () => {
  const { rhythm } = parseWeekRhythm("mon:work,tue:work,wed:work,thu:school,fri:school");
  const base: DayInputs = { schoolCourseDays: new Set(), schoolPeriods: [], leaves: [], rhythm };
  it("école présumée : « École (horaires non publiés par MyGES) », sans horaire", () => {
    const [ev] = defaultDaySchedule(dayType("2027-01-14", base));
    expect(ev).toMatchObject({ title: "École (horaires non publiés par MyGES)", category: "school", status: "assumed" });
    expect(ev.start).toBeUndefined();
  });
  it("vacances scolaires : bandeau non confirmé", () => {
    expect(defaultDaySchedule(dayType("2027-01-14", { ...base, vacations: [{ from: "2027-01-11", to: "2027-01-15" }] }))[0]).toMatchObject({ category: "rest", status: "assumed" });
  });
});

describe("journée par défaut sans doublon", () => {
  const work = { id: "w", title: "Entreprise", category: "work" as const, status: "assumed" as const, start: "09:30", end: "17:30" };
  it("pas de second créneau de travail si le briefing en a déjà un", () => {
    expect(mergeDayDefaults([{ ...work, id: "briefing" }], [work])).toHaveLength(1);
  });
  it("ajouté quand la journée n'a qu'un rendez-vous", () => {
    expect(mergeDayDefaults([{ id: "r", title: "Rendez-vous", category: "appointment", status: "confirmed" }], [work])).toHaveLength(2);
  });
});
