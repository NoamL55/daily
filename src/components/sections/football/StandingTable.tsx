import Link from "next/link";
import { HeartPulse } from "lucide-react";
import { isPsg, type Standing, type StandingRow } from "@/lib/football";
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

/** Adresse de la fiche d'une équipe (identifiant du fournisseur), si elle en a une. */
export function teamHref(team: { id: string }): string | null {
  return /^\d{1,12}$/.test(team.id) ? `/football/equipe/${team.id}` : null;
}

function TeamCell({ r, link, injured, strong }: { r: StandingRow; link: boolean; injured?: number; strong: boolean }) {
  const href = link ? teamHref(r.team) : null;
  const inner = (
    <span className="flex min-w-0 items-center gap-2">
      <Crest team={r.team} size={20} />
      <span className={`min-w-0 max-w-[132px] break-words leading-tight sm:max-w-none ${strong ? "font-bold" : "font-medium"}`}>{r.team.name}</span>
      {injured ? (
        <span className="num inline-flex flex-none items-center gap-0.5 rounded-full px-1.5 py-px text-[10.5px] font-semibold" style={{ background: "color-mix(in srgb, var(--bad) 16%, transparent)", color: "color-mix(in srgb, var(--bad) 85%, var(--fg))" }} title={`${injured} blessé${injured > 1 ? "s" : ""} ou incertain${injured > 1 ? "s" : ""} publiés dans le briefing`}>
          <HeartPulse size={10} aria-hidden />{injured}<span className="sr-only"> blessés ou incertains</span>
        </span>
      ) : null}
    </span>
  );
  return href ? <Link href={href} className="pressable hover-fill -mx-1 block rounded-md px-1 py-0.5" aria-label={`Fiche de ${r.team.name}`}>{inner}</Link> : inner;
}

/**
 * Classement complet (ou extrait centré sur le PSG avec `limit`), contenu nu à poser dans une carte.
 * `full` : toutes les colonnes, même sur téléphone, avec défilement horizontal et colonne de
 * l'équipe fixe. La qualification n'est indiquée que si le fournisseur la précise.
 */
