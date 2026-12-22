/**
 * Modèle football indépendant du fournisseur. Chaque fournisseur (TheSportsDB, football-data.org,
 * API-Football…) traduit ses réponses vers ces types. Un champ absent = donnée non fournie :
 * l'interface ne l'invente jamais.
 */

/** « briefing » : match publié dans le briefing quotidien, converti vers le modèle commun. */
export type ProviderId = "thesportsdb" | "football-data" | "api-football" | "espn" | "briefing";

export type TeamRef = { id: string; name: string; short?: string; badge?: string };

export type MatchStatus = "scheduled" | "live" | "halftime" | "finished" | "postponed" | "cancelled" | "unknown";

export type MatchEventKind = "goal" | "own-goal" | "penalty-goal" | "penalty-missed" | "yellow" | "second-yellow" | "red" | "substitution" | "var" | "kickoff" | "halftime" | "fulltime" | "other";

export type MatchEvent = {
  id: string;
  minute?: number;
  extraMinute?: number;
  kind: MatchEventKind;
  side: "home" | "away";
  player?: string;
  playerId?: string;
  related?: string; /** Passeur, ou joueur sortant pour un remplacement */
  detail?: string;
  photo?: string;
};

export type LineupPlayer = {
  id?: string;
  name: string;
  number?: number;
  position?: string;
  /** Ligne sur le terrain (1 = gardien) et colonne, si le fournisseur les donne. */
  grid?: { row: number; col: number };
  photo?: string;
  captain?: boolean;
  rating?: number;
  substitute: boolean;
};

export type Lineup = {
  side: "home" | "away";
  team: TeamRef;
  formation?: string;
  coach?: string;
  players: LineupPlayer[];
  /** false = composition probable ; true = officielle (publiée par le fournisseur après annonce). */
  confirmed: boolean;
};

export type MatchStat = { key: string; label: string; home: number | null; away: number | null; unit?: string };

export type Match = {
  id: string;
  provider: ProviderId;
  competition: { id: string; name: string; badge?: string; round?: string; season?: string };
  kickoff: string; // ISO
  /** Jour connu, heure pas encore fixée : l'heure de `kickoff` ne doit pas être affichée. */
  timeUnknown?: boolean;
  venue?: string;
  city?: string;
  referee?: string;
  home: TeamRef;
  away: TeamRef;
  status: MatchStatus;
  minute?: number;
  score?: { home: number; away: number };
  halftime?: { home: number; away: number };
  extraTime?: { home: number; away: number };
  penalties?: { home: number; away: number };
  thumbnail?: string;
  video?: string; /** Résumé vidéo officiel fourni par le fournisseur (lien), s'il existe */
};

export type MatchDetail = Match & { events: MatchEvent[]; lineups: Lineup[]; stats: MatchStat[]; playerOfTheMatch?: string };

export type StandingRow = {
  rank: number;
  team: TeamRef;
  played: number;
  won?: number;
  drawn?: number;
  lost?: number;
  goalsFor?: number;
  goalsAgainst?: number;
  goalDiff?: number;
  points: number;
  form?: Array<"W" | "D" | "L">;
  description?: string;
};

export type Standing = { competition: { id: string; name: string; badge?: string }; season: string; group?: string; rows: StandingRow[] };

export type SquadPlayer = {
  id: string;
  name: string;
  position?: string;
  number?: number;
  nationality?: string;
  birthDate?: string;
  photo?: string;
  height?: string;
  description?: string;
};

/** Absent signalé par un fournisseur de blessures (aucun fournisseur gratuit vérifié ne les donne aujourd'hui). */
export type TeamInjury = { player: string; playerId?: string; reason?: string; status?: "out" | "doubtful"; expectedReturn?: string };

export type TeamInfo = {
  id: string;
  name: string;
  short?: string;
  badge?: string;
  stadium?: string;
  location?: string;
  founded?: number;
  /** Compétitions déclarées par le fournisseur, championnat en premier. */
  leagues: Array<{ id: string; name: string }>;
  /** Rempli seulement par un fournisseur qui publie les blessures ; absent = information non fournie. */
  injuries?: TeamInjury[];
};

/** Métadonnées de fraîcheur jointes à chaque réponse : l'interface affiche toujours d'où et de quand vient la donnée. */
export type Freshness = { provider: ProviderId; fetchedAt: string; stale: boolean; error?: string };

export type Result<T> = { data: T; freshness: Freshness } | { data: null; freshness: Freshness };

export interface FootballDataProvider {
  readonly id: ProviderId;
  readonly label: string;
  readonly attribution: { name: string; url: string };
  teamId(team: "psg"): string;
  nextMatches(teamId: string): Promise<Match[]>;
  lastMatches(teamId: string): Promise<Match[]>;
  seasonMatches(leagueId: string, season: string): Promise<Match[]>;
  /** Matchs d'une journée de championnat, si le fournisseur sait les donner. */
  roundMatches?(leagueId: string, season: string, round: number): Promise<Match[]>;
  /** Derniers et prochains matchs d'une compétition (la clé gratuite de TheSportsDB n'en renvoie qu'un). */
  leagueLast?(leagueId: string): Promise<Match[]>;
  leagueNext?(leagueId: string): Promise<Match[]>;
  /** Fiche d'une équipe (null si introuvable). */
  team?(teamId: string): Promise<TeamInfo | null>;
  match(matchId: string): Promise<MatchDetail | null>;
  standings(leagueId: string, season: string): Promise<Standing | null>;
  squad(teamId: string): Promise<SquadPlayer[]>;
  player(playerId: string): Promise<SquadPlayer | null>;
}
