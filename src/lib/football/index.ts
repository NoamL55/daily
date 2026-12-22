import "server-only";
import { cached, peekCache, providerHealth, warmPersistentCache, type Cached } from "./cache";
import { addMissing, ESPN_MATCH_ID, espnMatch, espnSeason, psgEspnMatches } from "./espn";
import { competitionById } from "./leagues";
import { fetchTable, hasFullTable, linkTeams } from "./tables";
import { THESPORTSDB_FREE, theSportsDb } from "./thesportsdb";
import { briefingToMatch, FREE_SEASON_LIMIT, mergeSeason, providerSeason, psgSideOf, sameFixture, seasonOfDate, type SeasonMatch } from "./season";
import type { FootballDataProvider, Match, MatchDetail, SquadPlayer, Standing } from "./types";
import type { Match as BriefingMatch } from "@/lib/schema/briefing";

export * from "./types";

export * from "./season";

/**
 * Compétitions suivies (identifiants TheSportsDB vérifiés le 21/12/2026 avec lookupleague.php).
 * Le Trophée des champions est rangé par année (« 2026 » = édition d'août 2026, saison 2026-2027).
 */
export const COMPETITIONS: Array<{ key: string; id: string; name: string; seasonFormat: "split" | "year" }> = [
  { key: "ligue1", id: "4334", name: "Ligue 1", seasonFormat: "split" },
  { key: "ucl", id: "4480", name: "Ligue des champions", seasonFormat: "split" },
  { key: "cdf", id: "4484", name: "Coupe de France", seasonFormat: "split" },
  { key: "tdc", id: "4901", name: "Trophée des champions", seasonFormat: "year" },
  { key: "usc", id: "espn-uefa.super_cup", name: "Supercoupe d'Europe", seasonFormat: "year" },
  { key: "ic", id: "espn-fifa.intercontinental_cup", name: "Coupe intercontinentale", seasonFormat: "year" },
];

export function currentSeason(now = new Date(), format: "split" | "year" = "split"): string {
  const y = now.getUTCFullYear();
  const start = now.getUTCMonth() >= 6 ? y : y - 1;
  return format === "split" ? `${start}-${start + 1}` : String(start);
}

export function provider(): FootballDataProvider {
  return theSportsDb;
}

export function providerInfo() {
  const p = provider();
  return { id: p.id, label: p.label, attribution: p.attribution, partial: p.id === "thesportsdb" && THESPORTSDB_FREE(), health: providerHealth(p.id) };
}

const MIN = 60_000;

/**
 * Rafraîchissement adaptatif : très court pendant un match, court le jour d'un match,
 * long le reste du temps. Avec la clé gratuite, le minimum reste à 60 s (quota et retard
 * du fournisseur) : DAILY ne prétend jamais à un direct instantané.
 */
export function ttlFor(matches: Match[], now = Date.now()): number {
  const live = matches.some((m) => m.status === "live" || m.status === "halftime");
  if (live) return THESPORTSDB_FREE() ? 60_000 : 30_000;
  const soon = matches.some((m) => Math.abs(Date.parse(m.kickoff) - now) < 3 * 3600_000);
  if (soon) return 2 * MIN;
  const today = matches.some((m) => Math.abs(Date.parse(m.kickoff) - now) < 24 * 3600_000);
  return today ? 10 * MIN : 60 * MIN;
}

async function safe<T>(key: string, ttl: number, load: () => Promise<T>, empty: T): Promise<Cached<T>> {
  try {
    return await cached(key, ttl, load);
  } catch (error) {
    return { value: empty, fetchedAt: new Date().toISOString(), stale: true, error: error instanceof Error ? error.message : "Fournisseur indisponible" };
  }
}

