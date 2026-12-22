import "server-only";
import { cached, peekCache, warmPersistentCache, type Cached } from "./cache";
import { cachedMatches, currentSeason, provider, providerInfo, standings, ttlFor } from "./index";
import { espnSeason, psgEspnMatches } from "./espn";
import { PSG_TEAM_ID, sameFixture } from "./season";
import { linkMatches, linkTeams, TABLE_SOURCE } from "./tables";
import { KNOCKOUT_ROUNDS, LEAGUES, compareStandings, computeStandings, currentRoundOf, leagueById, roundNumber, roundsToLoad, teamMatchesByCompetition, withDescriptions, type CompetitionGroup, type ComputedStanding, type LeagueDef, type StandingCheck } from "./leagues";
import type { Match, Standing, TeamInfo } from "./types";

/**
 * Données de la rubrique Football (championnats et fiches d'équipe), lues chez le fournisseur
 * à travers le cache et le limiteur communs. Durées de vie : classement 1 h, journée terminée 24 h,
 * journée en cours selon `ttlFor` (au plus 2 h). Les journées manquantes arrivent par petits lots
 * pour ne jamais dépasser le quota de la clé gratuite.
 */

const MIN = 60_000;

/** Journées nouvelles demandées au plus par affichage de la rubrique (lecture séquentielle). */
export const PAGE_ROUND_BUDGET = 6;

type Fetch = { fetchedAt: string; stale: boolean; error?: string };

async function safe<T>(key: string, ttl: number, load: () => Promise<T>, empty: T): Promise<Cached<T>> {
  try {
    return await cached(key, ttl, load);
  } catch (error) {
    return { value: empty, fetchedAt: new Date().toISOString(), stale: true, error: error instanceof Error ? error.message : "Fournisseur indisponible" };
  }
}

const finished = (list: Match[]) => list.length > 0 && list.every((m) => m.status === "finished" || m.status === "cancelled");

function roundTtl(list: Match[], past: boolean): number {
  if (past || finished(list)) return 24 * 60 * MIN;
  return Math.min(120 * MIN, ttlFor(list));
}

export type RoundsState = {
  /** Matchs par journée (ou par code de tour à élimination directe), seulement pour les journées lues. */
  rounds: Map<number, Match[]>;
  /** Journées à connaître pour un classement complet (1 à la journée en cours). */
  needed: number;
  /** Parmi elles, celles qui sont lues. */
  loadedNeeded: number;
  /** Journées non lues faute de budget : elles arrivent aux affichages suivants. */
  deferred: number;
  fetches: Fetch[];
};

/**
 * Lit les journées utiles d'une compétition, par priorité (journée en cours, suivantes, puis
 * précédentes). Une journée en cache encore valide ne coûte aucun appel ; au plus `budget`
 * journées nouvelles sont demandées, l'une après l'autre.
 */
export async function loadRounds(def: LeagueDef, season: string, currentRound: number, budget: number, extra: number[] = []): Promise<RoundsState> {
  const p = provider();
  const rounds = new Map<number, Match[]>();
  const fetches: Fetch[] = [];
  if (!p.roundMatches) return { rounds, needed: currentRound, loadedNeeded: 0, deferred: 0, fetches };
  const load = p.roundMatches.bind(p);
  const past = season < currentSeason();
  let left = budget;
  let deferred = 0;
  const now = Date.now();
  for (const round of [...roundsToLoad(def, currentRound), ...extra]) {
    if (rounds.has(round)) continue;
    const key = `round:${def.id}:${season}:${round}`;
    const hit = peekCache<Match[]>(key);
    if (hit && now - hit.at < roundTtl(hit.value, past)) {
      rounds.set(round, hit.value);
      continue;
    }
    if (left <= 0) {
      if (hit) rounds.set(round, hit.value);
      else deferred += 1;
      continue;
    }
    left -= 1;
    const r = await safe(key, hit ? roundTtl(hit.value, past) : 120 * MIN, () => load(def.id, season, round), hit?.value ?? null);
    fetches.push(r);
    // Limite atteinte ou fournisseur injoignable : on s'arrête là et on sert le cache.
    if (r.stale) left = 0;
    if (r.value) rounds.set(round, r.value);
    else if (!r.stale) rounds.set(round, []);
    else deferred += 1;
  }
  const needed = Math.min(currentRound, def.rounds);
  let loadedNeeded = 0;
  for (let r = 1; r <= needed; r++) if (rounds.has(r)) loadedNeeded += 1;
  return { rounds, needed, loadedNeeded, deferred, fetches };
}

