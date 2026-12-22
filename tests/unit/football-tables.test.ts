import { describe, expect, it } from "vitest";
import { linkTeams, parseTable } from "@/lib/football/tables";

const formatTeam = (id: string, displayName: string, rank: number) => ({ team: { id, displayName }, stats: [["rank", rank], ["gamesPlayed", 10], ["points", 30 - rank]].map(([name, value]) => ({ name, value })) });

describe("classements complets", () => {
  it("lit toutes les lignes, dans l'ordre", () => {
    const s = parseTable({ children: [{ standings: { season: 2026, entries: [formatTeam("2", "Rennes", 2), formatTeam("1", "Lens", 1)] } }] }, "4334", "2026-2027")!;
    expect(s.rows.map((r) => [r.rank, r.team.name])).toEqual([[1, "Lens"], [2, "Rennes"]]);
  });
  it("réponse vide ou inattendue : aucun tableau inventé", () => {
    expect(parseTable({}, "4334", "2026-2027")).toBeNull();
    expect(parseTable({ children: [{ standings: { season: 2026, entries: [] } }] }, "4334", "2026-2027")).toBeNull();
  });
  it("une autre saison est refusée", () => {
    expect(parseTable({ children: [{ standings: { season: 2025, entries: [formatTeam("1", "Lens", 1)] } }] }, "4334", "2026-2027")).toBeNull();
  });
  it("relie les clubs malgré les variantes d'écriture", () => {
    const pairs = [["Bodo/Glimt", "Bodø/Glimt"], ["Union St.-Gilloise", "Union Saint-Gilloise"], ["RB Salzburg", "Red Bull Salzburg"], ["Jagiellonia Bialystok", "Jagiellonia Białystok"], ["Stade Rennais", "Rennes"]];
    const s = parseTable({ children: [{ standings: { season: 2026, entries: pairs.map(([n], i) => formatTeam(String(i + 1), n, i + 1)) } }] }, "4334", "2026-2027")!;
    const linked = linkTeams(s, pairs.map(([, name], i) => ({ id: `90${i}`, name })));
    expect(linked.rows.map((r) => r.team.id)).toEqual(pairs.map((_, i) => `90${i}`));
  });
});
