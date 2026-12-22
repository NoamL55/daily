import type { Injury, TeamInjuries } from "@/lib/schema/briefing";
import { isPsgTeam, sameFixture, teamKey } from "./season";
import type { Match, Standing, StandingRow, TeamRef } from "./types";

/**
 * Championnats et coupes consultables dans la rubrique Football, et calculs purs associés
 * (classement recalculé à partir des journées complètes, regroupement par compétition,
 * rapprochement des infirmeries publiées dans le briefing). Aucune donnée n'est ajoutée.
 */

export type LeagueDef = {
  /** Clé lisible utilisée dans l'adresse (?ligue=…). */
  key: string;
  /** Identifiant TheSportsDB, vérifié avec lookupleague.php le 21/12/2026. */
  id: string;
  /** Code de la compétition chez ESPN. */
  code: string;
  name: string;
  country: string;
  kind: "league" | "cup";
  /** Nombre d'équipes (championnat ou phase de ligue). */
  teams: number;
  /** Journées numérotées : saison de championnat, ou phase de ligue d'une coupe d'Europe. */
  rounds: number;
};

export const LEAGUES: LeagueDef[] = [
  { key: "ligue-1", id: "4334", code: "fra.1", name: "Ligue 1", country: "France", kind: "league", teams: 18, rounds: 34 },
  { key: "premier-league", id: "4328", code: "eng.1", name: "Premier League", country: "Angleterre", kind: "league", teams: 20, rounds: 38 },
  { key: "bundesliga", id: "4331", code: "ger.1", name: "Bundesliga", country: "Allemagne", kind: "league", teams: 18, rounds: 34 },
  { key: "liga", id: "4335", code: "esp.1", name: "Liga", country: "Espagne", kind: "league", teams: 20, rounds: 38 },
  { key: "serie-a", id: "4332", code: "ita.1", name: "Serie A", country: "Italie", kind: "league", teams: 20, rounds: 38 },
  { key: "ligue-des-champions", id: "4480", code: "uefa.champions", name: "Ligue des champions", country: "Europe", kind: "cup", teams: 36, rounds: 8 },
  { key: "ligue-europa", id: "4481", code: "uefa.europa", name: "Ligue Europa", country: "Europe", kind: "cup", teams: 36, rounds: 8 },
  { key: "ligue-conference", id: "5071", code: "uefa.europa.conf", name: "Ligue Conférence", country: "Europe", kind: "cup", teams: 36, rounds: 6 },
];

/** Coupe à élimination directe : pas de classement, seulement des tours. */
export type CupDef = {
  key: string;
  /** Identifiant TheSportsDB s'il existe, pour regrouper les deux sources ; sinon « espn-… ». */
  id: string;
  /** Code de la compétition chez ESPN, vérifié le 22/12/2026. */
  code: string;
  name: string;
  country: string;
  category: "europe" | "cup";
  /** Coupe que le PSG peut jouer. */
  psg: boolean;
};

export const CUPS: CupDef[] = [
  { key: "coupe-de-france", id: "4484", code: "fra.coupe_de_france", name: "Coupe de France", country: "France", category: "cup", psg: true },
  { key: "trophee-des-champions", id: "4901", code: "fra.super_cup", name: "Trophée des champions", country: "France", category: "cup", psg: true },
  { key: "supercoupe-d-europe", id: "espn-uefa.super_cup", code: "uefa.super_cup", name: "Supercoupe d'Europe", country: "Europe", category: "europe", psg: true },
  { key: "coupe-intercontinentale", id: "espn-fifa.intercontinental_cup", code: "fifa.intercontinental_cup", name: "Coupe intercontinentale", country: "Monde", category: "europe", psg: true },
  { key: "coupe-du-roi", id: "espn-esp.copa_del_rey", code: "esp.copa_del_rey", name: "Coupe du Roi", country: "Espagne", category: "cup", psg: false },
  { key: "supercoupe-d-espagne", id: "espn-esp.super_cup", code: "esp.super_cup", name: "Supercoupe d'Espagne", country: "Espagne", category: "cup", psg: false },
];
export const cupByKey = (key: string | undefined | null) => CUPS.find((c) => c.key === key);
/** Toute compétition suivie, championnat ou coupe. */
export type Competition = Pick<CupDef, "key" | "id" | "code" | "name">;
export const competitionByKey = (key: string | undefined | null): Competition | undefined => [...LEAGUES, ...CUPS].find((c) => c.key === key);
export const competitionById = (id: string | undefined | null): Competition | undefined => [...LEAGUES, ...CUPS].find((c) => c.id === id);
export const cupById = (id: string | undefined | null) => CUPS.find((c) => c.id === id);

