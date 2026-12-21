import "server-only";
import { configureLimiter, limitedFetch } from "./cache";
import { recordRun } from "@/lib/service-runs";
import type { FootballDataProvider, Lineup, LineupPlayer, Match, MatchDetail, MatchEvent, MatchEventKind, MatchStatus, SquadPlayer, Standing, TeamInfo } from "./types";

/**
 * TheSportsDB (https://www.thesportsdb.com). La clé publique gratuite « 123 » renvoie des
 * listes tronquées (compositions, chronologies et effectifs partiels) ; une clé Patreon,
 * si elle est fournie dans DAILY_THESPORTSDB_KEY, donne les données complètes.
 */
const KEY = () => process.env.DAILY_THESPORTSDB_KEY || "123";
const BASE = () => `https://www.thesportsdb.com/api/v1/json/${KEY()}`;
export const THESPORTSDB_FREE = () => KEY() === "123";
const ID = "thesportsdb";
configureLimiter(ID, 12); // Limite réelle observée : blocage Cloudflare vers 16 appels par minute.

type Raw = Record<string, string | null | undefined>;

async function get<T>(path: string): Promise<T> {
  try {
    const res = await limitedFetch(ID, `${BASE()}/${path}`, { headers: { Accept: "application/json" } });
    const text = await res.text();
    if (!text.trim().startsWith("{")) throw new Error("Réponse non JSON (limite du fournisseur ?)");
    const value = JSON.parse(text) as T;
    void recordRun("thesportsdb", true, { detail: THESPORTSDB_FREE() ? "Clé gratuite : listes tronquées, environ 12 appels par minute" : undefined });
    return value;
  } catch (error) {
    // Un refus du limiteur local n'est pas une tentative auprès du fournisseur : rien à noter.
    const local = error instanceof Error && /^(Limite de requêtes|Fournisseur en pause)/.test(error.message);
    if (!local) void recordRun("thesportsdb", false, { error });
    throw error;
  }
}

const num = (v: string | null | undefined): number | undefined => {
  if (v === null || v === undefined || v === "" || v === "NULL") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};
const str = (v: string | null | undefined): string | undefined => (v && v !== "NULL" && v.trim() ? v.trim() : undefined);
const badge = (v: string | null | undefined) => str(v)?.replace(/\/tiny$/, "");

export function mapStatus(raw: Raw): MatchStatus {
  const s = (raw.strStatus ?? "").toLowerCase();
  if (/postp/.test(s)) return "postponed";
  if (/cancel|abandon/.test(s)) return "cancelled";
  if (/finish|^ft$|^aet$|^pen$|after/.test(s)) return "finished";
  if (/^ht$|half/.test(s)) return "halftime";
  if (/^(1h|2h|et|bt|p|live|in play)$/.test(s)) return "live";
  if (/not started|^ns$|^tbd$/.test(s)) return "scheduled";
  // Sans statut : déduit de la date (jamais de score inventé).
  const kick = Date.parse(`${raw.strTimestamp ?? ""}Z`);
  if (Number.isNaN(kick)) return "unknown";
  return kick > Date.now() ? "scheduled" : num(raw.intHomeScore) !== undefined ? "finished" : "unknown";
}

/** Codes de tour de TheSportsDB pour les phases à élimination directe. */
const ROUNDS: Record<string, string> = { "125": "Quarts de finale", "150": "Demi-finales", "160": "Match pour la 3e place", "170": "Barrages", "180": "Huitièmes de finale", "200": "Finale", "500": "Pré-saison" };

export function roundLabel(round: string | null | undefined): string | undefined {
  const r = str(round);
  if (!r || r === "0") return undefined;
  if (ROUNDS[r]) return ROUNDS[r];
  const n = Number(r);
  return Number.isInteger(n) && n > 0 && n < 100 ? `Journée ${n}` : undefined;
}

export function mapMatch(raw: Raw): Match {
  const status = mapStatus(raw);
  const home = num(raw.intHomeScore);
  const away = num(raw.intAwayScore);
  const hasScore = status !== "scheduled" && home !== undefined;
  return {
    id: String(raw.idEvent),
    provider: "thesportsdb",
    competition: { id: String(raw.idLeague ?? ""), name: str(raw.strLeague) ?? "Compétition", badge: badge(raw.strLeagueBadge), round: roundLabel(raw.intRound), season: str(raw.strSeason) },
    kickoff: raw.strTimestamp ? `${raw.strTimestamp.replace(/Z$/, "")}Z` : `${raw.dateEvent}T${raw.strTime ?? "00:00:00"}Z`,
    venue: str(raw.strVenue),
    city: str(raw.strCity),
    home: { id: String(raw.idHomeTeam ?? ""), name: str(raw.strHomeTeam) ?? "Domicile", badge: badge(raw.strHomeTeamBadge) },
    away: { id: String(raw.idAwayTeam ?? ""), name: str(raw.strAwayTeam) ?? "Extérieur", badge: badge(raw.strAwayTeamBadge) },
    status,
    minute: num(raw.strProgress),
    score: hasScore ? { home: home ?? 0, away: away ?? 0 } : undefined,
    thumbnail: str(raw.strThumb),
    video: str(raw.strVideo)?.startsWith("https://") ? str(raw.strVideo) : undefined,
  };
}

