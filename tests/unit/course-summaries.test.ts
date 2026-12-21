import { describe, expect, it } from "vitest";
import type { AgendaEntry } from "@/lib/planner/agenda";
import { attachSummaries } from "@/lib/planner/summaries";
import type { CourseSummary } from "@/lib/schema/briefing";

const course = (id: string, title: string, start: string, end: string): AgendaEntry => ({ key: `myges:${id}`, source: "myges", id, title, category: "school", start, end, allDay: false, due: null, status: "scheduled" });
const summary = (over: Partial<CourseSummary>): CourseSummary => ({ id: "r1", course: "Cours fictif", date: "2027-01-11", summary: "Ce qui a été vu.", keyPoints: [], homework: [], questions: [], writtenAt: "2027-01-11T18:00:00+01:00", ...over });

describe("résumés de cours", () => {
  const now = Date.parse("2027-01-11T20:00:00Z");
  const a = course("100", "Cours fictif", "2027-01-11T08:45:00Z", "2027-01-11T10:15:00Z");
  const b = course("101", "Autre cours", "2027-01-11T13:00:00Z", "2027-01-11T14:30:00Z");
  it("rattaché par identifiant MyGES, même avec le préfixe", () => {
    const [x] = attachSummaries([a], [summary({ reservationId: "myges:100", course: "Intitulé différent" })], now);
    expect(x.summary?.summary).toBe("Ce qui a été vu.");
  });
  it("sinon par intitulé (accents et casse ignorés), date et heure de début", () => {
    const [x, y] = attachSummaries([a, b], [summary({ course: "COURS FICTIF", start: "09:45" })], now);
    expect(x.summary).toBeDefined();
    expect(y.summary).toBeUndefined();
    expect(y.awaitingSummary).toBe(true);
    const [z] = attachSummaries([a], [summary({ course: "Cours fictif", start: "14:00" })], now);
    expect(z.summary).toBeUndefined();
  });
  it("le plus récent l'emporte ; cours futur ou annulé : pas d'invitation", () => {
    const [x] = attachSummaries([a], [summary({ summary: "Ancien", writtenAt: "2027-01-11T17:00:00+01:00" }), summary({ id: "r2", summary: "Nouveau", writtenAt: "2027-01-11T19:00:00+01:00" })], now);
    expect(x.summary?.summary).toBe("Nouveau");
    const future = course("102", "Plus tard", "2027-01-12T08:00:00Z", "2027-01-12T10:00:00Z");
    const cancelled = { ...b, status: "cancelled" };
    const [f, c] = attachSummaries([future, cancelled], [], now);
    expect(f.awaitingSummary).toBeUndefined();
    expect(c.awaitingSummary).toBeUndefined();
  });
});
