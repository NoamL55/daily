import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearFootballCache } from "@/lib/football/cache";
import { leagueData, teamData } from "@/lib/football/explore";
import { canonicalTeam, compareStandings, competitionCategory, computeStandings, groupByRound, lastFinished, leagueByKey, roundsToLoad, teamInjuryState, teamMatchesByCompetition, unavailableCount } from "@/lib/football/leagues";
import { mapMatch, mapTeam } from "@/lib/football/thesportsdb";
import { InjurySchema, type TeamInjuries } from "@/lib/schema/briefing";
import type { Match, Standing } from "@/lib/football/types";

/* Fixtures réelles enregistrées le 21/12/2026 avec la clé gratuite « 123 » de TheSportsDB. */
const raw = (name: string) => readFileSync(path.join(__dirname, "..", "fixtures", "thesportsdb", `${name}.json`), "utf8");
const json = (name: string) => JSON.parse(raw(name)) as Record<string, Array<Record<string, string | null>> | null>;
const events = (name: string): Match[] => {
  const d = json(name);
  return (d.events ?? d.results ?? []).map(mapMatch);
};

const ARSENAL = "133604";
const L1 = leagueByKey("ligue-1");
const PL = leagueByKey("premier-league");

/** Faux fournisseur : chaque adresse est servie par la fonction qui la reconnaît (404 sinon). */
function mockFetch(route: (url: string) => string | { status: number } | null) {
  return vi.fn(async (url: string) => {
    const hit = route(url);
    if (hit === null) return new Response("{}", { status: 404 });
    if (typeof hit !== "string") return new Response("", { status: hit.status });
    return new Response(hit, { status: 200, headers: { "content-type": "application/json" } });
  });
}

/** Journées 1 à 14 de Ligue 1, enregistrées en un seul fichier, redécoupées par journée. */
function ligue1Round(r: number): string {
  const all = json("rounds-ligue1-2026-2027-1-14").events ?? [];
  return JSON.stringify({ events: all.filter((e) => e.intRound === String(r)) });
}

const injury = (over: Record<string, unknown> = {}) =>
  InjurySchema.parse({ id: "i1", player: "Joueur de test", lastUpdate: "Point de test", status: "out", confirmation: "official", source: { name: "Source de test", url: "https://example.com/" }, ...over });

