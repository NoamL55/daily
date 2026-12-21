import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cached, clearFootballCache, limitedFetch, ProviderError, configureLimiter } from "@/lib/football/cache";
import { mapMatch, mapStatus, theSportsDb } from "@/lib/football/thesportsdb";
import { currentSeason, ttlFor } from "@/lib/football";

const fx = (name: string) => readFileSync(path.join(__dirname, "..", "fixtures", "thesportsdb", `${name}.json`), "utf8");

function mockFetch(routes: Record<string, string | number>) {
  return vi.fn(async (url: string) => {
    const hit = Object.entries(routes).find(([k]) => url.includes(k));
    if (!hit) return new Response("{}", { status: 404 });
    return typeof hit[1] === "number" ? new Response("", { status: hit[1] }) : new Response(hit[1], { status: 200, headers: { "content-type": "application/json" } });
  });
}

beforeEach(() => clearFootballCache());
afterEach(() => vi.unstubAllGlobals());

describe("TheSportsDB : traduction des réponses réelles", () => {
  it("match terminé : équipes, score, compétition, coup d'envoi en UTC", () => {
    const raw = JSON.parse(fx("event")).events[0];
    const m = mapMatch(raw);
    expect(m.home.name).toBe("Paris Saint-Germain");
    expect(m.away.name).toBe("Mamelodi Sundowns");
    expect(m.score).toEqual({ home: 2, away: 0 });
    expect(m.status).toBe("finished");
    expect(m.kickoff).toBe("2026-12-16T16:00:00Z");
    expect(m.competition.name).toBe("FIFA Intercontinental Cup");
  });

  it("match à venir : aucun score inventé", () => {
    const raw = JSON.parse(fx("next")).events[0];
    const m = mapMatch(raw);
    expect(m.status).toBe("scheduled");
    expect(m.score).toBeUndefined();
  });

  it("statuts du fournisseur", () => {
    expect(mapStatus({ strStatus: "HT" })).toBe("halftime");
    expect(mapStatus({ strStatus: "1H" })).toBe("live");
    expect(mapStatus({ strStatus: "Match Finished" })).toBe("finished");
    expect(mapStatus({ strStatus: "Postponed" })).toBe("postponed");
    expect(mapStatus({ strStatus: "Not Started" })).toBe("scheduled");
  });

  it("détail du match : événements triés, compositions par côté, statistiques absentes = liste vide", async () => {
    vi.stubGlobal("fetch", mockFetch({ "lookupevent.php": fx("event"), "lookuptimeline.php": fx("timeline"), "lookuplineup.php": fx("lineup"), "lookupeventstats.php": '{"eventstats":null}' }));
    const d = await theSportsDb.match("2649332");
    expect(d).not.toBeNull();
    expect(d!.events.length).toBeGreaterThan(0);
    const minutes = d!.events.map((e) => e.minute ?? 0);
    expect([...minutes].sort((a, b) => a - b)).toEqual(minutes);
    const goal = d!.events.find((e) => e.kind === "goal");
    expect(goal?.player).toBe("Ferran Torres");
    expect(goal?.side).toBe("home");
    expect(d!.events.some((e) => e.kind === "yellow")).toBe(true);
    expect(d!.lineups.every((l) => l.confirmed)).toBe(true);
    expect(d!.stats).toEqual([]);
  });

  it("classement : PSG premier, forme et points", async () => {
    vi.stubGlobal("fetch", mockFetch({ "lookuptable.php": fx("table") }));
    const s = await theSportsDb.standings("4334", "2026-2027");
    expect(s!.rows[0].team.name).toBe("Paris Saint-Germain");
    expect(s!.rows[0].points).toBe(35);
    expect(s!.rows[0].form).toEqual(["W", "W", "W", "W", "W"]);
    expect(s!.rows[0].team.badge).not.toMatch(/\/tiny$/);
  });

  it("effectif : joueurs avec photo et nationalité", async () => {
    vi.stubGlobal("fetch", mockFetch({ "lookup_all_players.php": fx("squad") }));
    const p = await theSportsDb.squad("133714");
    expect(p.length).toBeGreaterThan(0);
    expect(p[0].name).toBe("Achraf Hakimi");
    expect(p[0].nationality).toBe("Morocco");
  });

  it("réponse non JSON (blocage du fournisseur) : erreur claire, pas de plantage", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("error code: 1015", { status: 200 })));
    await expect(theSportsDb.nextMatches("133714")).rejects.toThrow(/non JSON/);
  });
});

