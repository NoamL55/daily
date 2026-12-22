import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MATCH_ID, competitionKey, matchDetail, psgOverview, psgSeasonMatches } from "@/lib/football";
import { clearFootballCache } from "@/lib/football/cache";
import { addMissing, espnSeason, psgEspnMatches, roundName, seasonTtl, parseSeason, parseMatch } from "@/lib/football/espn";
import { CUPS, FOOTBALL_TABS, competitionCategory, competitionName, cupByKey } from "@/lib/football/leagues";
import { PSG_TEAM_ID } from "@/lib/football/season";
import type { Match } from "@/lib/football/types";

/* Réponses réelles du flux public d'ESPN, enregistrées le 22/12/2026 et réduites aux champs lus. */
const raw = (name: string) => readFileSync(path.join(__dirname, "..", "fixtures", "espn", `${name}.json`), "utf8");
const json = (name: string) => JSON.parse(raw(name));
const cdf = cupByKey("coupe-de-france")!;

function serve(up = true) {
  const files: Record<string, string> = { "fra.coupe_de_france": "coupe-de-france-2026", "fra.super_cup": "trophee-2026", "uefa.super_cup": "supercoupe-europe-2026", "fifa.intercontinental_cup": "intercontinentale-2026" };
  const mock = vi.fn(async (url: string) => {
    if (!up || !url.includes("espn.com")) return new Response("{}", { status: 404 });
    if (url.includes("/summary")) return new Response(raw("match-psg"));
    const code = Object.keys(files).find((c) => url.includes(`/${c}/`));
    return new Response(code && url.includes("dates=2026") ? raw(files[code]) : '{"events":[]}');
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

beforeEach(() => {
  clearFootballCache();
  vi.useFakeTimers({ now: new Date("2026-12-22T15:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("coupes et trophées", () => {
  it("la Ligue 2 laisse sa place à la Coupe de France, les coupes demandées sont là", () => {
    const names = FOOTBALL_TABS.map((t) => t.name);
    expect(names).not.toContain("Ligue 2");
    expect(names).toEqual(expect.arrayContaining(["Coupe de France", "Trophée des champions", "Supercoupe d'Europe", "Coupe intercontinentale", "Coupe du Roi", "Supercoupe d'Espagne"]));
    expect(FOOTBALL_TABS.every(Boolean)).toBe(true);
    expect(new Set(CUPS.map((c) => c.id)).size).toBe(CUPS.length);
  });

  it("lit les 32es de finale : tours en français, tirs au but, PSG reconnu, autre saison écartée", () => {
    const list = parseSeason(json("coupe-de-france-2026"), cdf, "2026-2027");
    expect(list.filter((m) => m.competition.round === "32es de finale")).toHaveLength(32);
    expect(list.some((m) => m.competition.round === "7e tour")).toBe(true);
    const psg = list.filter((m) => m.home.id === PSG_TEAM_ID || m.away.id === PSG_TEAM_ID);
    expect(psg).toHaveLength(1); // le match de janvier 2026 appartient à la saison précédente
    expect(psg[0]).toMatchObject({ home: { name: "Saint-Pierre Milizac" }, score: { home: 0, away: 6 }, status: "finished" });
    const lyon = list.find((m) => m.home.name === "Lyon")!;
    expect(lyon).toMatchObject({ score: { home: 2, away: 2 }, penalties: { home: 4, away: 1 } });
  });

  it("tour inconnu : absent, jamais deviné", () => {
    expect(roundName("eighth-round")).toBe("8e tour");
    expect(roundName(" Round of 64")).toBe("32es de finale");
    expect(roundName("2026-uefa-super-cup")).toBe("Finale");
    expect(roundName("mystery")).toBeUndefined();
  });

  it("réponse illisible : erreur affichable, pas de liste vide trompeuse", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"code":400}')));
    const r = await espnSeason(cdf, "2026-2027");
    expect(r.stale).toBe(true);
    expect(r.error).toBeTruthy();
  });

  it("noms, catégories et filtres : chaque trophée a le sien", () => {
    const m = (name: string) => ({ competition: { id: "", name } });
    expect(competitionName("UEFA Super Cup")).toBe("Supercoupe d'Europe");
    expect(competitionName("FIFA Intercontinental Cup")).toBe("Coupe intercontinentale");
    expect([competitionKey(m("UEFA Super Cup")), competitionKey(m("Supercoupe d'Europe")), competitionKey(m("Coupe intercontinentale")), competitionKey(m("Trophée des champions"))]).toEqual(["usc", "usc", "ic", "tdc"]);
    expect(competitionCategory({ id: "espn-esp.copa_del_rey", name: "Coupe du Roi" })).toBe("cup");
    expect(competitionCategory({ id: "espn-uefa.super_cup", name: "Supercoupe d'Europe" })).toBe("europe");
  });

  it("rafraîchissement : une minute en direct, douze heures loin d'un match", () => {
    const match = (status: Match["status"], hours: number) => ({ status, kickoff: new Date(Date.now() + hours * 3600_000).toISOString() }) as Match;
    expect(seasonTtl([match("live", -1)])).toBe(60_000);
    expect(seasonTtl([match("scheduled", 2)])).toBe(120_000);
    expect(seasonTtl([match("finished", -400)])).toBe(12 * 3600_000);
  });
});

describe("matchs de coupe du PSG", () => {
  it("la saison contient Coupe de France, Trophée, Supercoupe d'Europe et Intercontinentale", async () => {
    serve();
    const s = await psgSeasonMatches("2026-2027");
    expect(s.matches.map((m) => competitionKey(m))).toEqual(["usc", "tdc", "ic", "cdf"]);
  });

  it("les derniers matchs les reprennent, sans doublon avec l'autre fournisseur", async () => {
    serve();
    const { last } = await psgOverview();
    expect(last.value.map((m) => m.competition.name)).toEqual(["Supercoupe d'Europe", "Trophée des champions", "Coupe intercontinentale", "Coupe de France"]);
    const same = { ...last.value[3], id: "99", provider: "thesportsdb" as const, home: { id: "7", name: "Plouzané" } };
    expect(addMissing([same], [last.value[3]])).toHaveLength(1);
  });

  it("la saison entière est lue une fois, puis seul le mois en cours est rafraîchi", async () => {
    const mock = serve();
    await espnSeason(cdf, "2026-2027");
    expect(mock.mock.calls.map(([u]) => u.match(/dates=(\d+)/)![1])).toEqual(["2026", "2027"]);
    vi.setSystemTime(new Date("2026-12-22T16:30:00Z"));
    const r = await espnSeason(cdf, "2026-2027");
    expect(mock.mock.calls.at(-1)![0]).toContain("dates=202612&");
    expect(mock).toHaveBeenCalledTimes(3);
    expect(r.value.length).toBeGreaterThan(32);
  });

  it("pendant un match du PSG, seul le mois en cours est relu", async () => {
    const mock = serve();
    const all = await psgEspnMatches("2026-2027");
    expect(all).toHaveLength(4);
    const played = mock.mock.calls.length;
    vi.setSystemTime(new Date("2027-01-09T18:30:00Z"));
    all.push({ ...all[3], id: "espn-coupe-de-france-1", kickoff: "2027-01-09T20:00:00.000Z", status: "scheduled", score: undefined });
    expect(await psgEspnMatches("2026-2027")).toHaveLength(5);
    const recent = mock.mock.calls.slice(played).map(([u]) => u);
    expect(recent).toHaveLength(6);
    expect(recent.every((u) => u.includes("dates=202701&"))).toBe(true);
  });

  it("ESPN en panne : le reste continue", async () => {
    serve(false);
    const s = await psgSeasonMatches("2026-2027");
    expect(s.matches).toEqual([]);
    expect(s.sources.find((x) => x.key === "ic")?.error).toBeTruthy();
  });

  it("page du match : six buts, deux compositions, entrant et sortant dans le bon ordre", async () => {
    serve();
    const id = "espn-coupe-de-france-401937577";
    expect(MATCH_ID.test(id)).toBe(true);
    expect(MATCH_ID.test("espn-../../x-1")).toBe(false);
    const { value } = await matchDetail(id);
    expect(value!.events.filter((e) => ["goal", "penalty-goal", "own-goal"].includes(e.kind))).toHaveLength(6);
    expect(value!.events.find((e) => e.kind === "goal")).toMatchObject({ player: "Maghnes Akliouche", minute: 15, side: "away" });
    expect(value!.events.find((e) => e.kind === "substitution")).toMatchObject({ player: "Nzaba Lungituka", related: "Yanis Héry", side: "home" });
    expect(value!.lineups.map((l) => l.players.filter((p) => !p.substitute).length)).toEqual([11, 11]);
    expect(value!.stats.find((s) => s.key === "possessionPct")).toMatchObject({ home: 28.9, unit: "%" });
    expect(parseMatch({}, cdf)).toBeNull();
  });
});