beforeEach(() => clearFootballCache());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("classement calculé à partir des journées", () => {
  const matches = events("rounds-ligue1-2026-2027-1-14");
  const computed = computeStandings(matches, { id: L1.id, name: L1.name }, "2026-2027");
  const provider: Standing = { competition: { id: L1.id, name: "Ligue 1" }, season: "2026-2027", rows: (json("table").table ?? []).map((x) => ({ rank: Number(x.intRank), team: { id: String(x.idTeam), name: String(x.strTeam) }, played: Number(x.intPlayed), points: Number(x.intPoints) })) };

  it("compte les 18 équipes et 14 journées, 126 matchs terminés", () => {
    expect(computed.standing.rows).toHaveLength(18);
    expect(computed.rounds).toBe(14);
    expect(computed.matches).toBe(126);
    expect(computed.standing.rows.every((r) => r.played === 14)).toBe(true);
    expect(computed.standing.rows.map((r) => r.rank)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
  });

  it("concorde avec les 5 premières places publiées par le fournisseur", () => {
    expect(provider.rows).toHaveLength(5);
    const check = compareStandings(provider, computed.standing);
    expect(check.compared).toBe(5);
    expect(check.mismatches).toEqual([]);
    expect(computed.standing.rows.slice(0, 5).map((r) => r.team.name)).toEqual(provider.rows.map((r) => r.team.name));
  });

  it("départage à égalité de points par la différence de buts", () => {
    const tied = computed.standing.rows.filter((r) => r.points === computed.standing.rows[3].points);
    expect(tied.length).toBeGreaterThan(1);
    for (let i = 1; i < tied.length; i++) expect(tied[i - 1].goalDiff!).toBeGreaterThanOrEqual(tied[i].goalDiff!);
  });

  it("signale un écart avec le fournisseur", () => {
    const altered: Standing = { ...provider, rows: provider.rows.map((r, i) => (i === 0 ? { ...r, points: r.points + 3 } : r)) };
    const check = compareStandings(altered, computed.standing);
    expect(check.mismatches).toHaveLength(1);
    expect(check.mismatches[0].team).toBe(provider.rows[0].team.name);
  });

  it("n'ajoute aucun point pour un match non terminé", () => {
    const live = events("round-4328-16");
    const t = computeStandings(live, { id: PL.id, name: PL.name }, "2026-2027");
    expect(t.matches).toBe(9);
    const villa = t.standing.rows.find((r) => r.team.name === "Aston Villa")!;
    expect(villa.played).toBe(0);
  });
});

describe("regroupement et ordre de lecture des journées", () => {
  it("lit la journée en cours, les suivantes, puis les précédentes", () => {
    expect(roundsToLoad(PL, 16)).toEqual([16, 17, 18, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(roundsToLoad(leagueByKey("ligue-des-champions"), 8)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it("groupe par journée, la plus récente d'abord", () => {
    const groups = groupByRound([...events("round-4328-17"), ...events("round-4328-16")], "desc");
    expect(groups.map((g) => g.label)).toEqual(["Journée 17", "Journée 16"]);
    expect(groups[1].matches).toHaveLength(10);
    const times = groups[1].matches.map((m) => Date.parse(m.kickoff));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it("revient à la première compétition pour une clé inconnue", () => {
    expect(leagueByKey("inconnue").key).toBe("ligue-1");
  });
});

describe("matchs d'une équipe par compétition", () => {
  const lists = [events("last-133604"), events("next-133604"), events("round-4328-16"), events("round-4328-17"), events("round-4480-6")];
  const groups = teamMatchesByCompetition(ARSENAL, lists);

  it("fusionne sans doublon et sépare championnat et coupe d'Europe", () => {
    expect(groups.map((g) => [g.name, g.category])).toEqual([
      ["Premier League", "league"],
      ["Ligue des champions", "europe"],
    ]);
    expect(groups[0].results.map((m) => m.id)).toEqual(["2494152"]);
    expect(groups[0].upcoming.map((m) => m.id)).toEqual(["2494165"]);
    expect(groups[1].results.map((m) => `${m.home.name} ${m.score?.home}-${m.score?.away} ${m.away.name}`)).toEqual(["Arsenal 2-4 Real Madrid"]);
  });

  it("donne le dernier match terminé, toutes compétitions confondues", () => {
    expect(lastFinished(groups)?.id).toBe("2494152");
  });

  it("range les coupes nationales à part", () => {
    expect(competitionCategory({ id: "4482", name: "FA Cup" })).toBe("cup");
    expect(competitionCategory({ id: "4484", name: "Coupe de France" })).toBe("cup");
    expect(competitionCategory({ id: "4480", name: "UEFA Champions League" })).toBe("europe");
  });

  it("lit la fiche d'équipe et ses compétitions", () => {
    const t = mapTeam((json("team-133604").teams ?? [])[0]);
    expect(t).toMatchObject({ id: ARSENAL, name: "Arsenal", stadium: "Emirates Stadium" });
    expect(t.leagues.map((l) => l.id).slice(0, 4)).toEqual(["4328", "4482", "4570", "4480"]);
    expect(t.injuries).toBeUndefined();
  });
});

describe("blessures", () => {
  const entry = (over: Partial<TeamInjuries>): TeamInjuries => ({ team: "Manchester City", checkedAt: "2026-12-21T07:00:00Z", injuries: [], ...over });

  it("sans entrée publiée : état « none », jamais une liste vide", () => {
    expect(teamInjuryState({ id: ARSENAL, name: "Arsenal" }, { football: { teamInjuries: [entry({})] } })).toEqual({ kind: "none" });
    expect(teamInjuryState({ id: ARSENAL, name: "Arsenal" }, null)).toEqual({ kind: "none" });
  });

  it("rapproche par identifiant, puis par nom sans accents ni casse, avec alias", () => {
    const byId = teamInjuryState({ id: ARSENAL, name: "Arsenal FC" }, { football: { teamInjuries: [entry({ team: "Les Gunners", teamId: ARSENAL })] } });
    expect(byId.kind).toBe("published");
    const byAlias = teamInjuryState({ id: "133613", name: "Manchester City" }, { football: { teamInjuries: [entry({ team: "Man City" })] } });
    expect(byAlias.kind).toBe("published");
    const accents = teamInjuryState({ id: "1", name: "Atlético Madrid" }, { football: { teamInjuries: [entry({ team: "ATLETICO DE MADRID" })] } });
    expect(accents.kind).toBe("published");
    expect(canonicalTeam("Manchester United")).not.toBe(canonicalTeam("Manchester City"));
  });

  it("une entrée vide reste distincte d'une absence d'entrée", () => {
    const s = teamInjuryState({ id: "133613", name: "Manchester City" }, { football: { teamInjuries: [entry({})] } });
    expect(s).toMatchObject({ kind: "published", entry: { injuries: [] } });
  });

  it("le PSG utilise l'infirmerie du briefing", () => {
    const s = teamInjuryState({ id: "133714", name: "Paris SG" }, { generatedAt: "2026-12-21T06:00:00Z", psg: { injuries: [injury(), injury({ id: "i2", status: "available" })] } });
    expect(s.kind).toBe("psg");
    if (s.kind === "psg") expect(unavailableCount(s.injuries)).toBe(1);
  });
});

describe("données du fournisseur (appels simulés)", () => {
  it("Ligue 1 : journées toutes lues, classement complet calculé et concordant", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch((url) => {
        if (url.includes("lookuptable.php")) return raw("table");
        if (url.includes("eventspastleague.php")) return JSON.stringify({ events: [(json("rounds-ligue1-2026-2027-1-14").events ?? []).filter((e) => e.intRound === "14").pop()] });
        if (url.includes("eventsnextleague.php")) return JSON.stringify({ events: [(json("round-ligue1-2026-2027-15").events ?? [])[0]] });
        const r = url.match(/eventsround\.php\?id=4334&r=(\d+)/);
        if (r) return Number(r[1]) <= 14 ? ligue1Round(Number(r[1])) : raw("round-ligue1-2026-2027-15");
        return null;
      }),
    );
    const d = await leagueData(L1, 20, "2026-2027");
    expect(d.currentRound).toBe(14);
    expect(d.table.kind).toBe("computed");
    if (d.table.kind === "computed") {
      expect(d.table.standing.rows).toHaveLength(18);
      expect(d.table.check.mismatches).toEqual([]);
      expect(d.table.standing.rows[0].description).toBeTruthy();
    }
  });

  it("Premier League : budget limité, classement partiel annoncé", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch((url) => {
        if (url.includes("lookuptable.php")) return raw("table-4328");
        if (url.includes("eventspastleague.php")) return raw("past-4328");
        if (url.includes("eventsnextleague.php")) return raw("next-4328");
        if (url.includes("eventsround.php?id=4328&r=16")) return raw("round-4328-16");
        if (url.includes("eventsround.php?id=4328&r=17")) return raw("round-4328-17");
        if (url.includes("eventsround.php")) return JSON.stringify({ events: null });
        return null;
      }),
    );
    const d = await leagueData(PL, 3, "2026-2027");
    expect(d.currentRound).toBe(16);
    expect(d.table.kind).toBe("partial");
    if (d.table.kind === "partial") {
      expect(d.table.standing?.rows).toHaveLength(5);
      expect(d.table.needed).toBe(16);
    }
    expect(d.rounds.deferred).toBeGreaterThan(0);
    expect(d.matches.some((m) => m.status === "live")).toBe(true);
  });

  it("limite atteinte : données en cache servies et marquées", async () => {
    vi.stubGlobal("fetch", mockFetch(() => ({ status: 429 })));
    const d = await leagueData(PL, 3, "2026-2027");
    expect(d.freshness.stale).toBe(true);
    expect(d.matches).toEqual([]);
  });

  it("saison complète d'ESPN : une journée refusée par TheSportsDB n'alerte pas, un classement refusé si", async () => {
    const espn = readFileSync(path.join(__dirname, "..", "fixtures", "espn", "coupe-de-france-2026.json"), "utf8");
    const serve = (table: boolean) =>
      mockFetch((url) => {
        if (url.includes("scoreboard")) return url.includes("dates=2026") ? espn : '{"events":[]}';
        if (url.includes("espn.com")) return null;
        if (table && url.includes("lookuptable.php")) return raw("table");
        return { status: 429 };
      });
    const f = serve(true);
    vi.stubGlobal("fetch", f);
    const d = await leagueData(L1, 3, "2026-2027");
    expect(d.complete).toBe(true);
    expect(d.freshness).toMatchObject({ stale: false, error: undefined });
    clearFootballCache();
    vi.stubGlobal("fetch", serve(false));
    expect((await leagueData(L1, 3, "2026-2027")).freshness.stale).toBe(true);
  });

  it("équipe introuvable : null ; identifiant invalide : null sans appel", async () => {
    const f = mockFetch((url) => (url.includes("lookupteam.php") ? JSON.stringify({ teams: null }) : null));
    vi.stubGlobal("fetch", f);
    expect(await teamData("999999999")).toBeNull();
    const calls = f.mock.calls.length;
    expect(await teamData("abc")).toBeNull();
    expect(f.mock.calls.length).toBe(calls);
  });

  it("fiche d'Arsenal : matchs par compétition et position annoncée", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch((url) => {
        if (url.includes("lookupteam.php")) return raw("team-133604");
        if (url.includes("eventslast.php")) return raw("last-133604");
        if (url.includes("eventsnext.php")) return raw("next-133604");
        if (url.includes("lookuptable.php")) return raw("table-4328");
        if (url.includes("eventspastleague.php")) return raw("past-4328");
        if (url.includes("eventsnextleague.php")) return raw("next-4328");
        if (url.includes("eventsround.php?id=4328&r=16")) return raw("round-4328-16");
        if (url.includes("eventsround.php?id=4328&r=17")) return raw("round-4328-17");
        if (url.includes("eventsround.php")) return JSON.stringify({ events: null });
        return null;
      }),
    );
    const d = await teamData(ARSENAL);
    expect(d?.team?.name).toBe("Arsenal");
    expect(d?.groups[0]).toMatchObject({ name: "Premier League", category: "league" });
    expect(d?.known).toBe(2);
    // Classement partiel : la position vient des 5 lignes publiées par le fournisseur.
    expect(d?.position).toEqual({ rank: 1, of: 20, source: "partial" });
  });
});
