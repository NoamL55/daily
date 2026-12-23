import { describe, expect, it } from "vitest";
import { HOME_IDS } from "@/lib/home-layout";
import { priorityActions, wakeDay } from "@/lib/home-day";
import type { PlannerItem } from "@/lib/planner/schema";
import type { DayPlan } from "@/lib/trips/plan";

const NOW = new Date("2026-12-23T12:00:00+01:00");
const task = (id: string, dueAt: string | null, priority = "normal") => ({ id, title: `Tâche ${id}`, dueAt, priority }) as unknown as PlannerItem;
const plan = (date: string, leaveAt: string | null, start = leaveAt) => ({ date, leaveAt, start }) as DayPlan;

describe("accueil : ma journée d'abord", () => {
  it("suit l'ordre demandé", () => {
    const wanted = ["planning", "reveil", "meteo", "mails", "actions", "une", "psg", "tech", "jeux", "innovations", "motivation", "anecdote"];
    expect(HOME_IDS.filter((id) => wanted.includes(id))).toEqual(wanted);
  });
  it("priorités : retard, échéance proche ou priorité haute, jamais le reste", () => {
    const list = priorityActions([task("loin", "2027-02-01T08:00:00Z"), task("sans", null), task("haute", null, "high"), task("demain", "2026-12-24T08:00:00Z"), task("retard", "2026-12-20T08:00:00Z")], [{ label: "Relire un mail", kind: "read" }], NOW);
    expect(list.map((a) => [a.label, a.late])).toEqual([["Tâche retard", true], ["Tâche demain", false], ["Tâche haute", false], ["Relire un mail", false]]);
  });
  it("réveil : aujourd'hui tant que je ne suis pas parti, demain ensuite, rien si le planning manque", () => {
    const tomorrow = plan("2026-12-24", null);
    expect(wakeDay(plan("2026-12-23", "2026-12-23T14:00:00+01:00"), tomorrow, NOW)?.when).toBe("Aujourd'hui");
    expect(wakeDay(plan("2026-12-23", "2026-12-23T08:00:00+01:00"), tomorrow, NOW)?.when).toBe("Demain");
    expect(wakeDay(null, null, NOW)).toBeNull();
  });
});
