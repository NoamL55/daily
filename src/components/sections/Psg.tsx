import { CalendarDays, ExternalLink, History, MapPin, Tv } from "lucide-react";
import { Chip, Empty } from "@/components/ui/Card";
import { Countdown } from "@/components/ui/Live";
import { ConfirmationBadge, FreshnessChip, SourceLink } from "@/components/ui/Meta";
import { Photo } from "@/components/ui/Photo";
import { anchorId } from "@/lib/links";
import type { ImageRef, Injury, Match, Player, Standing } from "@/lib/schema/briefing";
import { TZ, formatTime } from "@/lib/time";

/* Toutes les données affichées ici viennent de `briefing.psg` : rien n'est inventé ni complété. */

type Team = { name: string; short?: string; logo?: ImageRef };
type FormResult = "W" | "D" | "L";

/** Bleu marine de l'identité du club, associé au rouge de la rubrique (--tone). */
const NAVY = "#1d3f94";

const dayFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const shortDayFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });

function matchDay(iso: string, short?: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (short ? shortDayFmt : dayFmt).format(d);
}

/** Reconnaît le Paris Saint-Germain sans le confondre avec un autre club parisien. */
export function isPsgTeam(name: string): boolean {
  const n = name.trim().toLowerCase();
  return n === "paris" || /\bpsg\b|paris[\s-]*(saint|st|sg)\b/.test(n);
}

function initials(name: string, short?: string): string {
  if (short?.trim()) return short.trim().toUpperCase();
  return name.replace(/[^\p{L}]/gu, "").slice(0, 3).toUpperCase();
}

function Initials({ label, size, round = true }: { label: string; size: number; round?: boolean }) {
  return (
    <span
      aria-hidden
      className={`num grid flex-none place-items-center font-bold ${round ? "rounded-full" : "rounded-[var(--radius-xs)]"}`}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.3)), letterSpacing: "-0.02em", background: `linear-gradient(140deg, color-mix(in srgb, ${NAVY} 42%, var(--fill)), color-mix(in srgb, var(--tone) 22%, var(--fill)))`, boxShadow: "inset 0 0 0 1px var(--line)" }}
    >
      {label}
    </span>
  );
}

/** Écusson fourni par le briefing, sinon une pastille avec les initiales. Aucun logo n'est dessiné ni embarqué. */
export function TeamBadge({ team, size = 44 }: { team: Team; size?: number }) {
  if (!team.logo) return <Initials label={initials(team.name, team.short)} size={size} />;
  return (
    <span className="relative inline-block flex-none" style={{ width: size, height: size }}>
      <Photo image={team.logo} fit="contain" credit={false} className="!absolute inset-0 size-full !bg-transparent" fallbackLabel={team.name} />
    </span>
  );
}

function Avatar({ photo, name, size }: { photo?: ImageRef; name: string; size: number }) {
  if (!photo) return <Initials label={initials(name)} size={size} round={false} />;
  return (
    <span className="relative inline-block flex-none overflow-hidden rounded-[var(--radius-xs)]" style={{ width: size, height: size }}>
      <Photo image={photo} credit={false} className="!absolute inset-0 size-full" fallbackLabel={name} />
    </span>
  );
}

function Credit({ image }: { image?: ImageRef }) {
  if (!image?.credit) return null;
  return <p className="min-w-0 break-words text-[11px] text-fg3">Photo : {image.credit}{image.license ? ` · ${image.license}` : ""}</p>;
}

/* ------------------------------------------------------------------ Matchs */

const MATCH_STATUS: Record<Match["status"], { label: string; color: string }> = {
  scheduled: { label: "À venir", color: "var(--info)" },
  live: { label: "En direct", color: "var(--bad)" },
  finished: { label: "Terminé", color: "var(--fg-3)" },
  postponed: { label: "Reporté", color: "var(--warn)" },
};

