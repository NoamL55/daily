import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearFootballCache } from "@/lib/football/cache";
import { mapMatch } from "@/lib/football/thesportsdb";
import { psgSeasonMatches, roundCount } from "@/lib/football";
import { briefingToMatch, competitionKey, filterSeason, mergeSeason, providerSeason, psgOutcome, seasonOfDate, summarize, teamKey, type SeasonMatch } from "@/lib/football/season";
import { mergeTransfers, sortByProgress } from "@/lib/football/transfers";
import type { Match as BriefingMatch, Transfer } from "@/lib/schema/briefing";
import type { Match } from "@/lib/football/types";

/* Fixtures réelles enregistrées le 21/12/2026 avec la clé gratuite « 123 » de TheSportsDB. */
const fx = (name: string) => readFileSync(path.join(__dirname, "..", "fixtures", "thesportsdb", `${name}.json`), "utf8");
const events = (name: string): Match[] => (JSON.parse(fx(name)).events ?? JSON.parse(fx(name)).results ?? []).map(mapMatch);

function mockFetch(routes: Record<string, string>) {
  return vi.fn(async (url: string) => {
    const hit = Object.entries(routes).find(([k]) => url.includes(k));
    return new Response(hit ? hit[1] : "{}", { status: hit ? 200 : 404, headers: { "content-type": "application/json" } });
  });
}

const briefingMatch = (over: Partial<BriefingMatch>): BriefingMatch => ({
  id: "b1",
  competition: "Ligue 1",
  kickoff: "2027-01-03T19:45:00+01:00",
  home: { name: "RC Lens" },
  away: { name: "Paris Saint-Germain" },
  status: "scheduled",
  source: { name: "Source de test", url: "https://example.com/" },
  ...over,
});

beforeEach(() => clearFootballCache());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("saison du PSG : fixtures réelles", () => {
  it("la clé gratuite coupe la saison à 15 rencontres : seuls 2 matchs du PSG en Ligue 1", () => {
    const l1 = events("season-ligue1-2026-2027");
    expect(l1).toHaveLength(15);
    const psg = mergeSeason([{ origin: "saison", matches: l1 }]);
    expect(psg.map((m) => `${m.home.name} ${m.score?.home}-${m.score?.away} ${m.away.name}`)).toEqual(["Rennes 2-2 Paris Saint-Germain", "Lille 2-2 Paris Saint-Germain"]);
    expect(roundCount(l1)).toBe(34);
  });

  it("Trophée des champions : saison au format année, compétition reconnue", () => {
    const tdc = events("season-tdc-2026");
    expect(tdc).toHaveLength(1);
    expect(competitionKey(tdc[0])).toBe("tdc");
    expect(psgOutcome(tdc[0])).toBe("L");
    expect(providerSeason("2026-2027", "year")).toBe("2026");
    expect(providerSeason("2026-2027", "split")).toBe("2026-2027");
  });

  it("une journée entière est renvoyée par eventsround.php (9 matchs)", () => {
    const round = events("round-ligue1-2026-2027-15");
    expect(round).toHaveLength(9);
    expect(round.find((m) => m.away.name === "Paris Saint-Germain")?.status).toBe("scheduled");
  });

  it("aucun match du PSG dans les 15 premières rencontres de la Ligue des champions (tours préliminaires)", () => {
    expect(mergeSeason([{ origin: "saison", matches: events("season-ucl-2026-2027") }])).toHaveLength(0);
  });
});