export async function psgOverview() {
  const p = provider();
  const team = p.teamId("psg");
  const [next, last, espn] = await Promise.all([safe(`next:${team}`, 10 * MIN, () => p.nextMatches(team), [] as Match[]), safe(`last:${team}`, 10 * MIN, () => p.lastMatches(team), [] as Match[]), psgEspnMatches(currentSeason())]);
  // ESPN connaît toute la saison ; TheSportsDB complète (matchs amicaux). Un match sans heure fixée attend de l'avoir.
  const now = Date.now();
  const coming = espn.filter((m) => !m.timeUnknown && m.status !== "finished" && m.status !== "cancelled" && Date.parse(m.kickoff) > now - 5 * 3600_000).slice(0, 10);
  const played = espn.filter((m) => m.status === "finished").slice(-10);
  const ttl = ttlFor([...next.value, ...last.value, ...espn]);
  // Pendant un match, on raccourcit la durée de vie en relisant la liste avec le TTL adapté.
  const fresh = ttl < 10 * MIN ? await safe(`next-live:${team}`, ttl, () => p.nextMatches(team), next.value) : next;
  return { next: { ...fresh, value: addMissing(coming, fresh.value) }, last: { ...last, value: addMissing(played, last.value) }, ttl };
}

/** Match de TheSportsDB (nombre) ou match de coupe d'ESPN (« espn-coupe-de-france-401… »). */
export const MATCH_ID = new RegExp(`^\\d{1,12}$|${ESPN_MATCH_ID.source}`);

export async function matchDetail(id: string, hint?: Match): Promise<Cached<MatchDetail | null>> {
  if (!MATCH_ID.test(id)) return { value: null, fetchedAt: new Date().toISOString(), stale: false };
  const ttl = hint ? ttlFor([hint]) : hint === undefined ? 5 * MIN : 60 * MIN;
  const load = () => (id.startsWith("espn-") ? espnMatch(id) : provider().match(id));
  const first = await safe(`match:${id}`, ttl, load, null);
  // Un match terminé ne change plus : on le garde longtemps.
  if (first.value?.status === "finished") return safe(`match:${id}`, 24 * 60 * MIN, load, first.value);
  if (first.value && ttlFor([first.value]) < ttl) return safe(`match:${id}`, ttlFor([first.value]), load, first.value);
  return first;
}

/** Classement publié par TheSportsDB : 5 premières places seulement avec la clé gratuite. */
export async function providerStandings(competitionId: string, season = currentSeason()): Promise<Cached<Standing | null>> {
  return safe(`table:${competitionId}:${season}`, 60 * MIN, () => provider().standings(competitionId, season), null);
}

/** Journées déjà en cache d'une compétition, sans aucun appel. */
export function cachedMatches(competitionId: string, season: string): Match[] {
  const out: Match[] = [];
  for (const r of [...Array.from({ length: 40 }, (_, i) => i + 1), 125, 150, 170, 180, 200]) out.push(...(peekCache<Match[]>(`round:${competitionId}:${season}:${r}`)?.value ?? []));
  out.push(...(peekCache<Match[]>(`season:${competitionId}:${season}`)?.value ?? []));
  return out;
}

/** Classement complet (toutes les équipes) ; à défaut, ce que publie TheSportsDB. */
export async function standings(competitionId: string, season = currentSeason()): Promise<Cached<Standing | null> & { full?: boolean }> {
  if (season === currentSeason() && hasFullTable(competitionId)) {
    const full = await safe(`table:full:${competitionId}:${season}`, 30 * MIN, () => fetchTable(competitionId, season), null);
    if (full.value) {
      const matches = cachedMatches(competitionId, season);
      const known = [...matches.flatMap((m) => [m.home, m.away]), ...(peekCache<Standing | null>(`table:${competitionId}:${season}`)?.value?.rows.map((r) => r.team) ?? [])];
      return { ...full, value: linkTeams(full.value, known, matches), full: true };
    }
  }
  return providerStandings(competitionId, season);
}

/**
 * Matchs d'une compétition sur une saison. `season` est la saison de football (« 2026-2027 ») ;
 * le format du fournisseur est déduit de la compétition. Cache : 24 h pour une saison passée, 2 h sinon.
 */