export type TableSource =
  | { kind: "provider"; standing: Standing; source?: { name: string; url: string } }
  | { kind: "computed"; standing: Standing; computed: ComputedStanding; check: StandingCheck }
  | { kind: "partial"; standing: Standing | null; loaded: number; needed: number };

export type LeagueData = {
  def: LeagueDef;
  season: string;
  table: TableSource;
  /** Matchs connus de la compétition (journées lues, derniers et prochains matchs du fournisseur). */
  matches: Match[];
  rounds: RoundsState;
  currentRound: number;
  freshness: { fetchedAt: string; stale: boolean; error?: string };
  /** true si la saison entière est connue (tous les matchs, joués et à venir). */
  complete: boolean;
  /** true si le fournisseur tronque les listes (offre gratuite). */
  partial: boolean;
};

/**
 * Tout ce qu'il faut pour afficher une compétition : classement (celui du fournisseur s'il est
 * complet, sinon recalculé à partir des journées toutes lues), résultats et calendrier.
 */
export async function leagueData(def: LeagueDef, budget = PAGE_ROUND_BUDGET, season = currentSeason()): Promise<LeagueData> {
  await warmPersistentCache();
  const p = provider();
  const info = providerInfo();
  const table = await standings(def.id, season);
  const espn = await espnSeason(def, season);
  const complete = espn.value.length > 0;
  const last = !complete && p.leagueLast ? await safe(`league-last:${def.id}`, 10 * MIN, () => p.leagueLast!(def.id), [] as Match[]) : null;
  const next = !complete && p.leagueNext ? await safe(`league-next:${def.id}`, 10 * MIN, () => p.leagueNext!(def.id), [] as Match[]) : null;
  const hints = [...(last?.value ?? []), ...(next?.value ?? [])];
  const currentRound = Math.min(currentRoundOf(hints, table.value), def.rounds);
  // Tours à élimination directe d'une coupe d'Europe : lus seulement quand la phase de ligue est finie.
  const knockout = def.kind === "cup" && hints.some((m) => roundNumber(m) === null && m.competition.round) ? [...KNOCKOUT_ROUNDS] : [];
  // Saison déjà complète : une journée par affichage suffit pour reconnaître les clubs et numéroter les journées.
  const rounds = await loadRounds(def, season, currentRound, complete ? Math.min(budget, 1) : budget, knockout);
  const partialMatches = [...new Map([...[...rounds.rounds.values()].flat(), ...hints].map((m) => [m.id, m])).values()].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));

  const known = [...partialMatches.flatMap((m) => [m.home, m.away]), ...(table.value?.rows ?? []).map((r) => r.team)].filter((t) => !t.id.startsWith("espn-"));
  const numbered = partialMatches.filter((m) => m.competition.round);
  const matches = complete
    ? linkMatches(espn.value, known).map((m) => (roundNumber(m) !== null || (m.competition.round && m.competition.round !== "Phase de ligue") ? m : { ...m, competition: { ...m.competition, round: numbered.find((n) => sameFixture(n, m))?.competition.round ?? m.competition.round } }))
    : partialMatches;

  let source: TableSource;
  let providerTable = table.value;
  // Une journée vient peut-être d'être lue : les clubs encore inconnus sont rattachés maintenant.
  if (providerTable && table.full) providerTable = linkTeams(providerTable, known, matches);
  if (providerTable && providerTable.rows.length >= def.teams) source = { kind: "provider", standing: providerTable, ...(table.full ? { source: { ...TABLE_SOURCE } } : {}) };
  else if (rounds.needed > 0 && rounds.loadedNeeded === rounds.needed) {
    // Coupe d'Europe : seule la phase de ligue (journées numérotées) entre dans le classement.
    const counted = def.kind === "cup" ? partialMatches.filter((m) => (roundNumber(m) ?? 99) <= def.rounds) : partialMatches;
    const full = computeStandings(counted, { id: def.id, name: def.name }, season);
    source = { kind: "computed", standing: withDescriptions(full.standing, providerTable), computed: full, check: compareStandings(providerTable, full.standing) };
  } else source = { kind: "partial", standing: providerTable, loaded: rounds.loadedNeeded, needed: rounds.needed };

  // Saison complète d'ESPN : une journée refusée par le fournisseur de secours ne manque à personne, elle n'alerte pas.
  const all: Fetch[] = complete ? [table, espn] : [table, ...(last ? [last] : []), ...(next ? [next] : []), ...rounds.fetches];
  const oldest = all.reduce((min, r) => (r.fetchedAt < min ? r.fetchedAt : min), new Date().toISOString());
  const failed = all.find((r) => r.stale);
  return {
    def,
    season,
    table: source,
    matches,
    rounds,
    currentRound,
    freshness: { fetchedAt: oldest, stale: Boolean(failed), error: failed?.error },
    complete,
    partial: info.partial && !complete,
  };
}

