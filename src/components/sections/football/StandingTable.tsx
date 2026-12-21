import { isPsg, type Standing } from "@/lib/football";
import { Empty } from "@/components/ui/Card";
import { Crest } from "./Crest";
import { RESULT_META, qualificationColor, qualificationLabel } from "./format";

function cell(v?: number): string {
  return v === undefined ? "–" : String(v);
}

function Form({ form }: { form: Array<"W" | "D" | "L"> }) {
  return (
    <span className="inline-flex gap-1" aria-label={`Forme : ${form.map((r) => RESULT_META[r].label).join(", ")}`}>
      {form.map((r, i) => (
        <span key={i} aria-hidden className="num grid size-[18px] place-items-center rounded-full text-[9.5px] font-bold text-white" style={{ background: RESULT_META[r].color }}>{RESULT_META[r].short}</span>
      ))}
    </span>
  );
}

/**
 * Classement complet (ou extrait centré sur le PSG avec `limit`), contenu nu à poser dans une carte.
 * La qualification n'est indiquée que si le fournisseur la précise.
 */
export function StandingTable({ standing, limit }: { standing: Standing; limit?: number }) {
  const sorted = [...standing.rows].sort((a, b) => a.rank - b.rank);
  if (!sorted.length) return <Empty title="Classement non disponible">Aucune ligne fournie pour {standing.competition.name}.</Empty>;
  let rows = sorted;
  if (limit && sorted.length > limit) {
    const at = sorted.findIndex((r) => isPsg(r.team));
    const start = at < 0 ? 0 : Math.min(Math.max(0, at - Math.floor(limit / 2)), sorted.length - limit);
    rows = sorted.slice(start, start + limit);
  }
  const hasForm = rows.some((r) => r.form?.length);
  const legend = [...new Map(sorted.filter((r) => r.description).map((r) => [qualificationLabel(r.description!), qualificationColor(r.description!)])).entries()];

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13.5px]">
          <caption className="sr-only">Classement, {standing.competition.name}, saison {standing.season}</caption>
          <thead>
            <tr className="text-[12px] text-fg3">
              <th scope="col" className="w-10 py-2 pl-4 pr-1 font-medium"><span className="sr-only">Rang</span><span aria-hidden>#</span></th>
              <th scope="col" className="px-2 py-2 font-medium">Équipe</th>
              <th scope="col" className="px-1.5 py-2 text-right font-medium"><abbr title="Matchs joués" className="no-underline">J</abbr></th>
              <th scope="col" className="hidden px-1.5 py-2 text-right font-medium sm:table-cell"><abbr title="Victoires" className="no-underline">V</abbr></th>
              <th scope="col" className="hidden px-1.5 py-2 text-right font-medium sm:table-cell"><abbr title="Nuls" className="no-underline">N</abbr></th>
              <th scope="col" className="hidden px-1.5 py-2 text-right font-medium sm:table-cell"><abbr title="Défaites" className="no-underline">D</abbr></th>
              <th scope="col" className="hidden px-1.5 py-2 text-right font-medium md:table-cell">Buts</th>
              <th scope="col" className="px-1.5 py-2 text-right font-medium"><abbr title="Différence de buts" className="no-underline">Diff</abbr></th>
              <th scope="col" className="py-2 pl-1.5 pr-4 text-right font-medium"><abbr title="Points" className="no-underline">Pts</abbr></th>
              {hasForm ? <th scope="col" className="hidden py-2 pl-2 pr-4 font-medium lg:table-cell">Forme</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const on = isPsg(r.team);
              const q = r.description ? qualificationColor(r.description) : null;
              const diff = r.goalDiff ?? (r.goalsFor !== undefined && r.goalsAgainst !== undefined ? r.goalsFor - r.goalsAgainst : undefined);
              return (
                <tr key={`${r.rank}-${r.team.id}`} className="border-t border-line" aria-current={on ? "true" : undefined} style={on ? { background: "color-mix(in srgb, var(--tone) 14%, transparent)" } : undefined}>
                  <td className="num relative py-2 pl-4 pr-1 text-fg3">
                    {q ? <span aria-hidden className="absolute inset-y-1 left-1 w-[3px] rounded-full" style={{ background: q }} /> : null}
                    {r.rank}
                    {r.description ? <span className="sr-only"> ({qualificationLabel(r.description)})</span> : null}
                  </td>
                  <th scope="row" className={`px-2 py-2 ${on ? "font-bold" : "font-medium"}`}>
                    <span className="flex min-w-0 items-center gap-2"><Crest team={r.team} size={20} /><span className="max-w-[140px] truncate sm:max-w-none">{r.team.name}</span></span>
                  </th>
                  <td className="num px-1.5 py-2 text-right text-fg2">{r.played}</td>
                  <td className="num hidden px-1.5 py-2 text-right text-fg2 sm:table-cell">{cell(r.won)}</td>
                  <td className="num hidden px-1.5 py-2 text-right text-fg2 sm:table-cell">{cell(r.drawn)}</td>
                  <td className="num hidden px-1.5 py-2 text-right text-fg2 sm:table-cell">{cell(r.lost)}</td>
                  <td className="num hidden px-1.5 py-2 text-right text-fg2 md:table-cell">{r.goalsFor !== undefined && r.goalsAgainst !== undefined ? `${r.goalsFor}:${r.goalsAgainst}` : "–"}</td>
                  <td className="num px-1.5 py-2 text-right text-fg2">{diff === undefined ? "–" : diff > 0 ? `+${diff}` : diff}</td>
                  <td className="num py-2 pl-1.5 pr-4 text-right text-[15px] font-bold">{r.points}</td>
                  {hasForm ? <td className="hidden py-2 pl-2 pr-4 lg:table-cell">{r.form?.length ? <Form form={r.form} /> : <span className="text-fg3">–</span>}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {legend.length && !limit ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-4 py-3 text-[12px] text-fg2">
          {legend.map(([label, color]) => (
            <li key={label} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3 w-[3px] rounded-full" style={{ background: color }} />{label}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