function mapEvent(raw: Raw): MatchEvent {
  const type = (raw.strTimeline ?? "").toLowerCase();
  const detail = (raw.strTimelineDetail ?? "").toLowerCase();
  let kind: MatchEventKind = "other";
  if (type === "goal") kind = /own/.test(detail) ? "own-goal" : /penalty/.test(detail) ? (/miss/.test(detail) ? "penalty-missed" : "penalty-goal") : "goal";
  else if (type === "card") kind = /second|2nd/.test(detail) ? "second-yellow" : /red/.test(detail) ? "red" : "yellow";
  else if (/subst/.test(type)) kind = "substitution";
  else if (/var/.test(type)) kind = "var";
  const assist = str(raw.strAssist);
  return {
    id: String(raw.idTimeline),
    minute: num(raw.intTime),
    kind,
    side: raw.strHome === "Yes" ? "home" : "away",
    player: str(raw.strPlayer),
    playerId: str(raw.idPlayer),
    // Pour un remplacement, TheSportsDB place le joueur entrant dans strAssist.
    related: assist && raw.idAssist !== "0" ? assist : undefined,
    detail: str(raw.strComment),
    photo: str(raw.strCutout),
  };
}

function mapLineup(rows: Raw[], side: "home" | "away", match: Match): Lineup | null {
  const mine = rows.filter((r) => (r.strHome === "Yes") === (side === "home"));
  if (!mine.length) return null;
  const players: LineupPlayer[] = mine.map((r) => ({
    id: str(r.idPlayer),
    name: str(r.strPlayer) ?? "Joueur",
    number: num(r.intSquadNumber),
    position: str(r.strPosition),
    photo: str(r.strCutout) ?? str(r.strThumb),
    substitute: r.strSubstitute === "Yes",
  }));
  // Une composition publiée par le fournisseur pour un match commencé ou terminé est l'officielle ;
  // avant le coup d'envoi, on ne peut pas le garantir.
  return { side, team: side === "home" ? match.home : match.away, players, confirmed: match.status !== "scheduled" };
}

function mapPlayer(raw: Raw): SquadPlayer {
  return {
    id: String(raw.idPlayer),
    name: str(raw.strPlayer) ?? "Joueur",
    position: str(raw.strPosition),
    number: num(raw.strNumber),
    nationality: str(raw.strNationality),
    birthDate: str(raw.dateBorn),
    photo: raw.strCreativeCommons === "Yes" ? (str(raw.strCutout) ?? str(raw.strThumb)) : (str(raw.strCutout) ?? str(raw.strThumb)),
    height: str(raw.strHeight),
    description: str(raw.strDescriptionFR) ?? str(raw.strDescriptionEN),
  };
}

/** Fiche d'équipe ; TheSportsDB n'a pas de blessures, le champ `injuries` reste absent. */
export function mapTeam(raw: Raw): TeamInfo {
  const leagues: TeamInfo["leagues"] = [];
  for (const n of ["", "2", "3", "4", "5", "6", "7"]) {
    const id = str(raw[`idLeague${n}`]);
    const name = str(raw[`strLeague${n}`]);
    if (id && name && !leagues.some((l) => l.id === id)) leagues.push({ id, name });
  }
  return {
    id: String(raw.idTeam),
    name: str(raw.strTeam) ?? "Équipe",
    short: str(raw.strTeamShort),
    badge: badge(raw.strBadge),
    stadium: str(raw.strStadium),
    location: str(raw.strLocation),
    founded: num(raw.intFormedYear),
    leagues,
  };
}