function minuteLabel(minute: string): string {
  const m = minute.trim();
  return /['′]$/.test(m) ? m : `${m}′`;
}

function TeamSide({ team, size, compact }: { team: Team; size: number; compact?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <TeamBadge team={team} size={size} />
      <span className={`title break-words ${compact ? "text-[13.5px]" : "text-[15px] md:text-[17px]"}`}>{team.name}</span>
    </div>
  );
}

function Scorers({ match, side }: { match: Match; side: "home" | "away" }) {
  const list = (match.scorers ?? []).filter((s) => s.team === side);
  return (
    <ul className={`min-w-0 space-y-0.5 text-[13px] text-fg2 ${side === "away" ? "text-right" : ""}`}>
      {list.map((s, i) => (
        <li key={`${s.player}-${s.minute}-${i}`} className="min-w-0 break-words">{s.player} <span className="num text-fg3">{minuteLabel(s.minute)}</span></li>
      ))}
    </ul>
  );
}

/**
 * Tableau d'affichage d'un match. Version complète : carte de verre autonome.
 * Version `compact` : bloc `.well` à poser dans une carte existante (accueil).
 */
export function MatchCard({ match, compact }: { match: Match; compact?: boolean }) {
  const status = MATCH_STATUS[match.status];
  const played = match.status === "finished" || match.status === "live";
  const hasScorers = Boolean(match.scorers?.length);
  const badge = compact ? 42 : 68;

  let center: React.ReactNode;
  if (played && match.score) {
    center = (
      <div className={`num display flex items-center justify-center gap-2 ${compact ? "text-[34px]" : "text-[52px] md:text-[68px]"}`} aria-label={`${match.home.name} ${match.score.home}, ${match.away.name} ${match.score.away}`}>
        <span aria-hidden>{match.score.home}</span>
        <span aria-hidden className="text-[0.6em] text-fg3">–</span>
        <span aria-hidden>{match.score.away}</span>
      </div>
    );
  } else if (played) {
    center = <div className="text-[13px] text-fg3">Score non communiqué</div>;
  } else if (match.status === "postponed") {
    center = (
      <div>
        <div className={`title ${compact ? "text-[16px]" : "text-[22px]"}`} style={{ color: "var(--warn)" }}>Reporté</div>
        <div className="mt-0.5 text-[12.5px] text-fg3">Prévu le {matchDay(match.kickoff, true)}</div>
      </div>
    );
  } else {
    center = (
      <div>
        <div className={`num display ${compact ? "text-[28px]" : "text-[40px] md:text-[52px]"}`}>{formatTime(match.kickoff)}</div>
        <div className="mt-1 text-[12.5px] text-fg2">{matchDay(match.kickoff, compact)}</div>
        <div className="mt-0.5 text-[11.5px] text-fg3">Heure de Paris</div>
      </div>
    );
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 text-[13px]">
        <span className="font-semibold">{match.competition}</span>
        {match.round ? <span className="text-fg3"> · {match.round}</span> : null}
      </div>
      <Chip color={status.color}>
        {match.status === "live" ? <span className="dot pulse-dot !size-[7px]" aria-hidden /> : null}
        {status.label}
      </Chip>
    </div>
  );

  const board = (
    <div className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-center ${compact ? "mt-3" : "mt-5 md:gap-6"}`}>
      <TeamSide team={match.home} size={badge} compact={compact} />
      <div className="min-w-[92px]">{center}</div>
      <TeamSide team={match.away} size={badge} compact={compact} />
    </div>
  );

  const countdown = match.status === "scheduled" ? (
    <div className={`flex items-center justify-center gap-2 ${compact ? "mt-2.5 text-[13px]" : "mt-5"}`}>
      <span className="text-[12.5px] text-fg3">Coup d&apos;envoi dans</span>
      <Countdown to={match.kickoff} done="C'est l'heure du match" compact={compact} className={compact ? "font-semibold" : "text-[26px] md:text-[30px]"} />
    </div>
  ) : null;

  if (compact) {
    return (
      <div data-tone="psg" className="well p-3.5">
        {header}
        {board}
        {countdown}
        {hasScorers ? (
          <p className="mt-2.5 text-center text-[12.5px] text-fg2">
            <span className="text-fg3">Buteurs : </span>
            {(match.scorers ?? []).map((s) => `${s.player} ${minuteLabel(s.minute)}`).join(", ")}
          </p>
        ) : null}
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12px] text-fg3">
          {played || match.status === "postponed" ? <span className="inline-flex items-center gap-1"><CalendarDays size={12} aria-hidden />{matchDay(match.kickoff, true)}</span> : null}
          {match.venue ? <span className="inline-flex min-w-0 items-center gap-1"><MapPin size={12} className="flex-none" aria-hidden /><span className="min-w-0 break-words">{match.venue}</span></span> : null}
          {match.broadcast ? <span className="inline-flex min-w-0 items-center gap-1"><Tv size={12} className="flex-none" aria-hidden /><span className="min-w-0 break-words">{match.broadcast}</span></span> : null}
        </div>
      </div>
    );
  }

  return (
    <article data-tone="psg" className="glass materialize relative flex flex-col overflow-hidden p-5 md:p-6">
      <div aria-hidden className="absolute inset-0 -z-10" style={{ background: `linear-gradient(125deg, color-mix(in srgb, ${NAVY} 34%, transparent) 0%, transparent 46%, color-mix(in srgb, var(--tone) 20%, transparent) 100%)` }} />
      {header}
      {board}
      {countdown}
      {hasScorers ? (
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-3">
          <Scorers match={match} side="home" />
          <Scorers match={match} side="away" />
        </div>
      ) : null}
      <dl className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-fg2">
        {played || match.status === "postponed" ? (
          <div className="inline-flex items-center gap-1.5"><dt className="sr-only">Date</dt><CalendarDays size={14} className="text-fg3" aria-hidden /><dd>{matchDay(match.kickoff)}, {formatTime(match.kickoff)}</dd></div>
        ) : null}
        {match.venue ? <div className="inline-flex min-w-0 items-center gap-1.5"><dt className="sr-only">Stade</dt><MapPin size={14} className="flex-none text-fg3" aria-hidden /><dd className="min-w-0 break-words">{match.venue}</dd></div> : null}
        {match.broadcast ? <div className="inline-flex min-w-0 items-center gap-1.5"><dt className="sr-only">Diffuseur</dt><Tv size={14} className="flex-none text-fg3" aria-hidden /><dd className="min-w-0 break-words">{match.broadcast}</dd></div> : null}
      </dl>
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
        <span className="text-[12.5px] text-fg3">Source</span>
        <SourceLink source={match.source} />
        {(match.links ?? []).map((l) => (
          <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="pressable hover-fill inline-flex max-w-full items-center gap-1.5 rounded-full bg-fill px-2.5 py-1 text-[12.5px] text-fg2">
            <span className="min-w-0 break-words">{l.label}</span><ExternalLink size={12} className="flex-none" aria-hidden />
          </a>
        ))}
      </div>
    </article>
  );
}

const FORM: Record<FormResult, { letter: string; label: string; color: string }> = {
  W: { letter: "V", label: "victoire", color: "var(--ok)" },
  D: { letter: "N", label: "nul", color: "var(--fg-3)" },
  L: { letter: "D", label: "défaite", color: "var(--bad)" },
};

/** Forme récente, du plus ancien au plus récent : V vert, N gris, D rouge. */
export function FormDots({ form, size = 22 }: { form: FormResult[]; size?: number }) {
  if (!form.length) return <span className="text-[12.5px] text-fg3">Forme non communiquée</span>;
  return (
    <span className="inline-flex items-center gap-1" role="img" aria-label={`Forme récente : ${form.map((f) => FORM[f].label).join(", ")}`}>
      {form.map((f, i) => (
        <span key={i} aria-hidden className="grid flex-none place-items-center rounded-full font-bold" style={{ width: size, height: size, fontSize: Math.round(size * 0.5), color: "#fff", background: f === "D" ? "color-mix(in srgb, var(--fg) 42%, transparent)" : FORM[f].color }}>
          {FORM[f].letter}
        </span>
      ))}
    </span>
  );
}

/* -------------------------------------------------------------- Classement */

function cell(value: number | undefined): string {
  return value === undefined ? "–" : String(value);
}

/**
 * Classement d'une compétition (contenu nu, à poser dans une carte).
 * `limit` : n'affiche qu'un extrait centré sur l'équipe mise en avant.
 */
export function StandingsTable({ standing, highlight = "Paris Saint-Germain", limit }: { standing: Standing; highlight?: string; limit?: number }) {
  const wanted = highlight.trim().toLowerCase();
  const isHighlighted = (team: string) => team.trim().toLowerCase().includes(wanted) || (isPsgTeam(highlight) && isPsgTeam(team));
  const sorted = [...standing.rows].sort((a, b) => a.rank - b.rank);
  let rows = sorted;
  if (limit && sorted.length > limit) {
    const at = sorted.findIndex((r) => isHighlighted(r.team));
    const start = at < 0 ? 0 : Math.min(Math.max(0, at - Math.floor(limit / 2)), sorted.length - limit);
    rows = sorted.slice(start, start + limit);
  }

  if (!sorted.length) return <Empty title="Classement non disponible">Aucune ligne n&apos;a été fournie pour {standing.competition}.</Empty>;

  const hasForm = rows.some((r) => r.form?.length);
  return (
    <div data-tone="psg">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13.5px]">
          <caption className="sr-only">Classement, {standing.competition}</caption>
          <thead>
            <tr className="text-[12px] text-fg3">
              <th scope="col" className="w-9 py-2 pl-4 pr-1 font-medium"><span className="sr-only">Rang</span><span aria-hidden>#</span></th>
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
              const on = isHighlighted(r.team);
              const diff = r.goalsFor !== undefined && r.goalsAgainst !== undefined ? r.goalsFor - r.goalsAgainst : undefined;
              return (
                <tr key={`${r.rank}-${r.team}`} className="border-t border-line" aria-current={on ? "true" : undefined} style={on ? { background: "color-mix(in srgb, var(--tone) 14%, transparent)", boxShadow: "inset 3px 0 0 var(--tone)" } : undefined}>
                  <td className="num py-2 pl-4 pr-1 text-fg3">{r.rank}</td>
                  <th scope="row" className={`max-w-[150px] min-w-0 break-words px-2 py-2 sm:max-w-none ${on ? "font-bold" : "font-medium"}`}>{r.team}</th>
                  <td className="num px-1.5 py-2 text-right text-fg2">{r.played}</td>
                  <td className="num hidden px-1.5 py-2 text-right text-fg2 sm:table-cell">{cell(r.won)}</td>
                  <td className="num hidden px-1.5 py-2 text-right text-fg2 sm:table-cell">{cell(r.drawn)}</td>
                  <td className="num hidden px-1.5 py-2 text-right text-fg2 sm:table-cell">{cell(r.lost)}</td>
                  <td className="num hidden px-1.5 py-2 text-right text-fg2 md:table-cell">{r.goalsFor !== undefined && r.goalsAgainst !== undefined ? `${r.goalsFor}:${r.goalsAgainst}` : "–"}</td>
                  <td className="num px-1.5 py-2 text-right text-fg2">{diff === undefined ? "–" : diff > 0 ? `+${diff}` : diff}</td>
                  <td className="num py-2 pl-1.5 pr-4 text-right text-[15px] font-bold">{r.points}</td>
                  {hasForm ? <td className="hidden py-2 pl-2 pr-4 lg:table-cell">{r.form?.length ? <FormDots form={r.form} size={18} /> : <span className="text-fg3">–</span>}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5"><span className="text-[12.5px] text-fg3">Source</span><SourceLink source={standing.source} /></span>
        <FreshnessChip checkedAt={standing.checkedAt} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------ Statistiques match */

function statValue(value: number, unit?: string): string {
  const text = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value);
  return unit ? `${text}${unit === "%" ? " %" : ` ${unit}`}` : text;
}

/** Comparaison des deux équipes, barres opposées (contenu nu, à poser dans une carte). */
export function MatchStats({ match }: { match: Match }) {
  const stats = match.stats ?? [];
  if (!stats.length) return <Empty title="Statistiques non disponibles">Aucune statistique n&apos;a été fournie pour ce match.</Empty>;
  const psgAway = !isPsgTeam(match.home.name) && isPsgTeam(match.away.name);
  const homeColor = psgAway ? `color-mix(in srgb, ${NAVY} 70%, var(--fg-3))` : "var(--tone)";
  const awayColor = psgAway ? "var(--tone)" : `color-mix(in srgb, ${NAVY} 70%, var(--fg-3))`;
  return (
    <div data-tone="psg">
      <div className="mb-3 flex items-center justify-between gap-3 text-[13px] font-semibold">
        <span className="flex min-w-0 items-center gap-2"><TeamBadge team={match.home} size={24} /><span className="min-w-0 break-words">{match.home.name}</span></span>
        <span className="flex min-w-0 items-center justify-end gap-2"><span className="min-w-0 break-words">{match.away.name}</span><TeamBadge team={match.away} size={24} /></span>
      </div>
      <ul className="space-y-3">
        {stats.map((s, i) => {
          const total = Math.abs(s.home) + Math.abs(s.away);
          const homePct = total > 0 ? (Math.abs(s.home) / total) * 100 : 0;
          const awayPct = total > 0 ? (Math.abs(s.away) / total) * 100 : 0;
          return (
            <li key={`${s.label}-${i}`}>
              <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                <span className={`num ${s.home > s.away ? "font-bold" : "text-fg2"}`}>{statValue(s.home, s.unit)}</span>
                <span className="min-w-0 break-words text-[12.5px] text-fg3">{s.label}</span>
                <span className={`num ${s.away > s.home ? "font-bold" : "text-fg2"}`}>{statValue(s.away, s.unit)}</span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-1" aria-hidden>
                <div className="flex h-[7px] justify-end overflow-hidden rounded-full bg-fill2"><div className="h-full rounded-full" style={{ width: `${homePct}%`, background: homeColor }} /></div>
                <div className="flex h-[7px] overflow-hidden rounded-full bg-fill2"><div className="h-full rounded-full" style={{ width: `${awayPct}%`, background: awayColor }} /></div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------- Composition */

function clampPct(value: number): number {
  return Math.min(93, Math.max(7, value));
}

/**
 * Terrain vertical. Chaque joueur est placé par ses coordonnées x, y en pourcentage
 * (origine en haut à gauche), telles que fournies par le briefing.
 */
export function Pitch({ lineup }: { lineup?: Match["lineup"] }) {
  if (!lineup || !lineup.players.length) return <Empty title="Composition non disponible">Aucune composition n&apos;a été fournie pour ce match.</Empty>;
  return (
    <figure data-tone="psg">
      <figcaption className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          {lineup.confirmed ? <Chip color="var(--ok)">Composition officielle</Chip> : <Chip color="var(--warn)">Composition probable</Chip>}
          {lineup.formation ? <span className="num text-[13px] font-semibold">{lineup.formation}</span> : null}
        </span>
        {lineup.players.length < 11 ? <span className="text-[12px] text-fg3">{lineup.players.length} joueurs renseignés sur 11</span> : null}
      </figcaption>
      <div className="relative mx-auto aspect-[68/96] w-full max-w-[420px] overflow-hidden rounded-[var(--radius-sm)]" style={{ background: "repeating-linear-gradient(180deg, #17613f 0 12.5%, #14563a 12.5% 25%)", boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 0.14)" }}>
        <svg viewBox="0 0 68 96" className="absolute inset-0 size-full" fill="none" stroke="rgb(255 255 255 / 0.42)" strokeWidth="0.35" aria-hidden>
          <rect x="2" y="2" width="64" height="92" />
          <line x1="2" y1="48" x2="66" y2="48" />
          <circle cx="34" cy="48" r="8" />
          <circle cx="34" cy="48" r="0.5" fill="rgb(255 255 255 / 0.42)" />
          <rect x="16" y="2" width="36" height="14" />
          <rect x="25" y="2" width="18" height="5" />
          <path d="M27.5 16 A8 8 0 0 0 40.5 16" />
          <rect x="16" y="80" width="36" height="14" />
          <rect x="25" y="89" width="18" height="5" />
          <path d="M27.5 80 A8 8 0 0 1 40.5 80" />
        </svg>
        <ul className="absolute inset-0">
          {lineup.players.map((p, i) => (
            <li key={`${p.name}-${i}`} className="absolute flex w-[76px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5" style={{ left: `${clampPct(p.x)}%`, top: `${clampPct(p.y)}%` }}>
              <span className="num grid size-[30px] place-items-center rounded-full text-[12.5px] font-bold text-white" style={{ background: `linear-gradient(140deg, ${NAVY}, #0c1f52)`, boxShadow: "0 0 0 2px var(--tone), 0 3px 8px rgb(0 0 0 / 0.4)" }} aria-hidden={p.number === undefined}>
                {p.number ?? initials(p.name).slice(0, 1)}
              </span>
              <span className="max-w-full min-w-0 break-words rounded-full bg-black/45 px-1.5 py-[1px] text-[10.5px] font-semibold leading-tight text-white">{p.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

/* ----------------------------------------------------------------- Joueurs */

export function PlayerCard({ player }: { player: Player }) {
  return (
    <article data-tone="psg" className="glass materialize flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3.5">
        <Avatar photo={player.photo} name={player.name} size={76} />
        <div className="min-w-0 flex-1">
          <h3 className="title min-w-0 break-words text-[17px]">{player.name}</h3>
          <p className="min-w-0 break-words text-[13px] text-fg2">{player.position ?? "Poste non précisé"}</p>
        </div>
        {player.number !== undefined ? <span className="num display flex-none text-[38px]" style={{ color: "color-mix(in srgb, var(--tone) 70%, var(--fg))" }} aria-label={`Numéro ${player.number}`}>{player.number}</span> : null}
      </div>
      {player.stats.length ? (
        <dl className="grid grid-cols-3 gap-2">
          {player.stats.map((s, i) => (
            <div key={`${s.label}-${i}`} className="well min-w-0 px-2.5 py-2">
              <dt className="min-w-0 break-words text-[11.5px] text-fg3" title={s.label}>{s.label}</dt>
              <dd className="num min-w-0 break-words text-[17px] font-semibold tracking-tight">{s.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="well px-3 py-2.5 text-[13px] text-fg3">Aucune statistique fournie pour ce joueur.</p>
      )}
      {player.source || player.photo?.credit ? (
        <div className="mt-auto flex min-w-0 flex-wrap items-center justify-between gap-2">
          {player.source ? <SourceLink source={player.source} /> : <span />}
          <Credit image={player.photo} />
        </div>
      ) : null}
    </article>
  );
}

/* -------------------------------------------------------------- Infirmerie */

export const INJURY_STATUS: Record<Injury["status"], { label: string; color: string }> = {
  out: { label: "Indisponible", color: "var(--bad)" },
  doubtful: { label: "Incertain", color: "#f08a24" },
  recovering: { label: "Reprise progressive", color: "var(--info)" },
  available: { label: "Disponible", color: "var(--ok)" },
  unknown: { label: "Information insuffisante", color: "var(--fg-3)" },
};

/** Motif de l'absence. Une mise au repos, une suspension ou une maladie ne sont jamais présentées comme une blessure. */
const INJURY_KIND: Record<Injury["kind"], { label: string; detail: string; unknown: string | null }> = {
  injury: { label: "Blessure", detail: "Blessure", unknown: "Nature de la blessure non précisée" },
  rest: { label: "Mise au repos", detail: "Précision", unknown: null },
  illness: { label: "Maladie", detail: "Précision", unknown: null },
  suspension: { label: "Suspension", detail: "Motif", unknown: null },
  other: { label: "Autre motif", detail: "Précision", unknown: null },
};

function StatusChip({ status }: { status: Injury["status"] }) {
  const s = INJURY_STATUS[status];
  return <Chip color={s.color}><span className="dot !size-[7px]" style={{ color: s.color }} aria-hidden />{s.label}</Chip>;
}

/**
 * Fiche d'un joueur de l'infirmerie. Version complète : carte de verre autonome avec historique.
 * Version `compact` : bloc `.well` à poser dans une carte existante.
 */
export function InjuryCard({ injury, compact }: { injury: Injury; compact?: boolean }) {
  const status = INJURY_STATUS[injury.status];
  const kind = INJURY_KIND[injury.kind];
  const detail = injury.injury?.trim() || kind.unknown;

  if (compact) {
    return (
      <div data-tone="psg" className="well flex gap-3 p-3" style={{ boxShadow: `inset 3px 0 0 ${status.color}, inset 0 0 0 1px var(--line)` }}>
        <Avatar photo={injury.photo} name={injury.player} size={46} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="title min-w-0 break-words text-[14.5px]">{injury.player}</span>
            <StatusChip status={injury.status} />
          </div>
          <p className="mt-0.5 min-w-0 break-words text-[12.5px] text-fg2">{kind.label}{injury.injury?.trim() ? ` · ${injury.injury.trim()}` : ""}{injury.since ? ` · depuis ${injury.since}` : ""}</p>
          <p className="mt-1 text-[12.5px] text-fg3">{injury.lastUpdate}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <ConfirmationBadge value={injury.confirmation} />
            {injury.expectedReturn ? <span className="text-[12px] text-fg2">Retour estimé : {injury.expectedReturn}</span> : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <article id={anchorId.injury(injury.id)} data-tone="psg" className="glass materialize flex scroll-mt-28 flex-col gap-3 overflow-hidden p-4" style={{ "--tone": status.color } as React.CSSProperties}>
      <div aria-hidden className="absolute inset-y-0 left-0 w-[4px]" style={{ background: status.color }} />
      <div className="flex items-center gap-3.5">
        <Avatar photo={injury.photo} name={injury.player} size={68} />
        <div className="min-w-0 flex-1">
          <h3 className="title min-w-0 break-words text-[17px]">{injury.player}</h3>
          <p className="min-w-0 break-words text-[13px] text-fg2">{injury.position ?? "Poste non précisé"}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusChip status={injury.status} />
        <Chip color="var(--fg-3)">{kind.label}</Chip>
        <ConfirmationBadge value={injury.confirmation} />
      </div>
      <dl className="grid gap-2 text-[13.5px] sm:grid-cols-2">
        {detail ? <div className="well min-w-0 px-3 py-2"><dt className="text-[11.5px] text-fg3">{kind.detail}</dt><dd className="break-words">{detail}</dd></div> : null}
        {injury.since ? <div className="well min-w-0 px-3 py-2"><dt className="text-[11.5px] text-fg3">Depuis</dt><dd className="break-words">{injury.since}</dd></div> : null}
        {injury.expectedReturn ? <div className="well min-w-0 px-3 py-2 sm:col-span-2"><dt className="text-[11.5px] text-fg3">Retour estimé</dt><dd className="break-words font-semibold">{injury.expectedReturn}</dd></div> : null}
      </dl>
      <div>
        <div className="text-[11.5px] text-fg3">Dernière information</div>
        <p className="mt-0.5 text-[14px] text-fg2">{injury.lastUpdate}</p>
      </div>
      {injury.history.length ? (
        <details className="well group px-3 py-2">
          <summary className="pressable flex cursor-pointer list-none items-center gap-2 text-[13px] font-semibold [&::-webkit-details-marker]:hidden">
            <History size={14} className="text-fg3" aria-hidden />
            Historique des changements d&apos;état
            <span className="num ml-auto text-fg3">{injury.history.length}</span>
          </summary>
          <ol className="mt-3 space-y-3 border-l border-line pl-4">
            {injury.history.map((h, i) => (
              <li key={`${h.date}-${i}`} className="relative">
                <span aria-hidden className="absolute -left-[21px] top-[5px] size-[9px] rounded-full" style={{ background: INJURY_STATUS[h.status].color, boxShadow: "0 0 0 3px var(--fill)" }} />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
                  <span className="num font-semibold">{h.date}</span>
                  <span style={{ color: `color-mix(in srgb, ${INJURY_STATUS[h.status].color} 78%, var(--fg))` }}>{INJURY_STATUS[h.status].label}</span>
                  {h.confirmation ? <ConfirmationBadge value={h.confirmation} /> : null}
                </div>
                <p className="mt-0.5 text-[13px] text-fg2">{h.note}</p>
                {h.source ? <div className="mt-1"><SourceLink source={h.source} /></div> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <div className="mt-auto flex min-w-0 flex-wrap items-center justify-between gap-2 pt-1">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5"><span className="text-[12.5px] text-fg3">Source</span><SourceLink source={injury.source} /></span>
        <Credit image={injury.photo} />
      </div>
    </article>
  );
}