/** Ordre des onglets de la rubrique Football : les compétitions françaises d'abord, puis l'Europe et le monde. */
export const FOOTBALL_TABS: Array<{ key: string; name: string }> = [
  "ligue-1", "coupe-de-france", "trophee-des-champions", "ligue-des-champions", "supercoupe-d-europe", "coupe-intercontinentale",
  "premier-league", "bundesliga", "liga", "coupe-du-roi", "supercoupe-d-espagne", "serie-a", "ligue-europa", "ligue-conference",
].map((key) => [...LEAGUES, ...CUPS].find((c) => c.key === key)!);

/** Codes TheSportsDB des tours à élimination directe, dans l'ordre de la compétition. */
export const KNOCKOUT_ROUNDS = [170, 180, 125, 150, 200] as const;

export function leagueByKey(key: string | undefined | null): LeagueDef {
  const norm = (v: string) => v.replace(/-/g, "");
  return LEAGUES.find((l) => l.key === key) ?? LEAGUES.find((l) => norm(l.key) === norm(key ?? "")) ?? LEAGUES[0];
}

export function leagueById(id: string | undefined | null): LeagueDef | undefined {
  return LEAGUES.find((l) => l.id === id);
}

/** Noms français des compétitions courantes ; les autres gardent le nom du fournisseur. */
const NAMES: Array<[RegExp, string]> = [
  [/^french ligue 1$|^ligue 1$/i, "Ligue 1"],
  [/^french ligue 2$|^ligue 2$/i, "Ligue 2"],
  [/uefa super ?cup|supercoupe d.europe/i, "Supercoupe d'Europe"],
  [/intercontinental/i, "Coupe intercontinentale"],
  [/copa del rey|coupe du roi/i, "Coupe du Roi"],
  [/supercopa de espa|spanish super ?cup|spanish supercopa/i, "Supercoupe d'Espagne"],
  [/premier league/i, "Premier League"],
  [/bundesliga/i, "Bundesliga"],
  [/la ?liga/i, "Liga"],
  [/serie a/i, "Serie A"],
  [/champions league/i, "Ligue des champions"],
  [/conference league/i, "Ligue Conférence"],
  [/europa league/i, "Ligue Europa"],
  [/coupe de france/i, "Coupe de France"],
  [/troph[ée]e des champions/i, "Trophée des champions"],
  [/club friendlies|friendl/i, "Matchs amicaux"],
];

export function competitionName(raw: string): string {
  for (const [re, fr] of NAMES) if (re.test(raw)) return fr;
  return raw;
}

export type CompetitionCategory = "league" | "europe" | "cup" | "other";

export const CATEGORY_LABEL: Record<CompetitionCategory, string> = {
  league: "Championnat",
  europe: "Coupes d'Europe et du monde",
  cup: "Coupes nationales",
  other: "Autres matchs",
};

const CATEGORY_ORDER: CompetitionCategory[] = ["league", "europe", "cup", "other"];

export function competitionCategory(c: Pick<Match["competition"], "id" | "name">): CompetitionCategory {
  const def = leagueById(c.id);
  if (def) return def.kind === "league" ? "league" : "europe";
  const cup = cupById(c.id);
  if (cup) return cup.category;
  const n = c.name.toLowerCase();
  if (/uefa|champions league|europa|conference|intercontinental/.test(n)) return "europe";
  if (/cup|coupe|copa|pokal|coppa|troph|super ?cup|supercopa|supercoppa|shield/.test(n)) return "cup";
  if (/friendl|amical/.test(n)) return "other";
  if (/league|liga|ligue|serie|bundesliga|eredivisie|primeira/.test(n)) return "league";
  return "other";
}

/* ------------------------------------------------------------------ Journées */