export const theSportsDb: FootballDataProvider = {
  id: "thesportsdb",
  label: "TheSportsDB",
  attribution: { name: "TheSportsDB", url: "https://www.thesportsdb.com" },
  teamId: () => "133714",
  async nextMatches(teamId) {
    const r = await get<{ events: Raw[] | null }>(`eventsnext.php?id=${encodeURIComponent(teamId)}`);
    return (r.events ?? []).map(mapMatch);
  },
  async lastMatches(teamId) {
    const r = await get<{ results: Raw[] | null }>(`eventslast.php?id=${encodeURIComponent(teamId)}`);
    return (r.results ?? []).map(mapMatch).reverse();
  },
  async seasonMatches(leagueId, season) {
    const r = await get<{ events: Raw[] | null }>(`eventsseason.php?id=${encodeURIComponent(leagueId)}&s=${encodeURIComponent(season)}`);
    return (r.events ?? []).map(mapMatch);
  },
  // Contrairement à eventsseason.php (coupé à 15 événements), une journée entière est renvoyée avec la clé gratuite.
  async roundMatches(leagueId, season, round) {
    const r = await get<{ events: Raw[] | null }>(`eventsround.php?id=${encodeURIComponent(leagueId)}&r=${encodeURIComponent(String(round))}&s=${encodeURIComponent(season)}`);
    return (r.events ?? []).map(mapMatch);
  },
  // Clé gratuite : un seul match renvoyé (mesuré le 21/12/2026).
  async leagueLast(leagueId) {
    const r = await get<{ events: Raw[] | null }>(`eventspastleague.php?id=${encodeURIComponent(leagueId)}`);
    return (r.events ?? []).map(mapMatch);
  },
  async leagueNext(leagueId) {
    const r = await get<{ events: Raw[] | null }>(`eventsnextleague.php?id=${encodeURIComponent(leagueId)}`);
    return (r.events ?? []).map(mapMatch);
  },
  async team(teamId) {
    const r = await get<{ teams: Raw[] | null }>(`lookupteam.php?id=${encodeURIComponent(teamId)}`);
    const raw = r.teams?.[0];
    return raw ? mapTeam(raw) : null;
  },
  async match(matchId) {
    const ev = await get<{ events: Raw[] | null }>(`lookupevent.php?id=${encodeURIComponent(matchId)}`);
    const raw = ev.events?.[0];
    if (!raw) return null;
    const base = mapMatch(raw);
    const [timeline, lineup, stats] = await Promise.all([
      get<{ timeline: Raw[] | null }>(`lookuptimeline.php?id=${encodeURIComponent(matchId)}`).catch(() => ({ timeline: null })),
      get<{ lineup: Raw[] | null }>(`lookuplineup.php?id=${encodeURIComponent(matchId)}`).catch(() => ({ lineup: null })),
      get<{ eventstats: Raw[] | null }>(`lookupeventstats.php?id=${encodeURIComponent(matchId)}`).catch(() => ({ eventstats: null })),
    ]);
    const events = (timeline.timeline ?? []).map(mapEvent).sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0));
    const lineups = [mapLineup(lineup.lineup ?? [], "home", base), mapLineup(lineup.lineup ?? [], "away", base)].filter((l): l is Lineup => l !== null);
    const statRows = (stats.eventstats ?? []).map((s) => ({ key: String(s.strStat ?? ""), label: String(s.strStat ?? ""), home: num(s.intHome) ?? null, away: num(s.intAway) ?? null }));
    const detail: MatchDetail = { ...base, events, lineups, stats: statRows };
    return detail;
  },
  async standings(leagueId, season) {
    const r = await get<{ table: Raw[] | null }>(`lookuptable.php?l=${encodeURIComponent(leagueId)}&s=${encodeURIComponent(season)}`);
    const rows = r.table ?? [];
    if (!rows.length) return null;
    const standing: Standing = {
      competition: { id: leagueId, name: str(rows[0].strLeague) ?? "Classement" },
      season,
      rows: rows.map((x) => ({
        rank: num(x.intRank) ?? 0,
        team: { id: String(x.idTeam), name: str(x.strTeam) ?? "Équipe", badge: badge(x.strBadge) },
        played: num(x.intPlayed) ?? 0,
        won: num(x.intWin),
        drawn: num(x.intDraw),
        lost: num(x.intLoss),
        goalsFor: num(x.intGoalsFor),
        goalsAgainst: num(x.intGoalsAgainst),
        goalDiff: num(x.intGoalDifference),
        points: num(x.intPoints) ?? 0,
        form: (str(x.strForm) ?? "").split("").filter((c): c is "W" | "D" | "L" => c === "W" || c === "D" || c === "L").slice(-5),
        description: str(x.strDescription),
      })),
    };
    return standing;
  },
  async squad(teamId) {
    const r = await get<{ player: Raw[] | null }>(`lookup_all_players.php?id=${encodeURIComponent(teamId)}`);
    return (r.player ?? []).map(mapPlayer);
  },
  async player(playerId) {
    const r = await get<{ players: Raw[] | null }>(`lookupplayer.php?id=${encodeURIComponent(playerId)}`);
    const raw = r.players?.[0];
    return raw ? mapPlayer(raw) : null;
  },
};
