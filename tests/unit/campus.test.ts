import { describe, expect, it } from "vitest";
import type { AgendaEntry } from "../../src/lib/planner/agenda";
import { campusLegend, paintCampuses } from "../../src/lib/planner/campus";

const course = (campus?: string, source: AgendaEntry["source"] = "myges") => ({ key: `${source}:${campus}`, source, id: "x", title: "Cours fictif", category: "school", start: null, end: null, allDay: false, due: null, campus }) as AgendaEntry;

describe("couleur par campus", () => {
  it("une couleur distincte par campus, stable quand un nouveau apparaît ou qu'un autre manque", () => {
    const [a, b] = paintCampuses([course("Alpha"), course("Bêta")], ["Alpha", "Bêta"]);
    expect(a.color).not.toBe(b.color);
    expect(paintCampuses([course("beta ")], ["Alpha", "Bêta", "Gamma"])[0].color).toBe(b.color);
  });
  it("sans campus ou hors MyGES : aucune couleur ajoutée", () => {
    expect(paintCampuses([course(undefined), course("Alpha", "manual")], []).every((e) => e.color === undefined)).toBe(true);
  });
  it("légende sans doublon", () => {
    expect(campusLegend(paintCampuses([course("Bêta"), course("Alpha"), course("alpha")], [])).map((c) => c.name)).toEqual(["Alpha", "Bêta"]);
  });
});
