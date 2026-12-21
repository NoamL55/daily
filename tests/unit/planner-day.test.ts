import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { entriesToSchedule, entryOnDay } from "@/components/sections/agenda/shared";
import { setDatabase } from "@/lib/db/client";
import { normalizeAgenda } from "@/lib/myges/client";
import { applyAgenda } from "@/lib/myges/sync";
import { composeDay, duplicates } from "@/lib/planner/compose";
import { loadDays } from "@/lib/planner/day";
import { createItem, deleteItem, listItems, restoreItem } from "@/lib/planner/repo";
import { addDays } from "@/lib/time";
import { minimalBriefing, useTempData, writeBriefingFile } from "./_helpers";

// Semaine passée du lundi 14 au dimanche 20 décembre 2026 (aucun férié).
const MONDAY = "2026-12-14";
const SUNDAY = "2026-12-20";
const THU = "2026-12-17";
const FRI = "2026-12-18";

let pg: PGlite;
let temp: ReturnType<typeof useTempData>;

beforeAll(async () => {
  temp = useTempData();
  process.env.DAILY_WEEK_RHYTHM = "mon:work,tue:work,wed:work,thu:school,fri:school";
  delete process.env.DAILY_AGENDA_FOOTBALL;
  delete process.env.DAILY_HABITUAL_SCHEDULE;
  writeBriefingFile(
    temp.dir,
    THU,
    minimalBriefing(THU, {
      schedule: [
        // Doublon du cours MyGES (même intitulé, même horaire) : ne doit pas apparaître deux fois.
        { id: "cours", start: "10:00", end: "12:00", title: "Algorithmique", category: "school", status: "confirmed" },
        { id: "sport", start: "19:00", end: "20:00", title: "Sport", category: "personal", status: "confirmed" },
      ],
    }),
  );
  pg = new PGlite();
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
  // Cours MyGES jeudi 17 décembre, 10 h – 12 h à Paris (9 h – 11 h UTC).
  const start = Date.parse("2026-12-17T09:00:00Z");
  await applyAgenda(
    normalizeAgenda([{ reservation_id: 501, name: "Algorithmique", type: "Cours", modality: "Présentiel", start_date: start, end_date: start + 2 * 3600_000, teacher: "M. Exemple", discipline: { name: "Algorithmique" }, rooms: [{ name: "A101", campus: "CAMPUS", color: "#123456" }] }]),
    new Date("2026-12-14T00:00:00Z"),
    new Date("2026-12-21T00:00:00Z"),
    new Date("2026-12-10T08:00:00Z"),
  );
  await createItem({ kind: "appointment", title: "Rendez-vous banque", category: "appointment", startAt: "2026-12-15T13:00:00Z", endAt: "2026-12-15T14:00:00Z" });
  await createItem({ kind: "homework", title: "Rendu TP", category: "school", dueAt: "2026-12-18T17:00:00Z" });
});

afterAll(async () => {
  setDatabase(null);
  await pg.close();
  temp.cleanup();
  delete process.env.DAILY_WEEK_RHYTHM;
});

const keys = (list: Array<{ key: string }>) => list.map((e) => e.key).sort();

