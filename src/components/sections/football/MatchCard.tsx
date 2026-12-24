import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { competitionName } from "@/lib/football/leagues";
import type { Match } from "@/lib/football/types";
import { Crest } from "./Crest";
import { MATCH_STATUS, RESULT_META, isLive, parisShortDay, parisTime, roundLabel, type PsgResult } from "./format";

function TeamLine({ team, score, strong }: { team: Match["home"]; score?: number; strong?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Crest team={team} size={26} />
      <span className={`min-w-0 flex-1 break-words text-[14.5px] ${strong ? "font-bold" : "font-medium"}`}>{team.name}</span>
      {score !== undefined ? <span className={`num text-[17px] ${strong ? "font-bold" : "font-semibold text-fg2"}`}>{score}</span> : null}
    </div>
  );
}

/**
 * Carte compacte d'un match, cliquable vers son Match Center. Un match connu seulement par le
 * briefing n'a pas de Match Center : la carte n'est alors pas cliquable et indique sa source.
 */
export function MatchCard({ match, result, index, note, inset, tone = "psg" }: { match: Match; result?: PsgResult | null; index?: number; note?: string; /** Posée dans une autre carte : surface simple au lieu du verre. */ inset?: boolean; /** Couleur de la rubrique qui affiche la carte. */ tone?: string }) {
  const surface = inset ? "well" : "glass materialize";
  const status = MATCH_STATUS[match.status];
  const live = isLive(match);
  const s = match.score && match.status !== "scheduled" ? match.score : undefined;
  const round = roundLabel(match.competition.round);
  const linked = match.provider !== "briefing";
  const label = `${match.home.name} contre ${match.away.name}, ${parisShortDay(match.kickoff)}${s ? `, score ${s.home} à ${s.away}` : ""}`;
  const body = (
    <>
      <div className="flex items-center gap-2 text-[12px] text-fg3">
        <span className="min-w-0 flex-1 break-words">{competitionName(match.competition.name)}{round ? ` · ${round}` : ""}</span>
        {result ? (
          <span className="num grid size-[22px] flex-none place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: RESULT_META[result].color }} title={RESULT_META[result].label}>{RESULT_META[result].short}</span>
        ) : null}
        <span className="inline-flex flex-none items-center gap-1 font-semibold" style={{ color: `color-mix(in srgb, ${status.color} 85%, var(--fg))` }}>
          {live ? <span className="dot animate-pulse !size-[6px]" style={{ color: status.color }} aria-hidden /> : null}
          {status.label}{match.status === "live" && match.minute !== undefined ? ` ${match.minute}′` : ""}
        </span>
      </div>
      <div className="space-y-2">
        <TeamLine team={match.home} score={s?.home} strong={s ? s.home > s.away || (match.penalties?.home ?? 0) > (match.penalties?.away ?? 0) : false} />
        <TeamLine team={match.away} score={s?.away} strong={s ? s.away > s.home || (match.penalties?.away ?? 0) > (match.penalties?.home ?? 0) : false} />
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[12.5px] text-fg2">
        <span className="min-w-0 break-words first-letter:uppercase">{parisShortDay(match.kickoff)} · {match.timeUnknown ? "heure à confirmer" : <span className="num">{parisTime(match.kickoff)}</span>}{match.venue ? ` · ${match.venue}` : ""}</span>
        {linked ? <ChevronRight size={15} className="flex-none text-fg3 transition-transform group-hover:translate-x-0.5" aria-hidden /> : null}
      </div>
      {match.penalties ? <p className="num -mt-1.5 text-[12.5px] text-fg2">Tirs au but : {match.penalties.home} à {match.penalties.away}</p> : null}
      {note ? <p className="-mt-1.5 min-w-0 break-words text-[11.5px] text-fg3">{note}</p> : null}
    </>
  );
  const style = index !== undefined ? ({ "--i": index } as React.CSSProperties) : undefined;
  if (!linked) {
    return <article data-tone={tone} className={`${surface} flex min-w-0 flex-col gap-3 p-4`} style={style} aria-label={label}>{body}</article>;
  }
  return (
    <Link href={`/psg/match/${match.id}`} data-tone={tone} className={`${inset ? "well" : "glass lift materialize"} pressable group flex min-w-0 flex-col gap-3 p-4`} style={style} aria-label={`${label}. Ouvrir le Match Center`}>
      {body}
    </Link>
  );
}
