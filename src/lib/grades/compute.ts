/**
 * Calculs du carnet de notes de DAILY. Module pur (aucun accès réseau ni base) : utilisable
 * côté serveur comme dans le navigateur, et testé à part.
 *
 * Règles (reprises de BetterGES et complétées) :
 * - chaque note est ramenée sur 20 : valeur / barème × 20 ;
 * - à l'intérieur d'un groupe (contrôle continu, partiel, type…), moyenne pondérée par le poids
 *   de la note (1 par défaut) ;
 * - moyenne de matière = somme(moyenne du groupe × pourcentage) / somme des pourcentages des
 *   groupes qui ont au moins une note (les groupes vides sont exclus et les poids renormalisés) ;
 * - moyenne de bloc, de trimestre et générale = moyenne des matières pondérée par leur coefficient ;
 *   une matière sans coefficient (« N.C. ») est exclue et signalée ;
 * - ECTS estimés : acquis si la moyenne de la matière est d'au moins 10, sans compensation.
 */

export const ENTRY_KINDS = ["cc", "partiel", "projet", "oral", "tp", "autre"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export const KIND_LABELS: Record<EntryKind, string> = {
  cc: "Contrôle continu",
  partiel: "Partiel",
  projet: "Projet",
  oral: "Oral",
  tp: "TP",
  autre: "Autre",
};

export type Weighting = { mode: "cc-exam"; ccPercent: number } | { mode: "equal" } | { mode: "custom"; percents: Partial<Record<EntryKind, number>> };

/** Préréglages proposés par BetterGES. */
export const WEIGHTING_PRESETS: Array<{ id: string; label: string; weighting: Weighting }> = [
  { id: "50", label: "CC 50 % · partiel 50 %", weighting: { mode: "cc-exam", ccPercent: 50 } },
  { id: "40", label: "CC 40 % · partiel 60 %", weighting: { mode: "cc-exam", ccPercent: 40 } },
  { id: "30", label: "CC 30 % · partiel 70 %", weighting: { mode: "cc-exam", ccPercent: 30 } },
  { id: "60", label: "CC 60 % · partiel 40 %", weighting: { mode: "cc-exam", ccPercent: 60 } },
  { id: "equal", label: "Toutes les notes à égalité", weighting: { mode: "equal" } },
];

export const DEFAULT_WEIGHTING: Weighting = { mode: "cc-exam", ccPercent: 50 };

export type GradeBlock = { id: string; name: string; trimester: number | null; position: number; ectsTarget: number | null };

export type GradeSubject = {
  id: string;
  name: string;
  mygesCourse: string | null;
  blockId: string | null;
  trimester: number | null;
  /** Coefficient et ECTS saisis par l'utilisateur (prioritaires). */
  coef: number | null;
  ects: number | null;
  /** Valeurs transmises par MyGES (null si « N.C. »). */
  mygesCoef: number | null;
  mygesEcts: number | null;
  mygesAverage: number | null;
  teacher: string | null;
  weighting: Weighting | null;
  hidden: boolean;
  position: number;
};

export type GradeEntry = {
  id: string;
  subjectId: string;
  label: string;
  kind: EntryKind;
  value: number;
  outOf: number;
  weight: number | null;
  date: string | null;
  source: "myges" | "manual";
  mygesKey: string | null;
};

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function describeWeighting(w: Weighting): string {
  if (w.mode === "equal") return "Toutes les notes à égalité";
  if (w.mode === "cc-exam") return `CC ${w.ccPercent} % · partiel ${100 - w.ccPercent} %`;
  return ENTRY_KINDS.filter((k) => (w.percents[k] ?? 0) > 0)
    .map((k) => `${KIND_LABELS[k]} ${w.percents[k]} %`)
    .join(" · ");
}

/** Trimestre déduit du nom (« T1 - … ») ou du champ MyGES ; « E… » ou inconnu : à classer (null). */
export function deduceTrimester(name: string, field?: string | null): number | null {
  const fromName = /^\s*T\s*([1-3])\b/i.exec(name);
  if (fromName) return Number(fromName[1]);
  if (/^\s*E\s*\d*\s*-/i.test(name)) return null;
  if (field) {
    const m = /([1-3])/.exec(field);
    if (m) return Number(m[1]);
  }
  return null;
}

export function on20(e: Pick<GradeEntry, "value" | "outOf">): number {
  return (e.value / e.outOf) * 20;
}

function weightedMean(items: Array<{ v: number; w: number }>): number | null {
  const total = items.reduce((s, x) => s + x.w, 0);
  if (!items.length || total <= 0) return null;
  return items.reduce((s, x) => s + x.v * x.w, 0) / total;
}

export type SubjectPart = { key: string; label: string; percent: number; effectivePercent: number; average: number | null; count: number };

export type SubjectResult = {
  subjectId: string;
  average: number | null;
  weighting: Weighting;
  weightingSource: "matière" | "réglage global";
  parts: SubjectPart[];
  notes: string[];
  coef: number | null;
  ects: number | null;
  ectsStatus: "validated" | "failed" | "pending";
  count: number;
};

type Group = { key: string; label: string; percent: number; entries: GradeEntry[] };

function groupsOf(w: Weighting, entries: GradeEntry[]): { groups: Group[]; ignored: GradeEntry[] } {
  if (w.mode === "equal") return { groups: [{ key: "all", label: "Toutes les notes", percent: 100, entries }], ignored: [] };
  if (w.mode === "cc-exam") {
    return {
      groups: [
        { key: "cc", label: "Contrôle continu", percent: w.ccPercent, entries: entries.filter((e) => e.kind !== "partiel") },
        { key: "partiel", label: "Partiel", percent: 100 - w.ccPercent, entries: entries.filter((e) => e.kind === "partiel") },
      ],
      ignored: [],
    };
  }
  const groups: Group[] = ENTRY_KINDS.filter((k) => (w.percents[k] ?? 0) > 0).map((k) => ({ key: k, label: KIND_LABELS[k], percent: w.percents[k] ?? 0, entries: entries.filter((e) => e.kind === k) }));
  const kept = new Set(groups.map((g) => g.key));
  return { groups, ignored: entries.filter((e) => !kept.has(e.kind)) };
}

const list = (labels: string[]) => (labels.length <= 1 ? labels.join("") : `${labels.slice(0, -1).join(", ")} et ${labels[labels.length - 1]}`);

export function subjectResult(subject: GradeSubject, entries: GradeEntry[], global: Weighting): SubjectResult {
  const weighting = subject.weighting ?? global;
  const own = entries.filter((e) => e.subjectId === subject.id && Number.isFinite(e.value) && e.outOf > 0);
  const { groups, ignored } = groupsOf(weighting, own);
  const computed = groups.map((g) => ({ ...g, average: weightedMean(g.entries.map((e) => ({ v: on20(e), w: e.weight ?? 1 }))) }));
  const present = computed.filter((g) => g.average !== null);
  const totalPct = present.reduce((s, g) => s + g.percent, 0);
  const notes: string[] = [];
  let average: number | null = null;
  if (present.length && totalPct > 0) {
    average = present.reduce((s, g) => s + g.average! * g.percent, 0) / totalPct;
    const missing = computed.filter((g) => g.average === null && g.percent > 0);
    if (missing.length) notes.push(`Aucune note en ${list(missing.map((g) => g.label.toLowerCase()))} : ${list(present.map((g) => g.label.toLowerCase()))} compte${present.length > 1 ? "nt" : ""} pour 100 % (poids renormalisés).`);
  } else if (present.length) {
    // Seules des parties à 0 % ont des notes : on garde la seule partie présente, comme BetterGES.
    average = present.reduce((s, g) => s + g.average!, 0) / present.length;
    notes.push("Les seules notes présentes sont dans une partie à 0 % : moyenne simple de ces notes.");
  }
  if (ignored.length) {
    const kinds = [...new Set(ignored.map((e) => KIND_LABELS[e.kind].toLowerCase()))];
    notes.push(`${ignored.length} note${ignored.length > 1 ? "s" : ""} ignorée${ignored.length > 1 ? "s" : ""} (${list(kinds)} à 0 % dans la pondération).`);
  }
  const parts: SubjectPart[] = computed.map((g) => ({ key: g.key, label: g.label, percent: g.percent, effectivePercent: g.average !== null && totalPct > 0 ? round2((g.percent / totalPct) * 100) : 0, average: g.average === null ? null : round2(g.average), count: g.entries.length }));
  const coef = subject.coef ?? subject.mygesCoef;
  const ects = subject.ects ?? subject.mygesEcts;
  return {
    subjectId: subject.id,
    average: average === null ? null : round2(average),
    weighting,
    weightingSource: subject.weighting ? "matière" : "réglage global",
    parts,
    notes,
    coef,
    ects,
    ectsStatus: average === null ? "pending" : round2(average) >= 10 ? "validated" : "failed",
    count: own.length,
  };
}

export type Aggregate = { average: number | null; coefTotal: number; counted: number; missingCoef: string[]; withoutGrades: string[] };

/** Moyenne pondérée par les coefficients. Les matières sans coefficient sont exclues et listées. */
export function aggregate(items: Array<{ name: string; result: SubjectResult }>): Aggregate {
  const missingCoef: string[] = [];
  const withoutGrades: string[] = [];
  let sum = 0;
  let coefTotal = 0;
  let counted = 0;
  for (const { name, result } of items) {
    if (result.average === null) {
      withoutGrades.push(name);
      continue;
    }
    if (result.coef === null) {
      missingCoef.push(name);
      continue;
    }
    if (result.coef <= 0) continue;
    sum += result.average * result.coef;
    coefTotal += result.coef;
    counted++;
  }
  return { average: coefTotal > 0 ? round2(sum / coefTotal) : null, coefTotal: round2(coefTotal), counted, missingCoef, withoutGrades };
}

export type EctsSummary = { validated: number; failed: number; pending: number; total: number; unknown: number };

export function ectsSummary(results: SubjectResult[]): EctsSummary {
  const s: EctsSummary = { validated: 0, failed: 0, pending: 0, total: 0, unknown: 0 };
  for (const r of results) {
    if (r.ects === null) {
      s.unknown++;
      continue;
    }
    s.total += r.ects;
    s[r.ectsStatus] += r.ects;
  }
  return { validated: round2(s.validated), failed: round2(s.failed), pending: round2(s.pending), total: round2(s.total), unknown: s.unknown };
}

export type BlockView = { block: GradeBlock | null; subjects: GradeSubject[]; aggregate: Aggregate; ects: EctsSummary };
export type TrimesterView = { trimester: number; aggregate: Aggregate; ects: EctsSummary; blocks: BlockView[] };

export type GradeBook = {
  results: Record<string, SubjectResult>;
  trimesters: TrimesterView[];
  unclassified: GradeSubject[];
  blocks: BlockView[];
  general: Aggregate;
  ects: EctsSummary;
  hidden: GradeSubject[];
};

const byPosition = <T extends { position: number; name: string }>(a: T, b: T) => a.position - b.position || a.name.localeCompare(b.name, "fr");

function blockView(block: GradeBlock | null, subjects: GradeSubject[], results: Record<string, SubjectResult>): BlockView {
  const sorted = [...subjects].sort(byPosition);
  return { block, subjects: sorted, aggregate: aggregate(sorted.map((s) => ({ name: s.name, result: results[s.id] }))), ects: ectsSummary(sorted.map((s) => results[s.id])) };
}

/** Carnet complet : matière, bloc (par trimestre et sur l'année), trimestre et général. */
export function buildGradeBook(blocks: GradeBlock[], subjects: GradeSubject[], entries: GradeEntry[], global: Weighting): GradeBook {
  const results: Record<string, SubjectResult> = {};
  for (const s of subjects) results[s.id] = subjectResult(s, entries, global);
  const visible = subjects.filter((s) => !s.hidden);
  const sortedBlocks = [...blocks].sort(byPosition);
  const known = new Set(blocks.map((b) => b.id));
  const trimesterNumbers = [...new Set([1, 2, 3, ...visible.map((s) => s.trimester).filter((t): t is number => t !== null)])].sort();
  const trimesters: TrimesterView[] = [];
  for (const t of trimesterNumbers) {
    const inT = visible.filter((s) => s.trimester === t);
    if (!inT.length && !sortedBlocks.some((b) => b.trimester === t)) continue;
    const views: BlockView[] = [];
    for (const b of sortedBlocks) {
      const own = inT.filter((s) => s.blockId === b.id);
      if (own.length || b.trimester === t) views.push(blockView(b, own, results));
    }
    const loose = inT.filter((s) => !s.blockId || !known.has(s.blockId));
    if (loose.length) views.push(blockView(null, loose, results));
    trimesters.push({ trimester: t, aggregate: aggregate(inT.map((s) => ({ name: s.name, result: results[s.id] }))), ects: ectsSummary(inT.map((s) => results[s.id])), blocks: views });
  }
  return {
    results,
    trimesters,
    unclassified: visible.filter((s) => s.trimester === null).sort(byPosition),
    blocks: sortedBlocks.map((b) => blockView(b, visible.filter((s) => s.blockId === b.id), results)),
    general: aggregate(visible.map((s) => ({ name: s.name, result: results[s.id] }))),
    ects: ectsSummary(visible.map((s) => results[s.id])),
    hidden: subjects.filter((s) => s.hidden).sort(byPosition),
  };
}

export type Simulation = { status: "reachable" | "already" | "impossible" | "no-effect"; needed: number | null };

/**
 * Note nécessaire (sur `outOf`) à une nouvelle note du type `kind` pour que la matière atteigne `target`.
 * La moyenne de matière est affine en la note simulée : on la calcule pour 0 et pour 20, puis on résout.
 */
export function neededGrade(subject: GradeSubject, entries: GradeEntry[], global: Weighting, target: number, kind: EntryKind = "partiel", outOf = 20, weight = 1): Simulation {
  const a0 = unroundedAverage(subject, entries, global, kind, 0, weight);
  const a20 = unroundedAverage(subject, entries, global, kind, 20, weight);
  if (a0 === null || a20 === null || Math.abs(a20 - a0) < 1e-9) return { status: "no-effect", needed: null };
  const x20 = (20 * (target - a0)) / (a20 - a0);
  const x = (x20 / 20) * outOf;
  if (x <= 0) return { status: "already", needed: 0 };
  const needed = Math.ceil(x * 100 - 1e-6) / 100;
  return { status: needed > outOf ? "impossible" : "reachable", needed };
}

/** Moyenne de matière non arrondie avec une note simulée (sur 20), mêmes règles que subjectResult. */
export function unroundedAverage(subject: GradeSubject, entries: GradeEntry[], global: Weighting, kind: EntryKind, value: number, weight = 1): number | null {
  const weighting = subject.weighting ?? global;
  const own = [...entries.filter((e) => e.subjectId === subject.id && Number.isFinite(e.value) && e.outOf > 0), { id: "__simulation__", subjectId: subject.id, label: "Simulation", kind, value, outOf: 20, weight, date: null, source: "manual" as const, mygesKey: null }];
  const { groups } = groupsOf(weighting, own);
  const computed = groups.map((g) => ({ percent: g.percent, average: weightedMean(g.entries.map((e) => ({ v: on20(e), w: e.weight ?? 1 }))) }));
  const present = computed.filter((g) => g.average !== null);
  const total = present.reduce((s, g) => s + g.percent, 0);
  if (!present.length) return null;
  if (total <= 0) return present.reduce((s, g) => s + g.average!, 0) / present.length;
  return present.reduce((s, g) => s + g.average! * g.percent, 0) / total;
}

/** Notes datées, dans l'ordre chronologique, pour le graphique d'évolution. */
export function datedEntries(entries: GradeEntry[], subjects: GradeSubject[]): Array<{ date: string; value: number; subject: string; label: string }> {
  const names = new Map(subjects.filter((s) => !s.hidden).map((s) => [s.id, s.name]));
  return entries
    .filter((e) => e.date && names.has(e.subjectId))
    .map((e) => ({ date: e.date!, value: round2(on20(e)), subject: names.get(e.subjectId)!, label: e.label }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