describe("source commune planning / agenda (loadDays)", () => {
  it("fusionne MyGES, planificateur, briefing et journée par défaut sans doublon", async () => {
    const week = await loadDays(MONDAY, SUNDAY, { sync: false });
    expect(week.databaseReady).toBe(true);
    const thu = week.days.find((d) => d.date === THU)!;
    expect(thu.day).toMatchObject({ kind: "school", basis: "myges" });
    expect(thu.entries.map((e) => `${e.source}:${e.title}`)).toEqual(["myges:Algorithmique", "briefing:Sport"]);
    const fri = week.days.find((d) => d.date === FRI)!;
    expect(fri.day).toMatchObject({ kind: "school", basis: "rhythm", presumed: true });
    expect(fri.entries.map((e) => e.title)).toEqual(["École (horaires non publiés par MyGES)", "Rendu TP"]);
    expect(fri.entries[0]).toMatchObject({ source: "default", confirmation: "assumed" });
    const tue = week.days.find((d) => d.date === "2026-12-15")!;
    expect(tue.day.kind).toBe("work");
    expect(tue.entries.map((e) => e.source).sort()).toEqual(["default", "manual"]);
    expect(week.days.find((d) => d.date === "2026-12-19")!.entries).toEqual([]);
  });

  it("planning (semaine) et agenda (jour, mois) renvoient la même chose pour une même date", async () => {
    const planningWeek = await loadDays(MONDAY, SUNDAY, { sync: false });
    const agendaMonth = await loadDays("2026-11-30", "2027-01-10", { sync: false });
    for (let d = MONDAY; d <= SUNDAY; d = addDays(d, 1)) {
      const planning = planningWeek.days.find((x) => x.date === d)!;
      const agendaDay = (await loadDays(d, d, { sync: false })).days[0];
      // Ce que l'agenda affiche pour ce jour : ses entrées qui touchent la date.
      const agendaView = agendaMonth.entries.filter((e) => entryOnDay(e, d));
      expect(keys(agendaDay.entries)).toEqual(keys(planning.entries));
      expect(keys(agendaView)).toEqual(keys(planning.entries));
      expect(agendaDay.day).toEqual(planning.day);
      // La frise du planning est la conversion exacte de ces entrées.
      expect(entriesToSchedule(agendaView, d).map((e) => e.id).sort()).toEqual(entriesToSchedule(planning.entries, d).map((e) => e.id).sort());
    }
  });

  it("semaine de travail posée : vendredi au travail, jeudi reste à l'école (cours MyGES) avec avertissement", async () => {
    const period = await createItem({ kind: "work-period", title: "Semaine entreprise", category: "work", allDay: true, startAt: "2026-12-13T23:00:00Z", endAt: "2026-12-20T22:59:00Z" });
    expect(period.ok).toBe(true);
    try {
      const week = await loadDays(MONDAY, SUNDAY, { sync: false });
      expect(week.days.find((d) => d.date === FRI)!.day).toMatchObject({ kind: "work", basis: "work-period" });
      const thu = week.days.find((d) => d.date === THU)!.day;
      expect(thu).toMatchObject({ kind: "school", basis: "myges" });
      expect(thu.conflict).toMatch(/MyGES/);
    } finally {
      if (period.ok) await deleteItem(period.item.id);
    }
  });

  it("vacances scolaires posées : vendredi sans école présumée", async () => {
    const v = await createItem({ kind: "vacation", title: "Vacances de Noël", category: "holiday", allDay: true, startAt: "2026-12-17T23:00:00Z", endAt: "2026-12-18T22:59:00Z" });
    expect(v.ok).toBe(true);
    try {
      const fri = (await loadDays(FRI, FRI, { sync: false })).days[0];
      expect(fri.day).toMatchObject({ kind: "vacation", label: "Vacances de Noël" });
      expect(fri.entries.some((e) => e.title.startsWith("École"))).toBe(false);
    } finally {
      if (v.ok) await deleteItem(v.item.id);
    }
  });

  it("une synchronisation MyGES ne supprime jamais un élément manuel ; suppression annulable", async () => {
    const before = await listItems(new Date("2026-12-14T00:00:00Z"), new Date("2026-12-21T00:00:00Z"), { includeUndated: false });
    await applyAgenda([], new Date("2026-12-14T00:00:00Z"), new Date("2026-12-21T00:00:00Z"), new Date("2026-12-12T08:00:00Z"));
    const after = await listItems(new Date("2026-12-14T00:00:00Z"), new Date("2026-12-21T00:00:00Z"), { includeUndated: false });
    expect(after.map((i) => i.id).sort()).toEqual(before.map((i) => i.id).sort());
    const target = after.find((i) => i.title === "Rendu TP")!;
    expect(await deleteItem(target.id)).toBe(true);
    expect((await loadDays(FRI, FRI, { sync: false })).days[0].entries.some((e) => e.title === "Rendu TP")).toBe(false);
    expect(await restoreItem(target.id)).toBe(true);
    expect((await loadDays(FRI, FRI, { sync: false })).days[0].entries.some((e) => e.title === "Rendu TP")).toBe(true);
  });
});

describe("dédoublonnage (fonctions pures)", () => {
  const course = { key: "myges:1", source: "myges" as const, id: "1", title: "Réseaux", category: "school" as const, start: "2027-01-14T08:00:00.000Z", end: "2027-01-14T10:00:00.000Z", allDay: false, due: null };
  it("un créneau du briefing au même horaire et de même catégorie est un doublon", () => {
    expect(duplicates({ id: "x", start: "09:00", title: "Cours de réseaux", category: "school", status: "confirmed" }, [course])).toBe(true);
    expect(duplicates({ id: "y", start: "14:00", title: "Dentiste", category: "appointment", status: "confirmed" }, [course])).toBe(false);
  });
  it("« École » sans horaire est absorbé dès que MyGES publie des cours", () => {
    expect(composeDay("2027-01-14", [course], [{ id: "e", title: "École", category: "school", status: "assumed" }], undefined).map((e) => e.key)).toEqual(["myges:1"]);
  });
});