export type TeamData = {
  team: TeamInfo | null;
  /** Championnat suivi par DAILY auquel appartient l'équipe (classement et journées). */
  league: LeagueData | null;
  groups: CompetitionGroup[];
  /** Nombre total de matchs connus pour l'équipe cette saison. */
  known: number;
  position: { rank: number; of: number; source: TableSource["kind"] } | null;
  freshness: { fetchedAt: string; stale: boolean; error?: string };
  partial: boolean;
};

/** Budget de journées par affichage d'une fiche d'équipe (le reste vient de la rubrique Football). */
export const TEAM_ROUND_BUDGET = 3;

export async function teamData(id: string): Promise<TeamData | null> {
  await warmPersistentCache();
  if (!/^\d{1,12}$/.test(id)) return null;
  const p = provider();
  const info = providerInfo();
  if (!p.team) return null;
  const team = await safe(`team:${id}`, 24 * 60 * MIN, () => p.team!(id), null);
  if (!team.value) {
    // Introuvable chez le fournisseur (ou fournisseur injoignable sans copie en cache).
    return team.stale ? { team: null, league: null, groups: [], known: 0, position: null, freshness: team, partial: info.partial } : null;
  }
  const [last, next] = [await safe(`last:${id}`, 10 * MIN, () => p.lastMatches(id), [] as Match[]), await safe(`next:${id}`, 10 * MIN, () => p.nextMatches(id), [] as Match[])];
  const season = currentSeason();
  const mainDef = team.value.leagues.map((l) => leagueById(l.id)).find((d) => d?.kind === "league") ?? null;
  const league = mainDef ? await leagueData(mainDef, TEAM_ROUND_BUDGET, season) : null;
  // Coupes d'Europe suivies : seulement ce qui est déjà en cache, plus les derniers/prochains matchs.
  const others = team.value.leagues.filter((l) => l.id !== mainDef?.id).flatMap((l) => cachedMatches(l.id, season));
  // Les listes les plus détaillées d'abord : un même match n'est gardé qu'une fois.
  const direct = [league?.matches ?? [], last.value, next.value, others];
  const lists = id === PSG_TEAM_ID ? [await psgEspnMatches(season), ...direct] : direct;
  const groups = teamMatchesByCompetition(id, lists);
  const known = groups.reduce((n, g) => n + g.results.length + g.upcoming.length, 0);
  const standing = league && league.table.standing;
  const row = standing?.rows.find((r) => r.team.id === id);
  const position = row && league ? { rank: row.rank, of: league.table.kind === "partial" ? mainDef!.teams : standing!.rows.length, source: league.table.kind } : null;
  const all: Fetch[] = league?.complete ? [team, league.freshness] : [team, last, next, ...(league ? [league.freshness] : [])];
  const oldest = all.reduce((min, r) => (r.fetchedAt < min ? r.fetchedAt : min), new Date().toISOString());
  const failed = all.find((r) => r.stale);
  return { team: team.value, league, groups, known, position, freshness: { fetchedAt: oldest, stale: Boolean(failed), error: failed?.error }, partial: info.partial };
}

export { LEAGUES };