export function StandingTable({ standing, limit, full, linkTeams, injured }: { standing: Standing; limit?: number; full?: boolean; linkTeams?: boolean; /** Blessés ou incertains publiés, par identifiant d'équipe. */ injured?: Record<string, number> }) {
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
  // Mode complet : colonnes toujours visibles ; sinon, colonnes secondaires masquées sur petit écran.
  const sm = full ? "" : "hidden sm:table-cell";
  const md = full ? "" : "hidden md:table-cell";
  const lg = full ? "" : "hidden lg:table-cell";
  // Colonnes fixes opaques : le verre de la carte est imité pour que les chiffres défilent dessous sans se superposer.
  const stickyBg = full ? { "--sticky-bg": "rgb(var(--glass-rgb) / 0.96)" } as React.CSSProperties : undefined;

  return (
    <div>
      <div className={full ? "scroll-x overscroll-x-contain" : "overflow-x-auto"} tabIndex={full ? 0 : undefined} aria-label={full ? `Classement ${standing.competition.name}, défilable horizontalement` : undefined}>
        <table className={`w-full border-collapse text-left text-[13.5px] ${full ? "min-w-[620px]" : ""}`}>
          <caption className="sr-only">Classement, {standing.competition.name}, saison {standing.season}</caption>
          <thead>
            <tr className="text-[12px] text-fg3">
              <th scope="col" className={`w-10 py-2 pl-4 pr-1 font-medium ${full ? "phone-sticky max-md:left-0 z-[2]" : ""}`} style={stickyBg}><span className="sr-only">Rang</span><span aria-hidden>#</span></th>
              <th scope="col" className={`px-2 py-2 font-medium ${full ? "phone-sticky max-md:left-10 z-[2]" : ""}`} style={stickyBg}>Équipe</th>
              <th scope="col" className="px-1.5 py-2 text-right font-medium"><abbr title="Matchs joués" className="no-underline">J</abbr></th>
              <th scope="col" className={`${sm} px-1.5 py-2 text-right font-medium`}><abbr title={full ? "Gagnés" : "Victoires"} className="no-underline">{full ? "G" : "V"}</abbr></th>
              <th scope="col" className={`${sm} px-1.5 py-2 text-right font-medium`}><abbr title="Nuls" className="no-underline">N</abbr></th>
              <th scope="col" className={`${sm} px-1.5 py-2 text-right font-medium`}><abbr title={full ? "Perdus" : "Défaites"} className="no-underline">{full ? "P" : "D"}</abbr></th>
              {full ? (
                <>
                  <th scope="col" className="px-1.5 py-2 text-right font-medium"><abbr title="Buts pour" className="no-underline">BP</abbr></th>
                  <th scope="col" className="px-1.5 py-2 text-right font-medium"><abbr title="Buts contre" className="no-underline">BC</abbr></th>
                </>
              ) : (
                <th scope="col" className={`${md} px-1.5 py-2 text-right font-medium`}>Buts</th>
              )}
              <th scope="col" className="px-1.5 py-2 text-right font-medium"><abbr title="Différence de buts" className="no-underline">Diff</abbr></th>
              <th scope="col" className="py-2 pl-1.5 pr-4 text-right font-medium"><abbr title="Points" className="no-underline">Pts</abbr></th>
              {hasForm ? <th scope="col" className={`${lg} py-2 pl-2 pr-4 font-medium`}>Forme</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const on = isPsg(r.team);
              const q = r.description ? qualificationColor(r.description) : null;
              const diff = r.goalDiff ?? (r.goalsFor !== undefined && r.goalsAgainst !== undefined ? r.goalsFor - r.goalsAgainst : undefined);
              const rowBg = on ? { background: "color-mix(in srgb, var(--tone) 14%, transparent)" } : undefined;
              const cellBg = full && on ? { "--sticky-bg": "color-mix(in srgb, var(--tone) 14%, rgb(var(--glass-rgb)))" } as React.CSSProperties : stickyBg;
              return (
                <tr key={`${r.rank}-${r.team.id}`} className="border-t border-line" aria-current={on ? "true" : undefined} style={rowBg}>
                  <td className={`num py-2 pl-4 pr-1 text-fg3 ${full ? "phone-sticky max-md:left-0 z-[1]" : "relative"}`} style={cellBg}>
                    {q ? <span aria-hidden className="absolute inset-y-1 left-1 w-[3px] rounded-full" style={{ background: q }} /> : null}
                    {r.rank}
                    {r.description ? <span className="sr-only"> ({qualificationLabel(r.description)})</span> : null}
                  </td>
                  <th scope="row" className={`px-2 py-2 font-normal ${full ? "phone-sticky max-md:left-10 z-[1]" : ""}`} style={cellBg}>
                    <TeamCell r={r} link={Boolean(linkTeams)} injured={injured?.[r.team.id]} strong={on} />
                  </th>
                  <td className="num px-1.5 py-2 text-right text-fg2">{r.played}</td>
                  <td className={`num ${sm} px-1.5 py-2 text-right text-fg2`}>{cell(r.won)}</td>
                  <td className={`num ${sm} px-1.5 py-2 text-right text-fg2`}>{cell(r.drawn)}</td>
                  <td className={`num ${sm} px-1.5 py-2 text-right text-fg2`}>{cell(r.lost)}</td>
                  {full ? (
                    <>
                      <td className="num px-1.5 py-2 text-right text-fg2">{cell(r.goalsFor)}</td>
                      <td className="num px-1.5 py-2 text-right text-fg2">{cell(r.goalsAgainst)}</td>
                    </>
                  ) : (
                    <td className={`num ${md} px-1.5 py-2 text-right text-fg2`}>{r.goalsFor !== undefined && r.goalsAgainst !== undefined ? `${r.goalsFor}:${r.goalsAgainst}` : "–"}</td>
                  )}
                  <td className="num px-1.5 py-2 text-right text-fg2">{diff === undefined ? "–" : diff > 0 ? `+${diff}` : diff}</td>
                  <td className="num py-2 pl-1.5 pr-4 text-right text-[15px] font-bold">{r.points}</td>
                  {hasForm ? <td className={`${lg} py-2 pl-2 pr-4`}>{r.form?.length ? <Form form={r.form} /> : <span className="text-fg3">–</span>}</td> : null}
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
