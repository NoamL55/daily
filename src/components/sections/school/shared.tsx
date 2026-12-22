import { formatDateTime } from "@/lib/time";

export const SCHOOL_VIEWS = [
  { id: "apercu", label: "Vue d'ensemble" },
  { id: "planning", label: "Planning" },
  { id: "notes", label: "Notes" },
  { id: "cours", label: "Cours et supports" },
  { id: "resumes", label: "Résumés" },
  { id: "projets", label: "Projets" },
  { id: "absences", label: "Absences" },
  { id: "changements", label: "Changements" },
] as const;
export type SchoolViewId = (typeof SCHOOL_VIEWS)[number]["id"];

export function SourceLine({ source, at }: { source: string; at?: string | null }) {
  return <p className="px-5 pt-3 text-[12px] text-fg3">Source : {source}{at ? `, synchronisé le ${formatDateTime(at)}` : ""}</p>;
}

/** Moyenne affichée à la française, ou tiret si aucune. */
export function fmtAvg(v: number | null | undefined): string {
  return v === null || v === undefined ? "—" : v.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function avgColor(v: number | null | undefined): string | undefined {
  if (v === null || v === undefined) return undefined;
  return v >= 12 ? "var(--ok)" : v >= 10 ? "var(--warn)" : "var(--bad)";
}
