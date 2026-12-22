import type { Match as BriefingMatch } from "@/lib/schema/briefing";
import type { Match, TeamRef } from "./types";

/**
 * Saison complète du PSG : fusion de plusieurs listes (saison par compétition, derniers et prochains
 * matchs du fournisseur, matchs publiés dans le briefing) sans doublon, en gardant l'origine de
 * chaque match. Fonctions pures, utilisables dans les tests et côté client.
 */

export const PSG_TEAM_ID = "133714";

/** Nombre maximal d'événements que la clé gratuite de TheSportsDB renvoie pour une saison (mesuré le 21/12/2026). */
export const FREE_SEASON_LIMIT = 15;

export type MatchOrigin = "saison" | "derniers" | "prochains" | "briefing";

export const ORIGIN_LABEL: Record<MatchOrigin, string> = {
  saison: "Calendrier de la compétition",
  derniers: "Derniers matchs",
  prochains: "Prochains matchs",
  briefing: "Briefing quotidien",
};

export type SeasonMatch = Match & { origins: MatchOrigin[]; briefingSource?: { name: string; url?: string } };

export function isPsgTeam(team: Pick<TeamRef, "id" | "name">): boolean {
  if (team.id === PSG_TEAM_ID) return true;
  const n = team.name.trim().toLowerCase();
  return n === "psg" || /\bpsg\b|paris[\s-]*(saint|st|sg)\b/.test(n);
}

export function psgSideOf(m: Pick<Match, "home" | "away">): "home" | "away" | null {
  return isPsgTeam(m.home) ? "home" : isPsgTeam(m.away) ? "away" : null;
}

export type PsgOutcome = "W" | "D" | "L";

export function psgOutcome(m: Match): PsgOutcome | null {
  const side = psgSideOf(m);
  if (!side || m.status !== "finished" || !m.score) return null;
  const mine = m.score[side];
  const theirs = m.score[side === "home" ? "away" : "home"];
  return mine > theirs ? "W" : mine < theirs ? "L" : "D";
}

/** Saison « 2026-2027 » à laquelle appartient une date (bascule au 1er juillet, heure UTC). */
export function seasonOfDate(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const start = d.getUTCMonth() >= 6 ? y : y - 1;
  return `${start}-${start + 1}`;
}

/** Saison au format du fournisseur : « 2026-2027 », ou « 2026 » pour une compétition annuelle. */
export function providerSeason(season: string, format: "split" | "year"): string {
  return format === "year" ? season.slice(0, 4) : season;
}

/** Convertit un match publié dans le briefing vers le modèle commun (jamais de donnée ajoutée). */
export function briefingToMatch(m: BriefingMatch): SeasonMatch {
  return {
    id: `briefing-${m.id}`,
    provider: "briefing",
    competition: { id: "", name: m.competition, round: m.round },
    kickoff: m.kickoff,
    venue: m.venue,
    home: { id: "", name: m.home.name, short: m.home.short },
    away: { id: "", name: m.away.name, short: m.away.short },
    status: m.status,
    score: m.status !== "scheduled" && m.score ? m.score : undefined,
    origins: ["briefing"],
    briefingSource: { name: m.source.name, url: m.source.url },
  };
}

const STOP = new Set(["fc", "ac", "as", "ogc", "rc", "sc", "us", "sco", "afc", "cf", "club", "de", "des", "du", "la", "le", "les", "et", "football", "stade", "olympique", "racing", "sporting", "real"]);

/** Nom d'équipe réduit à ses mots distinctifs : « Olympique de Marseille » → « marseille ». */
export function teamKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .join(" ");
}

function sameTeam(a: TeamRef, b: TeamRef): boolean {
  if (a.id && b.id && a.id === b.id) return true;
  if (isPsgTeam(a) || isPsgTeam(b)) return isPsgTeam(a) && isPsgTeam(b);
  const ka = teamKey(a.name);
  const kb = teamKey(b.name);
  if (!ka || !kb) return false;
  return ka === kb || ka.includes(kb) || kb.includes(ka);
}

const DAY = 86_400_000;