/** Numéro de journée d'un match (journées numérotées seulement, pas les tours à élimination directe). */
export function roundNumber(m: Pick<Match, "competition">): number | null {
  const r = m.competition.round?.match(/^Journée (\d+)$/);
  return r ? Number(r[1]) : null;
}

const started = (m: Match) => m.status === "finished" || m.status === "live" || m.status === "halftime";

/**
 * Journées à lire, par priorité : la prochaine et la journée en cours (résultats et calendrier),
 * puis les précédentes, de la plus récente à la première (classement complet).
 */
export function roundsToLoad(def: LeagueDef, currentRound: number): number[] {
  const current = Math.min(Math.max(currentRound, 1), def.rounds);
  const order = [current, current + 1, current + 2, ...Array.from({ length: current - 1 }, (_, i) => current - 1 - i)];
  return [...new Set(order.filter((r) => r >= 1 && r <= def.rounds))];
}

/** Journée en cours : la plus haute journée dont un match a commencé, d'après les indices disponibles. */
export function currentRoundOf(hints: Match[], table: Standing | null): number {
  const fromMatches = hints.filter(started).map(roundNumber).filter((r): r is number => r !== null);
  const fromTable = table?.rows.map((r) => r.played) ?? [];
  return Math.max(1, ...fromMatches, ...fromTable);
}

export type RoundGroup = { key: string; label: string; round: number | null; matches: Match[] };

/**
 * Regroupe des matchs par journée (ou par tour), dans l'ordre chronologique des groupes
 * (`desc` : le plus récent d'abord). Les matchs d'un groupe sont toujours triés par heure.
 */
export function groupByRound(matches: Match[], order: "asc" | "desc" = "asc"): RoundGroup[] {
  const groups = new Map<string, RoundGroup>();
  for (const m of matches) {
    const label = m.competition.round ?? "Tour non précisé";
    let g = groups.get(label);
    if (!g) {
      g = { key: label, label, round: roundNumber(m), matches: [] };
      groups.set(label, g);
    }
    g.matches.push(m);
  }
  const out = [...groups.values()];
  for (const g of out) g.matches.sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  const first = (g: RoundGroup) => Date.parse(g.matches[0].kickoff);
  out.sort((a, b) => first(a) - first(b));
  return order === "desc" ? out.reverse() : out;
}

/** Regroupe des matchs par jour, à l'heure de Paris (« samedi 20 décembre »). */
export function groupByDay(matches: Match[], order: "asc" | "desc" = "asc"): RoundGroup[] {
  const day = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });
  const label = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" });
  const groups = new Map<string, RoundGroup>();
  for (const m of [...matches].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff))) {
    const at = new Date(m.kickoff);
    const key = day.format(at);
    if (!groups.has(key)) groups.set(key, { key, label: label.format(at), round: null, matches: [] });
    groups.get(key)!.matches.push(m);
  }
  const out = [...groups.values()];
  return order === "desc" ? out.reverse() : out;
}

/* ---------------------------------------------------------- Classement calculé */

export type ComputedStanding = {
  standing: Standing;
  /** Journées prises en compte (1..rounds), toutes chargées. */
  rounds: number;
  /** Matchs terminés comptés. */
  matches: number;
};

/**
 * Classement recalculé à partir des matchs terminés d'une compétition (3 points la victoire, 1 le nul).
 * Départage simplifié : points, différence de buts, buts marqués, puis nom. Les pénalités de points
 * décidées hors du terrain ne sont pas connues : l'interface le précise.
 */
