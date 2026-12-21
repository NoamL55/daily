import { describe, expect, it } from "vitest";
import { aggregate, buildGradeBook, datedEntries, deduceTrimester, describeWeighting, ectsSummary, neededGrade, subjectResult, type GradeBlock, type GradeEntry, type GradeSubject, type Weighting } from "@/lib/grades/compute";
import { EntryInputSchema, WeightingSchema } from "@/lib/grades/schema";

const subject = (id: string, over: Partial<GradeSubject> = {}): GradeSubject => ({ id, name: id, mygesCourse: null, blockId: null, trimester: 1, coef: null, ects: null, mygesCoef: null, mygesEcts: null, mygesAverage: null, teacher: null, weighting: null, hidden: false, position: 0, ...over });
let n = 0;
const entry = (subjectId: string, kind: GradeEntry["kind"], value: number, over: Partial<GradeEntry> = {}): GradeEntry => ({ id: `e${++n}`, subjectId, label: kind, kind, value, outOf: 20, weight: null, date: null, source: "manual", mygesKey: null, ...over });
const cc50: Weighting = { mode: "cc-exam", ccPercent: 50 };

describe("moyenne de matière", () => {
  it("CC/partiel 50/50 : moyenne des CC puis pondération", () => {
    const r = subjectResult(subject("a"), [entry("a", "cc", 12), entry("a", "cc", 14), entry("a", "partiel", 10)], cc50);
    expect(r.average).toBe(11.5);
    expect(r.parts.map((p) => p.effectivePercent)).toEqual([50, 50]);
    expect(r.notes).toEqual([]);
  });

  it("préréglages 40/60, 30/70 et 60/40", () => {
    const es = [entry("a", "cc", 16), entry("a", "partiel", 8)];
    expect(subjectResult(subject("a"), es, { mode: "cc-exam", ccPercent: 40 }).average).toBe(11.2);
    expect(subjectResult(subject("a"), es, { mode: "cc-exam", ccPercent: 30 }).average).toBe(10.4);
    expect(subjectResult(subject("a"), es, { mode: "cc-exam", ccPercent: 60 }).average).toBe(12.8);
  });

  it("seule partie présente : elle compte pour 100 % et c'est dit", () => {
    const r = subjectResult(subject("a"), [entry("a", "cc", 13)], cc50);
    expect(r.average).toBe(13);
    expect(r.notes[0]).toMatch(/Aucune note en partiel/);
    expect(r.parts.find((p) => p.key === "cc")?.effectivePercent).toBe(100);
  });

  it("en mode CC/partiel, projet, oral et TP comptent dans le contrôle continu", () => {
    const r = subjectResult(subject("a"), [entry("a", "projet", 18), entry("a", "oral", 10), entry("a", "partiel", 6)], cc50);
    expect(r.average).toBe(10);
  });

  it("toutes les notes à égalité, poids et barèmes respectés", () => {
    const r = subjectResult(subject("a"), [entry("a", "cc", 15, { outOf: 30 }), entry("a", "partiel", 16, { weight: 3 })], { mode: "equal" });
    // 15/30 = 10/20 (poids 1) ; 16 (poids 3), donc (10 + 48) / 4 = 14,5
    expect(r.average).toBe(14.5);
  });

  it("pondération libre par type : CC 30 %, partiel 60 %, projet 10 %", () => {
    const w: Weighting = { mode: "custom", percents: { cc: 30, partiel: 60, projet: 10 } };
    const r = subjectResult(subject("a"), [entry("a", "cc", 10), entry("a", "partiel", 15), entry("a", "projet", 20)], w);
    expect(r.average).toBe(14);
  });

  it("pondération libre : type sans note exclu, poids restants renormalisés", () => {
    const w: Weighting = { mode: "custom", percents: { cc: 30, partiel: 60, projet: 10 } };
    const r = subjectResult(subject("a"), [entry("a", "cc", 10), entry("a", "projet", 20)], w);
    expect(r.average).toBe(12.5); // (10 × 30 + 20 × 10) / 40
    expect(r.notes[0]).toMatch(/partiel/);
    expect(r.parts.find((p) => p.key === "cc")?.effectivePercent).toBe(75);
  });

  it("pondération libre : un type à 0 % est ignoré et signalé", () => {
    const r = subjectResult(subject("a"), [entry("a", "cc", 10), entry("a", "oral", 2)], { mode: "custom", percents: { cc: 100 } });
    expect(r.average).toBe(10);
    expect(r.notes.join(" ")).toMatch(/1 note ignorée \(oral/);
  });

  it("partie à 0 % seule présente : moyenne simple de ces notes", () => {
    const r = subjectResult(subject("a"), [entry("a", "cc", 9)], { mode: "cc-exam", ccPercent: 0 });
    expect(r.average).toBe(9);
    expect(r.notes[0]).toMatch(/0 %/);
  });

  it("la pondération de la matière l'emporte sur le réglage global", () => {
    const s = subject("a", { weighting: { mode: "cc-exam", ccPercent: 30 } });
    const r = subjectResult(s, [entry("a", "cc", 20), entry("a", "partiel", 10)], cc50);
    expect(r.average).toBe(13);
    expect(r.weightingSource).toBe("matière");
  });

  it("aucune note : moyenne nulle, ECTS en attente", () => {
    const r = subjectResult(subject("a", { mygesEcts: 4 }), [], cc50);
    expect(r).toMatchObject({ average: null, ectsStatus: "pending", ects: 4, count: 0 });
  });

  it("coefficient et ECTS saisis prioritaires sur ceux de MyGES", () => {
    const r = subjectResult(subject("a", { coef: 3, mygesCoef: 2, mygesEcts: 5 }), [], cc50);
    expect(r.coef).toBe(3);
    expect(r.ects).toBe(5);
  });
});

describe("agrégats, ECTS et carnet", () => {
  it("bloc pondéré par les coefficients ; matière sans coefficient exclue et signalée", () => {
    const subjects = [subject("a", { mygesCoef: 2 }), subject("b", { mygesCoef: 1 }), subject("c"), subject("d", { mygesCoef: 4 })];
    const entries = [entry("a", "cc", 15), entry("b", "cc", 6), entry("c", "cc", 20)];
    const results = subjects.map((s) => ({ name: s.name, result: subjectResult(s, entries, cc50) }));
    const agg = aggregate(results);
    expect(agg.average).toBe(12); // (15 × 2 + 6 × 1) / 3
    expect(agg.missingCoef).toEqual(["c"]);
    expect(agg.withoutGrades).toEqual(["d"]);
    expect(agg.coefTotal).toBe(3);
  });

  it("coefficient 0 : ne compte pas, sans alerte", () => {
    const agg = aggregate([{ name: "z", result: subjectResult(subject("z", { coef: 0 }), [entry("z", "cc", 5)], cc50) }]);
    expect(agg).toMatchObject({ average: null, missingCoef: [], counted: 0 });
  });

  it("ECTS estimés sans compensation", () => {
    const subjects = [subject("a", { ects: 4 }), subject("b", { ects: 3 }), subject("c", { ects: 2 }), subject("d")];
    const entries = [entry("a", "cc", 10), entry("b", "cc", 9.99)];
    const s = ectsSummary(subjects.map((x) => subjectResult(x, entries, cc50)));
    expect(s).toEqual({ validated: 4, failed: 3, pending: 2, total: 9, unknown: 1 });
  });

  it("carnet : trimestres, blocs, à classer, masquées et moyenne générale", () => {
    const blocks: GradeBlock[] = [{ id: "B1", name: "Systèmes", trimester: 1, position: 0, ectsTarget: 10 }, { id: "B2", name: "Vide T2", trimester: 2, position: 1, ectsTarget: null }];
    const subjects = [
      subject("asm", { name: "T1 - assembleur", blockId: "B1", coef: 2, ects: 4 }),
      subject("linux", { name: "T2 - linux", trimester: 2, coef: 1, ects: 3 }),
      subject("wifi", { name: "E2 - wifi", trimester: null, coef: 1 }),
      subject("cache", { name: "Masquée", coef: 5, hidden: true }),
    ];
    const entries = [entry("asm", "cc", 14), entry("linux", "cc", 8), entry("wifi", "cc", 20), entry("cache", "cc", 0)];
    const book = buildGradeBook(blocks, subjects, entries, cc50);
    expect(book.trimesters.map((t) => t.trimester)).toEqual([1, 2]);
    expect(book.trimesters[0].aggregate.average).toBe(14);
    expect(book.trimesters[0].blocks[0].block?.name).toBe("Systèmes");
    expect(book.trimesters[1].blocks.map((b) => b.block?.name ?? "sans bloc")).toEqual(["Vide T2", "sans bloc"]);
    expect(book.unclassified.map((s) => s.id)).toEqual(["wifi"]);
    expect(book.hidden.map((s) => s.id)).toEqual(["cache"]);
    // Générale : (14×2 + 8×1 + 20×1) / 4 = 14 ; la matière masquée ne compte pas
    expect(book.general.average).toBe(14);
    expect(book.blocks[0].ects).toMatchObject({ validated: 4, total: 4 });
    expect(book.ects).toMatchObject({ validated: 4, failed: 3, unknown: 1 });
  });

  it("aucune matière : rien n'est inventé", () => {
    const book = buildGradeBook([], [], [], cc50);
    expect(book.general.average).toBeNull();
    expect(book.trimesters).toEqual([]);
  });
});

describe("simulateur : note nécessaire au partiel", () => {
  it("50/50 avec 12 de CC : 8 pour avoir 10", () => {
    expect(neededGrade(subject("a"), [entry("a", "cc", 12)], cc50, 10)).toEqual({ status: "reachable", needed: 8 });
  });
  it("cible déjà atteinte, cible impossible", () => {
    expect(neededGrade(subject("a"), [entry("a", "cc", 20)], cc50, 10)).toEqual({ status: "already", needed: 0 });
    const r = neededGrade(subject("a"), [entry("a", "cc", 2)], { mode: "cc-exam", ccPercent: 60 }, 14);
    expect(r.status).toBe("impossible");
    expect(r.needed).toBeGreaterThan(20);
  });
  it("sans aucune note : la note au partiel doit valoir la cible", () => {
    expect(neededGrade(subject("a"), [], cc50, 12)).toEqual({ status: "reachable", needed: 12 });
  });
  it("partiel déjà noté : la nouvelle note fait moyenne avec l'ancienne", () => {
    // CC 10, partiel 6 ; partiel = moyenne(6, x) ; 0,5×10 + 0,5×(6+x)/2 = 12 donne x = 22 : impossible
    expect(neededGrade(subject("a"), [entry("a", "cc", 10), entry("a", "partiel", 6)], cc50, 12).status).toBe("impossible");
  });
  it("arrondi au centième supérieur et barème sur 40", () => {
    const r = neededGrade(subject("a"), [entry("a", "cc", 11)], { mode: "cc-exam", ccPercent: 30 }, 10, "partiel", 40);
    // 0,3×11 + 0,7×x = 10 donne x = 9,5714… sur 20, soit 19,15 sur 40
    expect(r).toEqual({ status: "reachable", needed: 19.15 });
  });
  it("type à 0 % : aucune influence", () => {
    expect(neededGrade(subject("a"), [entry("a", "cc", 10)], { mode: "custom", percents: { cc: 100 } }, 12, "oral").status).toBe("no-effect");
  });
});

describe("trimestre, libellés et validation", () => {
  it("trimestre déduit du préfixe ou du champ MyGES ; E… à classer", () => {
    expect(deduceTrimester("T1 - architecture et programmation assembleur")).toBe(1);
    expect(deduceTrimester("T2 - projet annuel")).toBe(2);
    expect(deduceTrimester("E2 - sécurité wifi", "Trimestre 2")).toBeNull();
    expect(deduceTrimester("Anglais", "2ème trimestre")).toBe(2);
    expect(deduceTrimester("Anglais")).toBeNull();
  });
  it("description lisible de la pondération", () => {
    expect(describeWeighting(cc50)).toBe("CC 50 % · partiel 50 %");
    expect(describeWeighting({ mode: "custom", percents: { cc: 30, partiel: 60, projet: 10 } })).toBe("Contrôle continu 30 % · Partiel 60 % · Projet 10 %");
  });
  it("pondération libre : la somme doit faire 100 %", () => {
    expect(WeightingSchema.safeParse({ mode: "custom", percents: { cc: 30, partiel: 60 } }).success).toBe(false);
    expect(WeightingSchema.safeParse({ mode: "custom", percents: { cc: 30, partiel: 70 } }).success).toBe(true);
    expect(WeightingSchema.safeParse({ mode: "cc-exam", ccPercent: 120 }).success).toBe(false);
  });
  it("note au-delà du barème refusée", () => {
    expect(EntryInputSchema.safeParse({ subjectId: "a", label: "x", kind: "cc", value: 21 }).success).toBe(false);
    expect(EntryInputSchema.safeParse({ subjectId: "a", label: "x", kind: "cc", value: 18, outOf: 20, date: "2026-12-01" }).success).toBe(true);
  });
  it("notes datées triées pour le graphique, matières masquées exclues", () => {
    const subjects = [subject("a"), subject("h", { hidden: true })];
    const list = datedEntries([entry("a", "cc", 10, { date: "2026-12-10" }), entry("a", "cc", 15, { date: "2026-11-02", outOf: 30 }), entry("h", "cc", 1, { date: "2026-10-01" }), entry("a", "cc", 3)], subjects);
    expect(list.map((x) => [x.date, x.value])).toEqual([["2026-11-02", 10], ["2026-12-10", 10]]);
  });
});