describe("fusion sans doublon", () => {
  const next = events("next");
  it("même match (date à un jour près, mêmes équipes) : une seule entrée, origines cumulées", () => {
    const merged = mergeSeason([
      { origin: "prochains", matches: next },
      { origin: "briefing", matches: [briefingToMatch(briefingMatch({}))] },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].provider).toBe("thesportsdb");
    expect(merged[0].origins).toEqual(["prochains", "briefing"]);
    expect(merged[0].briefingSource?.name).toBe("Source de test");
  });

  it("dates éloignées de plus d'un jour ou équipes inversées : deux matchs distincts", () => {
    const later = briefingToMatch(briefingMatch({ id: "b2", kickoff: "2027-01-06T20:00:00+01:00" }));
    const reversed = briefingToMatch(briefingMatch({ id: "b3", home: { name: "Paris Saint-Germain" }, away: { name: "RC Lens" } }));
    const merged = mergeSeason([{ origin: "prochains", matches: next }, { origin: "briefing", matches: [later, reversed] }]);
    expect(merged).toHaveLength(3);
    expect(merged.filter((m) => m.provider === "briefing").every((m) => m.origins.join() === "briefing")).toBe(true);
  });

  it("un match sans le PSG est ignoré ; un match du briefing à venir n'a pas de score", () => {
    const other = briefingToMatch(briefingMatch({ id: "b4", home: { name: "Lyon" }, away: { name: "Marseille" } }));
    expect(mergeSeason([{ origin: "briefing", matches: [other] }])).toHaveLength(0);
    const scheduled = briefingToMatch(briefingMatch({ score: { home: 1, away: 0 } }));
    expect(scheduled.score).toBeUndefined();
  });

  it("noms d'équipes normalisés", () => {
    expect(teamKey("Olympique de Marseille")).toBe("marseille");
    expect(teamKey("RC Lens")).toBe(teamKey("Lens"));
    expect(seasonOfDate("2026-08-16T19:00:00Z")).toBe("2026-2027");
    expect(seasonOfDate("2026-01-08T19:00:00Z")).toBe("2025-2026");
  });
});

describe("bilan, série et filtres", () => {
  const base = { provider: "thesportsdb" as const, competition: { id: "4334", name: "French Ligue 1" }, origins: ["saison" as const] };
  const psg = { id: "133714", name: "Paris Saint-Germain" };
  const m = (id: string, day: string, home: boolean, us: number, them: number): SeasonMatch => ({
    ...base,
    id,
    kickoff: `2026-${day}T20:00:00Z`,
    home: home ? psg : { id: "1", name: "Adversaire" },
    away: home ? { id: "1", name: "Adversaire" } : psg,
    status: "finished",
    score: home ? { home: us, away: them } : { home: them, away: us },
  });
  const list = [m("1", "08-10", true, 0, 1), m("2", "08-17", false, 2, 2), m("3", "08-24", true, 3, 0), m("4", "08-31", false, 1, 0), { ...m("5", "09-07", true, 0, 0), status: "scheduled" as const, score: undefined }];

  it("bilan V-N-D, buts, série en cours et invincibilité", () => {
    const s = summarize(list);
    expect(s).toMatchObject({ played: 4, won: 2, drawn: 1, lost: 1, goalsFor: 6, goalsAgainst: 3, streak: { outcome: "W", count: 2 }, unbeaten: 3 });
  });

  it("aucun match terminé : rien n'est calculé", () => {
    expect(summarize([list[4]])).toMatchObject({ played: 0, streak: null, unbeaten: 0 });
  });

  it("filtres compétition, lieu et résultat", () => {
    expect(filterSeason(list, { venue: "domicile" }).map((x) => x.id)).toEqual(["1", "3", "5"]);
    expect(filterSeason(list, { res: "v" }).map((x) => x.id)).toEqual(["3", "4"]);
    expect(filterSeason(list, { comp: "ucl" })).toHaveLength(0);
    expect(filterSeason(list, { comp: "ligue1", venue: "exterieur", res: "n" }).map((x) => x.id)).toEqual(["2"]);
  });
});