/** Même rencontre : même date à un jour près et mêmes équipes à domicile et à l'extérieur. */
export function sameFixture(a: Match, b: Match): boolean {
  if (a.provider === b.provider && a.id === b.id) return true;
  const ta = Date.parse(a.kickoff);
  const tb = Date.parse(b.kickoff);
  if (Number.isNaN(ta) || Number.isNaN(tb) || Math.abs(ta - tb) > DAY) return false;
  // Le PSG ne joue jamais deux fois en douze heures : même match, même si l'adversaire est écrit autrement.
  if (psgSideOf(a) && psgSideOf(a) === psgSideOf(b) && Math.abs(ta - tb) < DAY / 2) return true;
  return sameTeam(a.home, b.home) && sameTeam(a.away, b.away);
}

/**
 * Fusionne des listes par ordre de priorité : la première version d'un match l'emporte,
 * les suivantes n'ajoutent que leur origine. Seuls les matchs du PSG sont gardés.
 */
export function mergeSeason(groups: Array<{ origin: MatchOrigin; matches: Array<Match | SeasonMatch> }>): SeasonMatch[] {
  const out: SeasonMatch[] = [];
  for (const g of groups) {
    for (const m of g.matches) {
      if (!psgSideOf(m)) continue;
      const existing = out.find((x) => sameFixture(x, m));
      if (existing) {
        if (!existing.origins.includes(g.origin)) existing.origins.push(g.origin);
        if (!existing.briefingSource && "briefingSource" in m && m.briefingSource) existing.briefingSource = m.briefingSource;
        continue;
      }
      const { origins: _ignored, ...rest } = m as SeasonMatch;
      void _ignored;
      out.push({ ...rest, origins: [g.origin] });
    }
  }
  return out.sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
}

export type SeasonFilters = { comp?: string; venue?: "domicile" | "exterieur" | ""; res?: "v" | "n" | "d" | "" };

const WANTED: Record<"v" | "n" | "d", PsgOutcome> = { v: "W", n: "D", d: "L" };

/** Clé de compétition stable, que le match vienne du fournisseur ou du briefing. */
export function competitionKey(m: Pick<Match, "competition">): string {
  const n = teamKey(m.competition.name);
  if (/champions league|ligue champions|ucl/.test(n)) return "ucl";
  if (/intercontinental/.test(n)) return "ic";
  if (/uefa super ?cup|supercoupe d europe/.test(n)) return "usc";
  if (/trophee champions|super ?cup/.test(n)) return "tdc";
  if (/coupe france|french cup/.test(n)) return "cdf";
  if (/\bligue ?1\b/.test(n)) return "ligue1";
  return `autre:${n || "inconnue"}`;
}

export function filterSeason<T extends Match>(list: T[], f: SeasonFilters): T[] {
  return list.filter((m) => {
    const side = psgSideOf(m);
    if (f.comp && competitionKey(m) !== f.comp) return false;
    if (f.venue === "domicile" && side !== "home") return false;
    if (f.venue === "exterieur" && side !== "away") return false;
    if (f.res && psgOutcome(m) !== WANTED[f.res]) return false;
    return true;
  });
}

export type SeasonSummary = {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  /** Série en cours, du match terminé le plus récent vers le passé. */
  streak: { outcome: PsgOutcome; count: number } | null;
  /** Série sans défaite en cours (victoires et nuls). */
  unbeaten: number;
  first?: string;
  last?: string;
};

export function summarize(list: Match[]): SeasonSummary {
  const done = list
    .map((m) => ({ m, o: psgOutcome(m) }))
    .filter((x): x is { m: Match; o: PsgOutcome } => x.o !== null)
    .sort((a, b) => Date.parse(a.m.kickoff) - Date.parse(b.m.kickoff));
  let goalsFor = 0;
  let goalsAgainst = 0;
  for (const { m } of done) {
    const side = psgSideOf(m)!;
    goalsFor += m.score![side];
    goalsAgainst += m.score![side === "home" ? "away" : "home"];
  }
  let streak: SeasonSummary["streak"] = null;
  let unbeaten = 0;
  if (done.length) {
    const outcome = done[done.length - 1].o;
    let count = 0;
    for (let i = done.length - 1; i >= 0 && done[i].o === outcome; i--) count += 1;
    streak = { outcome, count };
  }
  for (let i = done.length - 1; i >= 0 && done[i].o !== "L"; i--) unbeaten += 1;
  return {
    played: done.length,
    won: done.filter((x) => x.o === "W").length,
    drawn: done.filter((x) => x.o === "D").length,
    lost: done.filter((x) => x.o === "L").length,
    goalsFor,
    goalsAgainst,
    streak,
    unbeaten,
    first: done[0]?.m.kickoff,
    last: done[done.length - 1]?.m.kickoff,
  };
}
