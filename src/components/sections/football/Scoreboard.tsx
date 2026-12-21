"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarDays, Clock, MapPin, Trophy, UserRound } from "lucide-react";
import { competitionName } from "@/lib/football/leagues";
import type { Match } from "@/lib/football/types";
import { Countdown } from "@/components/ui/Live";
import { Crest } from "./Crest";
import { MATCH_STATUS, isLive, parisLongDay, parisTime, roundLabel } from "./format";

function ScoreDigit({ value, reduce }: { value: number; reduce: boolean | null }) {
  return (
    <span className="relative inline-grid overflow-hidden" style={{ minWidth: "0.65em" }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className="col-start-1 row-start-1 text-center"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: "-0.45em", filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: "0.45em", filter: "blur(4px)" }}
          transition={{ duration: reduce ? 0.15 : 0.42, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Pair({ label, value }: { label: string; value?: { home: number; away: number } }) {
  if (!value) return null;
  return (
    <span className="well num inline-flex items-center gap-1.5 px-2.5 py-1 text-[12.5px] text-fg2">
      <span className="text-fg3">{label}</span>
      <span className="font-semibold">{value.home} – {value.away}</span>
    </span>
  );
}

/**
 * Grand tableau de score d'un match. Toutes les informations affichées viennent du fournisseur ;
 * un champ absent n'est pas affiché. Le score s'anime discrètement quand il change.
 */
export function Scoreboard({ match, href, compact }: { match: Match; href?: string; compact?: boolean }) {
  const reduce = useReducedMotion();
  const status = MATCH_STATUS[match.status];
  const live = isLive(match);
  const crest = compact ? 52 : 84;
  const round = roundLabel(match.competition.round);
  const place = [match.venue, match.city].filter(Boolean).join(", ");

  let center: React.ReactNode;
  if (match.score && match.status !== "scheduled") {
    center = (
      <div className={`num display flex items-center justify-center gap-2 ${compact ? "text-[40px]" : "text-[56px] md:text-[76px]"}`} role="group" aria-label={`Score : ${match.home.name} ${match.score.home}, ${match.away.name} ${match.score.away}`}>
        <span aria-hidden><ScoreDigit value={match.score.home} reduce={reduce} /></span>
        <span aria-hidden className="text-[0.55em] text-fg3">–</span>
        <span aria-hidden><ScoreDigit value={match.score.away} reduce={reduce} /></span>
      </div>
    );
  } else if (match.status === "scheduled") {
    center = (
      <div className="flex flex-col items-center gap-1">
        <span className={`num display ${compact ? "text-[30px]" : "text-[40px] md:text-[52px]"}`}>{parisTime(match.kickoff)}</span>
        <span className="text-[12px] text-fg3">heure de Paris</span>
      </div>
    );
  } else {
    center = <div className="text-[13px] text-fg3">Score non communiqué</div>;
  }

  const body = (
    <div className={compact ? "p-4" : "p-5 md:p-7"}>
      <div className="flex flex-wrap items-center justify-center gap-2 text-[12.5px] text-fg2">
        {match.competition.badge ? (
          // eslint-disable-next-line @next/next/no-img-element -- logo distant fourni par le fournisseur
          <img src={match.competition.badge} alt="" width={18} height={18} className="size-[18px] object-contain" referrerPolicy="no-referrer" loading="lazy" />
        ) : (
          <Trophy size={14} aria-hidden className="text-fg3" />
        )}
        <span className="font-semibold">{competitionName(match.competition.name)}</span>
        {round ? <span className="text-fg3">· {round}</span> : null}
      </div>

      <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 md:gap-6">
        <div className="flex min-w-0 flex-col items-center gap-2 text-center">
          <Crest team={match.home} size={crest} />
          <span className={`title clamp-2 break-words ${compact ? "text-[14px]" : "text-[16px] md:text-[19px]"}`}>{match.home.name}</span>
          <span className="text-[11.5px] text-fg3">Domicile</span>
        </div>
        <div className="flex flex-col items-center gap-2">
          {center}
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[12px] font-semibold" style={{ background: `color-mix(in srgb, ${status.color} 18%, transparent)`, color: `color-mix(in srgb, ${status.color} 80%, var(--fg))` }}>
            {live ? <span className="dot animate-pulse !size-[7px]" style={{ color: status.color }} aria-hidden /> : null}
            {status.label}
            {match.status === "live" && match.minute !== undefined ? <span className="num">· {match.minute}′</span> : null}
          </span>
        </div>
        <div className="flex min-w-0 flex-col items-center gap-2 text-center">
          <Crest team={match.away} size={crest} />
          <span className={`title clamp-2 break-words ${compact ? "text-[14px]" : "text-[16px] md:text-[19px]"}`}>{match.away.name}</span>
          <span className="text-[11.5px] text-fg3">Extérieur</span>
        </div>
      </div>

      {match.halftime || match.extraTime || match.penalties ? (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Pair label="Mi-temps" value={match.halftime} />
          <Pair label="Prolongations" value={match.extraTime} />
          <Pair label="Tirs au but" value={match.penalties} />
        </div>
      ) : null}

      {match.status === "scheduled" ? (
        <div className="mt-4 flex flex-col items-center gap-1">
          <span className="text-[12px] text-fg3">Coup d'envoi dans</span>
          <Countdown to={match.kickoff} done="Coup d'envoi imminent" compact={compact} className={compact ? "text-[15px] font-semibold" : "text-[30px]"} />
        </div>
      ) : null}

      <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12.5px] text-fg2">
        <li className="inline-flex items-center gap-1.5"><CalendarDays size={13} aria-hidden className="text-fg3" /><span className="first-letter:uppercase">{parisLongDay(match.kickoff)}</span></li>
        <li className="inline-flex items-center gap-1.5"><Clock size={13} aria-hidden className="text-fg3" /><span className="num">{parisTime(match.kickoff)}</span><span className="text-fg3">(Paris)</span></li>
        {place ? <li className="inline-flex min-w-0 items-center gap-1.5"><MapPin size={13} aria-hidden className="text-fg3" /><span className="truncate">{place}</span></li> : null}
        {match.referee ? <li className="inline-flex items-center gap-1.5"><UserRound size={13} aria-hidden className="text-fg3" /><span>Arbitre : {match.referee}</span></li> : null}
      </ul>
    </div>
  );

  return (
    <article data-tone="psg" className="glass materialize relative overflow-hidden" aria-label={`${match.home.name} contre ${match.away.name}`}>
      {href ? <Link href={href} className="pressable block">{body}</Link> : body}
    </article>
  );
}