describe("psgSeasonMatches avec le fournisseur simulé", () => {
  it("agrège les compétitions, complète le championnat par journées et signale la liste incomplète", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
    const fetch = mockFetch({
      "eventsseason.php?id=4334": fx("season-ligue1-2026-2027"),
      "eventsseason.php?id=4480": fx("season-ucl-2026-2027"),
      "eventsseason.php?id=4484": '{"events":null}',
      "eventsseason.php?id=4901&s=2026": fx("season-tdc-2026"),
      "eventsround.php?id=4334&r=2&": fx("round-ligue1-2026-2027-15"),
      "eventsround.php": '{"events":null}',
      "eventslast.php": fx("last"),
      "eventsnext.php": fx("next"),
    });
    vi.stubGlobal("fetch", fetch);
    const data = await psgSeasonMatches("2026-2027", [briefingMatch({}), briefingMatch({ id: "b9", kickoff: "2026-09-20T19:00:00Z", home: { name: "Paris Saint-Germain" }, away: { name: "Lyon" }, status: "finished", score: { home: 3, away: 1 } })]);
    expect(data.current).toBe(true);
    expect(data.truncated).toBe(true);
    const ligue1 = data.sources.find((s) => s.key === "ligue1")!;
    expect(ligue1.rounds).toEqual({ loaded: 8, total: 34 });
    expect(ligue1.truncated).toBe(true);
    // Trophée des champions, Rennes, Lille, briefing (Lyon), Coupe intercontinentale, Lens : dans l'ordre chronologique.
    expect(data.matches.map((m) => m.home.name + " - " + m.away.name)).toEqual([
      "Lens - Paris Saint-Germain",
      "Rennes - Paris Saint-Germain",
      "Lille - Paris Saint-Germain",
      "Paris Saint-Germain - Lyon",
      "Paris Saint-Germain - Mamelodi Sundowns",
      "Lens - Paris Saint-Germain",
    ]);
    // La journée simulée contient le match de Lens : même identifiant, une seule entrée.
    expect(data.matches.at(-1)!.origins).toEqual(["prochains", "saison", "briefing"]);
    expect(data.matches[3].provider).toBe("briefing");
    // Budget de journées respecté : 4 listes de saison + 2 listes du club + 8 journées.
    const calls = (host: string) => fetch.mock.calls.filter(([url]) => String(url).includes(host)).length;
    expect(calls("thesportsdb.com")).toBe(14);
    // Six compétitions du PSG, une année civile par appel, partagées avec les derniers et prochains matchs.
    expect(calls("espn.com")).toBe(12);
  });
});

describe("mercato : fusion des éditions", () => {
  const t = (over: Partial<Transfer>): Transfer => ({
    id: "dossier-a",
    player: "Joueur A",
    direction: "in",
    stage: "rumor",
    confirmation: "rumor",
    summary: "Résumé",
    updatedAt: "2026-12-10T08:00:00+01:00",
    sources: [{ name: "Source 1", url: "https://example.com/1" }],
    history: [{ date: "2026-12-10", stage: "rumor", note: "Premier bruit" }],
    ...over,
  });

  it("la version la plus récente l'emporte, la chronologie et les sources sont conservées", () => {
    const merged = mergeTransfers([
      { date: "2026-12-20", transfers: [t({ stage: "talks", confirmation: "press", updatedAt: "2026-12-20T08:00:00+01:00", sources: [{ name: "Source 2", url: "https://example.com/2" }], history: [{ date: "2026-12-10", stage: "rumor", note: "Premier bruit" }, { date: "2026-12-20", stage: "talks", note: "Discussions" }] })] },
      { date: "2026-12-10", transfers: [t({})] },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ stage: "talks", confirmation: "press", firstSeen: "2026-12-10", lastSeen: "2026-12-20", editions: 2 });
    expect(merged[0].history.map((h) => h.stage)).toEqual(["rumor", "talks"]);
    expect(merged[0].sources.map((s) => s.name)).toEqual(["Source 2", "Source 1"]);
  });

  it("un dossier absent de la dernière édition reste affiché avec sa dernière mention", () => {
    const merged = mergeTransfers([
      { date: "2026-12-10", transfers: [t({})] },
      { date: "2026-12-21", transfers: [t({ id: "dossier-b", player: "Joueur B", direction: "out" })] },
    ]);
    expect(merged.find((x) => x.id === "dossier-a")?.lastSeen).toBe("2026-12-10");
  });

  it("tri par avancement : officiel d'abord, démentis et dossiers tombés à la fin", () => {
    const sorted = sortByProgress([t({ id: "a", stage: "denied" }), t({ id: "b", stage: "talks" }), t({ id: "c", stage: "official" }), t({ id: "d", stage: "rumor" })]);
    expect(sorted.map((x) => x.stage)).toEqual(["official", "talks", "rumor", "denied"]);
  });

  it("aucune édition : aucun dossier", () => {
    expect(mergeTransfers([])).toEqual([]);
  });
});
