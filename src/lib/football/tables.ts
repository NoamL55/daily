import "server-only";
import { recordRun } from "@/lib/service-runs";
import { configureLimiter, limitedFetch } from "./cache";
import { LEAGUES } from "./leagues";
import { teamKey } from "./season";
import type { Match, Standing, StandingRow, TeamRef } from "./types";

/**
 * Classements complets (toutes les équipes) en un seul appel, par compétition. L'offre gratuite de TheSportsDB ne
 * publie que les 5 premières places et rien pour les coupes d'Europe. Le flux public d'ESPN n'a pas de documentation
 * officielle : il peut changer ou s'arrêter, donc TheSportsDB et le classement calculé restent en secours.
 */
const ID = "espn";
configureLimiter(ID, 40);
export const TABLE_SOURCE = { name: "ESPN", url: "https://www.espn.com/soccer/standings" } as const;

const codeOf = (leagueId: string) => LEAGUES.find((l) => l.id === leagueId)?.code;
export const hasFullTable = (leagueId: string) => codeOf(leagueId) !== undefined;

type Stat = { name?: string; value?: number };
type Entry = { team?: { id?: string; displayName?: string; shortDisplayName?: string; abbreviation?: string; logos?: Array<{ href?: string }> }; note?: { description?: string }; stats?: Stat[] };
type Raw = { children?: Array<{ standings?: { season?: number; entries?: Entry[] } }> };

/** Lit la réponse ; null si la saison ne correspond pas ou si une ligne est incomplète (jamais de valeur devinée). */
export function parseTable(json: unknown, leagueId: string, season: string): Standing | null {
  const table = (json as Raw | null)?.children?.[0]?.standings;
  if (!table?.entries?.length || String(table.season) !== season.slice(0, 4)) return null;
  const rows: StandingRow[] = [];
  for (const e of table.entries) {
    const v = (name: string) => e.stats?.find((s) => s.name === name)?.value;
    const [rank, played, points] = [v("rank"), v("gamesPlayed"), v("points")];
    if (!e.team?.displayName || rank === undefined || played === undefined || points === undefined) return null;
    rows.push({
      rank, played, points,
      team: { id: `espn-${e.team.id}`, name: e.team.displayName, short: e.team.abbreviation, badge: e.team.logos?.[0]?.href },
      won: v("wins"), drawn: v("ties"), lost: v("losses"), goalsFor: v("pointsFor"), goalsAgainst: v("pointsAgainst"), goalDiff: v("pointDifferential"),
      description: e.note?.description,
    });
  }
  return { competition: { id: leagueId, name: LEAGUES.find((l) => l.id === leagueId)?.name ?? "Classement" }, season, rows: rows.sort((a, b) => a.rank - b.rank) };
}

export async function fetchTable(leagueId: string, season: string): Promise<Standing | null> {
  const code = codeOf(leagueId);
  if (!code) return null;
  try {
    const res = await limitedFetch(ID, `https://site.api.espn.com/apis/v2/sports/soccer/${code}/standings`, { headers: { Accept: "application/json" } });
    const standing = parseTable(await res.json(), leagueId, season);
    if (!standing) throw new Error("Classement incomplet ou d'une autre saison");
    void recordRun("espn", true);
    return standing;
  } catch (error) {
    void recordRun("espn", false, { error });
    throw error;
  }
}

/** Mêmes clubs, noms différents selon les fournisseurs. */
const ALIASES: Array<[string, string]> = [["wolves", "wolverhampton wanderers"], ["spurs", "tottenham hotspur"], ["internazionale", "inter milan"], ["bayern munich", "bayern munchen"], ["cologne", "koln"], ["athletic", "athletic bilbao"], ["psv", "psv eindhoven"], ["rennais", "rennes"], ["stade rennais", "rennes"], ["red star belgrade", "crvena zvezda"]];
const key = (name: string) => {
  const k = teamKey(name.replace(/&/g, " and ").replace(/[øØ]/g, "o").replace(/[łŁ]/g, "l").replace(/\bSt\.?[ -]/g, "Saint ").replace(/^RB /, "Red Bull ")).replace(/\b(cf|afc|ac|ca|sv|fk|sk|vfl|vfb|tsg|\d+)\b/g, " ").replace(/\s+/g, " ").trim();
  return ALIASES.find(([a]) => a === k)?.[1] ?? k;
};

/** Remplace les clubs d'ESPN par ceux que DAILY connaît déjà (fiche, logo) ; un doute = le club d'ESPN reste. */
export function linkMatches(matches: Match[], known: TeamRef[]): Match[] {
  const teams = [...new Map(matches.flatMap((m) => [m.home, m.away]).map((t) => [t.id, t])).values()];
  const linked = linkTeams({ competition: { id: "", name: "" }, season: "", rows: teams.map((team) => ({ team, rank: 0, played: 0, points: 0 })) }, known);
  const by = new Map(teams.map((t, i) => [t.id, linked.rows[i].team]));
  return matches.map((m) => ({ ...m, home: by.get(m.home.id)!, away: by.get(m.away.id)! }));
}

/**
 * Rattache chaque ligne au club déjà connu de DAILY (fiche, logo, blessés, PSG surligné) et ajoute la forme.
 * D'abord par nom exact, puis par nom contenu dans un seul autre. Un doute = pas de rattachement.
 */
export function linkTeams(standing: Standing, known: TeamRef[], matches: Match[] = []): Standing {
  const teams = [...new Map(known.filter((t) => t.id).map((t) => [t.id, t])).values()];
  const used = new Set<string>();
  const link = new Map<StandingRow, TeamRef>();
  for (const pass of ["exact", "partiel"] as const) {
    for (const r of standing.rows) {
      if (link.has(r)) continue;
      const k = key(r.team.name);
      if (!k) continue;
      const found = teams.filter((t) => {
        if (used.has(t.id)) return false;
        const o = key(t.name);
        return pass === "exact" ? o === k : Boolean(o) && (` ${o} `.includes(` ${k} `) || ` ${k} `.includes(` ${o} `));
      });
      if (found.length !== 1) continue;
      link.set(r, found[0]);
      used.add(found[0].id);
    }
  }
  return {
    ...standing,
    rows: standing.rows.map((r) => {
      const t = link.get(r);
      if (!t) return r;
      const form = matches
        .filter((m) => m.competition.id === standing.competition.id && m.status === "finished" && m.score && (m.home.id === t.id || m.away.id === t.id))
        .sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff))
        .slice(-5)
        .map((m) => {
          const d = (m.score!.home - m.score!.away) * (m.home.id === t.id ? 1 : -1);
          return d > 0 ? ("W" as const) : d < 0 ? ("L" as const) : ("D" as const);
        });
      return { ...r, team: { ...t, badge: t.badge ?? r.team.badge }, ...(form.length ? { form } : {}) };
    }),
  };
}