export function computeStandings(matches: Match[], competition: { id: string; name: string }, season: string): ComputedStanding {
  type Acc = { team: TeamRef; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; results: Array<{ at: number; r: "W" | "D" | "L" }> };
  const table = new Map<string, Acc>();
  const seen = new Set<string>();
  let counted = 0;
  const touch = (t: TeamRef) => {
    const key = t.id || t.name;
    let acc = table.get(key);
    if (!acc) {
      acc = { team: t, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, results: [] };
      table.set(key, acc);
    }
    return acc;
  };
  for (const m of matches) {
    if (m.competition.id !== competition.id || seen.has(m.id)) continue;
    seen.add(m.id);
    touch(m.home);
    touch(m.away);
    if (m.status !== "finished" || !m.score) continue;
    counted += 1;
    const at = Date.parse(m.kickoff);
    const sides: Array<[TeamRef, number, number]> = [
      [m.home, m.score.home, m.score.away],
      [m.away, m.score.away, m.score.home],
    ];
    for (const [team, mine, theirs] of sides) {
      const a = touch(team);
      a.played += 1;
      a.gf += mine;
      a.ga += theirs;
      const r = mine > theirs ? "W" : mine < theirs ? "L" : "D";
      if (r === "W") a.won += 1;
      else if (r === "L") a.lost += 1;
      else a.drawn += 1;
      a.results.push({ at, r });
    }
  }
  const rows: StandingRow[] = [...table.values()]
    .map((a) => ({
      rank: 0,
      team: a.team,
      played: a.played,
      won: a.won,
      drawn: a.drawn,
      lost: a.lost,
      goalsFor: a.gf,
      goalsAgainst: a.ga,
      goalDiff: a.gf - a.ga,
      points: a.won * 3 + a.drawn,
      form: a.results.sort((x, y) => x.at - y.at).slice(-5).map((x) => x.r),
    }))
    .sort((x, y) => y.points - x.points || y.goalDiff! - x.goalDiff! || y.goalsFor! - x.goalsFor! || x.team.name.localeCompare(y.team.name, "fr"));
  rows.forEach((r, i) => (r.rank = i + 1));
  const rounds = Math.max(0, ...matches.filter((m) => m.competition.id === competition.id).map((m) => roundNumber(m) ?? 0));
  return { standing: { competition: { id: competition.id, name: competition.name }, season, rows }, rounds, matches: counted };
}

export type StandingCheck = { compared: number; mismatches: Array<{ team: string; provider: { played: number; points: number }; computed: { played: number; points: number } | null }> };

/** Compare les lignes publiées par le fournisseur (souvent les 5 premières) au classement calculé. */
export function compareStandings(provider: Standing | null, computed: Standing): StandingCheck {
  const rows = provider?.rows ?? [];
  const mismatches: StandingCheck["mismatches"] = [];
  for (const p of rows) {
    const c = computed.rows.find((r) => (p.team.id && r.team.id === p.team.id) || r.team.name === p.team.name);
    if (!c || c.points !== p.points || c.played !== p.played) mismatches.push({ team: p.team.name, provider: { played: p.played, points: p.points }, computed: c ? { played: c.played, points: c.points } : null });
  }
  return { compared: rows.length, mismatches };
}

/** Recopie les mentions de qualification du fournisseur sur les lignes calculées des mêmes équipes. */
export function withDescriptions(computed: Standing, provider: Standing | null): Standing {
  if (!provider) return computed;
  return {
    ...computed,
    rows: computed.rows.map((r) => {
      const p = provider.rows.find((x) => x.team.id === r.team.id);
      return { ...r, description: p?.description, team: { ...r.team, badge: r.team.badge ?? p?.team.badge } };
    }),
  };
}

/* ------------------------------------------------------- Matchs d'une équipe */

export function playsIn(m: Pick<Match, "home" | "away">, teamId: string): "home" | "away" | null {
  return m.home.id === teamId ? "home" : m.away.id === teamId ? "away" : null;
}

export type CompetitionGroup = {
  id: string;
  name: string;
  badge?: string;
  category: CompetitionCategory;
  /** Matchs terminés, du plus récent au plus ancien. */
  results: Match[];
  /** Matchs à venir ou en cours, du plus proche au plus lointain. */
  upcoming: Match[];
};

/**
 * Matchs d'une équipe, toutes listes confondues, sans doublon, regroupés par compétition
 * (championnat, coupes d'Europe, coupes nationales, autres).
 */