describe("cache et limites", () => {
  it("déduplique les appels simultanés", async () => {
    const load = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return 42;
    });
    const [a, b] = await Promise.all([cached("k", 60_000, load), cached("k", 60_000, load)]);
    expect(a.value).toBe(42);
    expect(b.value).toBe(42);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("fournisseur en panne : la dernière valeur est servie, marquée périmée", async () => {
    await cached("k2", 0, async () => "ancienne");
    const r = await cached("k2", 0, async () => {
      throw new Error("panne");
    });
    expect(r.value).toBe("ancienne");
    expect(r.stale).toBe(true);
    expect(r.error).toBe("panne");
  });

  it("429 : pause exponentielle, les appels suivants sont refusés sans toucher le fournisseur", async () => {
    configureLimiter("test", 100);
    const f = vi.fn(async () => new Response("", { status: 429 }));
    vi.stubGlobal("fetch", f);
    await expect(limitedFetch("test", "https://example.com/a")).rejects.toBeInstanceOf(ProviderError);
    await expect(limitedFetch("test", "https://example.com/a")).rejects.toThrow(/pause/);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("limite par minute respectée", async () => {
    configureLimiter("test2", 2);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    await limitedFetch("test2", "https://example.com/1");
    await limitedFetch("test2", "https://example.com/2");
    await expect(limitedFetch("test2", "https://example.com/3")).rejects.toThrow(/par minute/);
  });
});

describe("rafraîchissement adaptatif", () => {
  const base = { id: "1", provider: "thesportsdb" as const, competition: { id: "1", name: "L1" }, home: { id: "1", name: "A" }, away: { id: "2", name: "B" } };
  const now = Date.parse("2026-12-21T12:00:00Z");
  it("match en cours : 60 s avec la clé gratuite", () => {
    expect(ttlFor([{ ...base, kickoff: "2026-12-21T11:30:00Z", status: "live" }], now)).toBe(60_000);
  });
  it("match imminent : 2 min ; le jour même : 10 min ; sinon 1 h", () => {
    expect(ttlFor([{ ...base, kickoff: "2026-12-21T13:00:00Z", status: "scheduled" }], now)).toBe(120_000);
    expect(ttlFor([{ ...base, kickoff: "2026-12-21T20:00:00Z", status: "scheduled" }], now)).toBe(600_000);
    expect(ttlFor([{ ...base, kickoff: "2026-12-28T20:00:00Z", status: "scheduled" }], now)).toBe(3_600_000);
  });
  it("saison en cours au format 2026-2027", () => {
    expect(currentSeason(new Date("2026-12-21T00:00:00Z"))).toBe("2026-2027");
    expect(currentSeason(new Date("2027-03-01T00:00:00Z"))).toBe("2026-2027");
    expect(currentSeason(new Date("2027-08-01T00:00:00Z"))).toBe("2027-2028");
  });
});

import { roundLabel } from "@/lib/football/thesportsdb";
describe("tours de compétition", () => {
  it("codes de phase finale traduits, journées conservées, codes inconnus ignorés", () => {
    expect(roundLabel("200")).toBe("Finale");
    expect(roundLabel("150")).toBe("Demi-finales");
    expect(roundLabel("15")).toBe("Journée 15");
    expect(roundLabel("0")).toBeUndefined();
    expect(roundLabel("999")).toBeUndefined();
  });
});