export async function seasonMatches(competitionId: string, season: string): Promise<Cached<Match[]>> {
  const comp = COMPETITIONS.find((c) => c.id === competitionId);
  const asked = providerSeason(season, comp?.seasonFormat ?? "split");
  const past = season < currentSeason();
  return safe(`season:${competitionId}:${asked}`, (past ? 24 * 60 : 120) * MIN, () => provider().seasonMatches(competitionId, asked), []);
}

/** Nouvelles journées lues au plus par affichage : le reste arrive aux affichages suivants (quota du fournisseur). */
export const ROUND_BUDGET = 8;

/** Nombre de journées d'un championnat aller-retour, déduit des équipes vues ; 34 (Ligue 1 à 18 clubs) par défaut. */
export function roundCount(matches: Match[]): number {
  const teams = new Set(matches.flatMap((m) => [m.home.id || m.home.name, m.away.id || m.away.name]));
  return teams.size >= 10 && teams.size % 2 === 0 && teams.size <= 24 ? (teams.size - 1) * 2 : 34;
}

/**
 * Complète un championnat journée par journée (eventsround.php). Chaque journée a son cache :
 * 24 h si tous ses matchs sont terminés (ou saison passée), 2 h sinon. Au plus `budget` journées
 * sont demandées au fournisseur par appel ; les autres sont servies depuis le cache si elles y sont.
 */
async function leagueRounds(leagueId: string, season: string, total: number, past: boolean, budget = ROUND_BUDGET): Promise<{ matches: Match[]; loaded: number; total: number }> {
  const p = provider();
  if (!p.roundMatches) return { matches: [], loaded: 0, total };
  const load = p.roundMatches.bind(p);
  let left = budget;
  const now = Date.now();
  const rounds = await Promise.all(
    Array.from({ length: total }, (_, i) => i + 1).map(async (round) => {
      const key = `round:${leagueId}:${season}:${round}`;
      const hit = peekCache<Match[]>(key);
      const done = (list: Match[]) => list.length > 0 && list.every((m) => m.status === "finished" || m.status === "cancelled");
      const ttl = hit && (past || done(hit.value)) ? 24 * 60 * MIN : 120 * MIN;
      if (hit && now - hit.at < ttl) return hit.value;
      if (left <= 0) return hit ? hit.value : null;
      left -= 1;
      const r = await safe(key, ttl, () => load(leagueId, season, round), hit?.value ?? null);
      return r.value;
    }),
  );
  return { matches: rounds.flatMap((r) => r ?? []), loaded: rounds.filter((r) => r !== null).length, total };
}

export type SeasonSource = {
  key: string;
  name: string;
  returned: number;
  psg: number;
  truncated: boolean;
  fetchedAt: string;
  stale: boolean;
  error?: string;
  /** Journées chargées une à une (championnat seulement). */
  rounds?: { loaded: number; total: number };
};

export type PsgSeason = {
  season: string;
  current: boolean;
  matches: SeasonMatch[];
  sources: SeasonSource[];
  /** true si au moins une liste du fournisseur est coupée par l'offre gratuite. */
  truncated: boolean;
  /** Fraîcheur globale : la plus ancienne lecture, périmée si l'une l'est. */
  freshness: { fetchedAt: string; stale: boolean; error?: string };
};

/** Saison complète d'ESPN ; TheSportsDB (15 matchs au plus) reste en secours et donne les numéros de journée déjà lus. */
async function competitionSeason(id: string, season: string): Promise<Cached<Match[]>> {
  const competition = competitionById(id);
  if (!competition) return seasonMatches(id, season);
  const r = await espnSeason(competition, season);
  if (r.stale && !r.value.length && /^\d+$/.test(id)) return seasonMatches(id, season);
  const known = cachedMatches(id, season).filter((m) => psgSideOf(m) && m.competition.round);
  return { ...r, value: r.value.map((m) => (m.competition.round || !psgSideOf(m) ? m : { ...m, competition: { ...m.competition, round: known.find((k) => sameFixture(k, m))?.competition.round } })) };
}

