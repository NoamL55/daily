import Link from "next/link";
import { formatDateTime } from "@/lib/time";

export const SCHOOL_VIEWS = [
  { id: "apercu", label: "Vue d'ensemble" },
  { id: "planning", label: "Planning" },
  { id: "notes", label: "Notes" },
  { id: "cours", label: "Cours et supports" },
  { id: "projets", label: "Projets" },
  { id: "absences", label: "Absences" },
] as const;
export type SchoolViewId = (typeof SCHOOL_VIEWS)[number]["id"];

export function SchoolTabs({ active }: { active: SchoolViewId }) {
  return (
    <nav aria-label="Rubriques de l'école" className="scroll-x no-scrollbar -mx-1 mb-3 flex gap-1.5 px-1">
      {SCHOOL_VIEWS.map((v) => (
        <Link
          key={v.id}
          href={v.id === "apercu" ? "/ecole" : `/ecole?vue=${v.id}`}
          aria-current={v.id === active ? "page" : undefined}
          className={`pressable flex-none rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold ${v.id === active ? "" : "bg-fill2 text-fg2"}`}
          style={v.id === active ? { background: "var(--tone)", color: "#fff" } : undefined}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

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
