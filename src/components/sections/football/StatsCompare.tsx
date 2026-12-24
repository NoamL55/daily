import type { MatchStat, TeamRef } from "@/lib/football/types";
import { Empty } from "@/components/ui/Card";
import { Crest } from "./Crest";
import { statLabel } from "./format";

function fmt(value: number | null, unit?: string): string {
  if (value === null) return "–";
  const text = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value);
  return unit === "%" ? `${text} %` : unit ? `${text} ${unit}` : text;
}

/** Statistiques comparées en barres opposées. Seules les statistiques fournies sont affichées. */
export function StatsCompare({ stats, home, away }: { stats: MatchStat[]; home: TeamRef; away: TeamRef }) {
  const rows = stats.filter((s) => s.home !== null || s.away !== null);
  if (!rows.length) return <Empty title="Statistiques non fournies pour ce match">Le fournisseur n'a publié aucune statistique pour cette rencontre.</Empty>;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3 text-[13px] font-semibold">
        <span className="flex min-w-0 items-center gap-2"><Crest team={home} size={22} /><span className="min-w-0 break-words">{home.name}</span></span>
        <span className="flex min-w-0 items-center gap-2"><span className="min-w-0 break-words">{away.name}</span><Crest team={away} size={22} /></span>
      </div>
      <ul className="space-y-3">
        {rows.map((s) => {
          const { label, unit } = statLabel(s.key, s.label);
          const u = s.unit ?? unit;
          const h = Math.max(0, s.home ?? 0);
          const a = Math.max(0, s.away ?? 0);
          const total = h + a;
          const hp = total ? (h / total) * 100 : 0;
          const ap = total ? (a / total) * 100 : 0;
          const lead = h > a ? "home" : a > h ? "away" : null;
          return (
            <li key={s.key || s.label}>
              <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                <span className={`num ${lead === "home" ? "font-bold" : "text-fg2"}`}>{fmt(s.home, u)}</span>
                <span className="min-w-0 break-words text-center text-[12.5px] text-fg3">{label}</span>
                <span className={`num ${lead === "away" ? "font-bold" : "text-fg2"}`}>{fmt(s.away, u)}</span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-1" aria-hidden>
                <div className="flex h-[7px] justify-end overflow-hidden rounded-full bg-fill">
                  <div className="h-full rounded-full" style={{ width: `${hp}%`, background: lead === "home" ? "var(--tone)" : "color-mix(in srgb, var(--tone) 45%, var(--fill))" }} />
                </div>
                <div className="flex h-[7px] overflow-hidden rounded-full bg-fill">
                  <div className="h-full rounded-full" style={{ width: `${ap}%`, background: lead === "away" ? "var(--accent-2)" : "color-mix(in srgb, var(--accent-2) 45%, var(--fill))" }} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