/**
 * Tous les matchs du PSG sur une saison : championnat, Ligue des champions, coupes et trophées, complétés (saison en cours) par les derniers et prochains matchs du
 * fournisseur, puis par les matchs publiés dans le briefing. Aucun match n'est ajouté par déduction.
 */
export async function psgSeasonMatches(season: string, briefingMatches: BriefingMatch[] = []): Promise<PsgSeason> {
  await warmPersistentCache();
  const current = season === currentSeason();
  const free = provider().id === "thesportsdb" && THESPORTSDB_FREE();
  const [lists, overview] = await Promise.all([Promise.all(COMPETITIONS.map(async (c) => ({ c, r: await competitionSeason(c.id, season) }))), current ? psgOverview() : Promise.resolve(null)]);
  const league = lists.find(({ c }) => c.key === "ligue1");
  // La liste de saison est coupée : le championnat est complété journée par journée.
  const rounds = league && free && league.r.value[0]?.provider !== "espn" && league.r.value.length >= FREE_SEASON_LIMIT ? await leagueRounds(league.c.id, season, roundCount(league.r.value), !current) : null;
  const sources: SeasonSource[] = lists.map(({ c, r }) => {
    const extra = c.key === "ligue1" && rounds ? rounds.matches : [];
    const merged = [...new Map([...r.value, ...extra].map((m) => [m.id, m])).values()];
    return {
      key: c.key,
      name: c.name,
      returned: merged.length,
      psg: merged.filter((m) => psgSideOf(m)).length,
      truncated: c.key === "ligue1" && rounds ? rounds.loaded < rounds.total : free && r.value[0]?.provider !== "espn" && r.value.length >= FREE_SEASON_LIMIT,
      fetchedAt: r.fetchedAt,
      stale: r.stale,
      error: r.error,
      rounds: c.key === "ligue1" && rounds ? { loaded: rounds.loaded, total: rounds.total } : undefined,
    };
  });
  const inSeason = (m: { kickoff: string }) => seasonOfDate(m.kickoff) === season;
  const groups: Parameters<typeof mergeSeason>[0] = [];
  if (overview) {
    groups.push({ origin: "derniers", matches: overview.last.value.filter(inSeason) });
    groups.push({ origin: "prochains", matches: overview.next.value.filter(inSeason) });
  }
  groups.push({ origin: "saison", matches: [...(rounds?.matches ?? []), ...lists.flatMap(({ r }) => r.value)] });
  groups.push({ origin: "briefing", matches: briefingMatches.filter(inSeason).map(briefingToMatch) });
  const all = [...lists.map(({ r }) => r), ...(overview ? [overview.last, overview.next] : [])];
  const oldest = all.reduce((min, r) => (r.fetchedAt < min ? r.fetchedAt : min), new Date().toISOString());
  const failed = all.find((r) => r.stale);
  return {
    season,
    current,
    matches: mergeSeason(groups),
    sources,
    truncated: sources.some((s) => s.truncated),
    freshness: { fetchedAt: oldest, stale: Boolean(failed), error: failed?.error },
  };
}

/** Les trois dernières saisons, la plus récente d'abord. */
export function recentSeasons(count = 3, now = new Date()): string[] {
  const start = Number(currentSeason(now).slice(0, 4));
  return Array.from({ length: count }, (_, i) => `${start - i}-${start - i + 1}`);
}

export async function squad(): Promise<Cached<SquadPlayer[]>> {
  const p = provider();
  return safe(`squad:${p.teamId("psg")}`, 12 * 60 * MIN, () => p.squad(p.teamId("psg")), []);
}

export async function player(id: string): Promise<Cached<SquadPlayer | null>> {
  if (!/^\d{1,12}$/.test(id)) return { value: null, fetchedAt: new Date().toISOString(), stale: false };
  return safe(`player:${id}`, 24 * 60 * MIN, () => provider().player(id), null);
}

export function isPsg(team: { id: string; name: string }): boolean {
  return team.id === provider().teamId("psg") || /paris (saint|sg)|^psg$/i.test(team.name);
}