export function teamMatchesByCompetition(teamId: string, lists: Match[][]): CompetitionGroup[] {
  const byId = new Map<string, Match>();
  for (const list of lists) for (const m of list) if (playsIn(m, teamId) && !byId.has(m.id) && ![...byId.values()].some((x) => sameFixture(x, m))) byId.set(m.id, m);
  const groups = new Map<string, CompetitionGroup>();
  for (const m of byId.values()) {
    const key = m.competition.id || m.competition.name;
    let g = groups.get(key);
    if (!g) {
      g = { id: m.competition.id, name: competitionName(m.competition.name), badge: m.competition.badge, category: competitionCategory(m.competition), results: [], upcoming: [] };
      groups.set(key, g);
    }
    if (m.status === "finished" || m.status === "cancelled" || (m.status === "postponed" && Date.parse(m.kickoff) < Date.now())) g.results.push(m);
    else g.upcoming.push(m);
  }
  const out = [...groups.values()];
  for (const g of out) {
    g.results.sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff));
    g.upcoming.sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  }
  return out.sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.name.localeCompare(b.name, "fr"));
}

/** Dernier match terminé parmi toutes les compétitions. */
export function lastFinished(groups: CompetitionGroup[]): Match | null {
  const all = groups.flatMap((g) => g.results.filter((m) => m.status === "finished"));
  return all.sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff))[0] ?? null;
}

/* ------------------------------------------------------------------ Blessures */

/** Équivalences courantes entre les noms du fournisseur et ceux qu'écrit le briefing. */
const ALIASES: Record<string, string> = {
  "man utd": "manchester united",
  "man united": "manchester united",
  "man city": "manchester city",
  spurs: "tottenham hotspur",
  tottenham: "tottenham hotspur",
  inter: "inter milan",
  internazionale: "inter milan",
  "inter milano": "inter milan",
  milan: "ac milan",
  bayern: "bayern munich",
  "bayern munchen": "bayern munich",
  "fc bayern munchen": "bayern munich",
  "atletico de madrid": "atletico madrid",
  atletico: "atletico madrid",
  barca: "barcelona",
  "fc barcelone": "barcelona",
  barcelone: "barcelona",
  lyonnais: "lyon",
  "borussia dortmund": "dortmund",
  bvb: "dortmund",
  juve: "juventus",
  naples: "napoli",
  "leverkusen": "bayer leverkusen",
  "newcastle": "newcastle united",
  "west ham": "west ham united",
  wolves: "wolverhampton wanderers",
  "brighton": "brighton and hove albion",
};

function plain(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Forme comparable d'un nom d'équipe : sans accents ni casse, mots génériques retirés, alias résolus. */
export function canonicalTeam(name: string): string {
  const p = plain(name);
  const direct = ALIASES[p];
  if (direct) return teamKey(direct) || direct;
  const k = teamKey(name);
  const alias = ALIASES[k];
  return alias ? teamKey(alias) || alias : k || p;
}

export type TeamInjuryState =
  | { kind: "psg"; injuries: Injury[]; checkedAt: string | null }
  | { kind: "published"; entry: TeamInjuries }
  | { kind: "none" };

/**
 * Infirmerie à afficher pour une équipe : celle du PSG publiée dans le briefing, ou l'entrée
 * `football.teamInjuries` correspondante (par identifiant, sinon par nom). Sans entrée, rien n'est
 * déduit : l'état « none » ne veut pas dire que l'équipe n'a aucun blessé.
 */
export function teamInjuryState(
  team: { id: string; name: string },
  briefing: { generatedAt?: string; psg?: { injuries?: Injury[] } | null; football?: { teamInjuries?: TeamInjuries[] } | null } | null,
): TeamInjuryState {
  if (!briefing) return { kind: "none" };
  if (isPsgTeam(team)) {
    return briefing.psg ? { kind: "psg", injuries: briefing.psg.injuries ?? [], checkedAt: briefing.generatedAt ?? null } : { kind: "none" };
  }
  const entries = briefing.football?.teamInjuries ?? [];
  const byId = entries.find((e) => e.teamId && e.teamId === team.id);
  if (byId) return { kind: "published", entry: byId };
  const key = canonicalTeam(team.name);
  const byName = key ? entries.find((e) => canonicalTeam(e.team) === key) : undefined;
  return byName ? { kind: "published", entry: byName } : { kind: "none" };
}

/** Joueurs indisponibles ou incertains d'une infirmerie (pastille du classement). */
export function unavailableCount(injuries: Injury[]): number {
  return injuries.filter((i) => i.status === "out" || i.status === "doubtful").length;
}
