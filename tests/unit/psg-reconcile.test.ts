import { describe, expect, it } from "vitest";
import { reconcileLastResult } from "@/lib/football/reconcile";
import type { Match } from "@/lib/football/types";
import type { Match as BriefingMatch } from "@/lib/schema/briefing";

const PSG = { id: "133714", name: "Paris SG" };

function provider(id: string, kickoff: string, opponent: string, score: [number, number], home = true): Match {
  const other = { id: `t-${opponent}`, name: opponent };
  return { id, provider: "thesportsdb", competition: { id: "4334", name: "Ligue 1" }, kickoff, home: home ? PSG : other, away: home ? other : PSG, status: "finished", score: { home: score[0], away: score[1] } };
}

function briefing(id: string, kickoff: string, opponent: string, score: [number, number], status: BriefingMatch["status"] = "finished"): BriefingMatch {
  return { id, competition: "Ligue 1", kickoff, home: { name: "Paris Saint-Germain" }, away: { name: opponent }, status, score: { home: score[0], away: score[1] }, source: { name: "Source de démonstration", url: "https://example.com/demo" } } as BriefingMatch;
}

describe("dernier résultat PSG : fournisseur et briefing réconciliés", () => {
  it("même rencontre, même score : un seul résultat, confirmé par les deux sources", () => {
    const r = reconcileLastResult([provider("1", "2026-12-20T20:00:00Z", "Olympique de Marseille", [2, 1])], [briefing("m1", "2026-12-20T21:00:00+01:00", "Marseille", [2, 1])]);
    expect(r).toMatchObject({ origin: "provider", confirmedByBoth: true, divergence: null });
    expect(r?.match.id).toBe("1");
  });
  it("même rencontre, scores différents : divergence signalée, pas deux vérités", () => {
    const r = reconcileLastResult([provider("1", "2026-12-20T20:00:00Z", "Marseille", [2, 1])], [briefing("m1", "2026-12-20T20:00:00Z", "Marseille", [3, 1])]);
    expect(r?.origin).toBe("provider");
    expect(r?.divergence?.kind).toBe("score");
    expect(r?.divergence?.message).toContain("2-1");
    expect(r?.divergence?.message).toContain("3-1");
  });
  it("le briefing connaît un match plus récent : il l'emporte, avec mention du retard du fournisseur", () => {
    const r = reconcileLastResult(
      [provider("1", "2026-12-13T20:00:00Z", "Lyon", [1, 0]), provider("0", "2026-12-06T20:00:00Z", "Nice", [0, 0])],
      [briefing("m2", "2026-12-20T20:00:00Z", "Lens", [4, 2])],
    );
    expect(r?.origin).toBe("briefing");
    expect(r?.match.away.name).toBe("Lens");
    expect(r?.divergence?.kind).toBe("provider-behind");
    expect(r?.divergence?.message).toContain("Lyon");
  });
  it("le fournisseur est plus récent que le briefing : le fournisseur l'emporte sans fausse alerte", () => {
    const r = reconcileLastResult([provider("2", "2026-12-20T20:00:00Z", "Lens", [4, 2]), provider("1", "2026-12-13T20:00:00Z", "Lyon", [1, 0])], [briefing("m1", "2026-12-13T20:00:00Z", "Lyon", [1, 0])]);
    expect(r).toMatchObject({ origin: "provider", divergence: null, confirmedByBoth: false });
    expect(r?.match.id).toBe("2");
  });
  it("matchs non terminés ignorés ; aucune source = null ; briefing seul = repris avec mention", () => {
    expect(reconcileLastResult([], [briefing("m", "2026-12-25T20:00:00Z", "Brest", [0, 0], "scheduled")])).toBeNull();
    const r = reconcileLastResult([], [briefing("m", "2026-12-20T20:00:00Z", "Brest", [1, 1])]);
    expect(r).toMatchObject({ origin: "briefing", divergence: { kind: "provider-behind" } });
  });
});
