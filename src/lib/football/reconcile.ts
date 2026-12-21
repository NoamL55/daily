import type { Match as BriefingMatch } from "@/lib/schema/briefing";
import { briefingToMatch, psgSideOf, sameFixture, type SeasonMatch } from "./season";
import type { Match } from "./types";

/**
 * Dernier résultat du PSG, réconcilié entre le fournisseur sportif et le briefing.
 * Règles :
 * - même rencontre = même date (à un jour près) et mêmes équipes (sameFixture) ;
 * - le match terminé le plus récent l'emporte, quelle que soit son origine ;
 * - si les deux sources décrivent la même rencontre avec des scores différents, ou si le
 *   briefing connaît un match plus récent que le fournisseur, la divergence est signalée
 *   au lieu d'afficher deux « derniers résultats » contradictoires.
 * Fonction pure.
 */

export type LastResultDivergence =
  | { kind: "score"; message: string; provider: Match; briefing: SeasonMatch }
  | { kind: "provider-behind"; message: string; provider: Match | null; briefing: SeasonMatch };

export type LastResult = {
  match: Match | SeasonMatch;
  origin: "provider" | "briefing";
  /** Le match existe aussi dans l'autre source (même rencontre). */
  confirmedByBoth: boolean;
  divergence: LastResultDivergence | null;
};

const finishedPsg = (m: Match) => m.status === "finished" && Boolean(m.score) && psgSideOf(m) !== null;
const latest = <T extends Match>(list: readonly T[]): T | null =>
  list.filter(finishedPsg).reduce<T | null>((best, m) => (!best || Date.parse(m.kickoff) > Date.parse(best.kickoff) ? m : best), null);

const score = (m: Match) => (m.score ? `${m.score.home}-${m.score.away}` : "?");
const label = (m: Match) => `${m.home.name} ${score(m)} ${m.away.name}`;
const day = (iso: string) => iso.slice(0, 10);

export function reconcileLastResult(providerMatches: readonly Match[], briefingMatches: readonly BriefingMatch[]): LastResult | null {
  const p = latest(providerMatches);
  const b = latest(briefingMatches.map(briefingToMatch));
  if (!p && !b) return null;
  if (p && !b) return { match: p, origin: "provider", confirmedByBoth: false, divergence: null };
  if (!p && b) {
    return {
      match: b,
      origin: "briefing",
      confirmedByBoth: false,
      divergence: { kind: "provider-behind", message: "Le fournisseur sportif ne renvoie aucun match terminé ; résultat repris du briefing.", provider: null, briefing: b },
    };
  }
  const prov = p!;
  const brief = b!;
  if (sameFixture(prov, brief)) {
    const same = prov.score!.home === brief.score!.home && prov.score!.away === brief.score!.away;
    return {
      match: prov,
      origin: "provider",
      confirmedByBoth: same,
      divergence: same ? null : { kind: "score", message: `Score différent selon les sources : fournisseur ${score(prov)}, briefing ${score(brief)}.`, provider: prov, briefing: brief },
    };
  }
  // Rencontres différentes : la plus récente l'emporte.
  if (Date.parse(brief.kickoff) > Date.parse(prov.kickoff)) {
    return {
      match: brief,
      origin: "briefing",
      confirmedByBoth: false,
      divergence: { kind: "provider-behind", message: `Le fournisseur sportif n'a pas encore enregistré ce match (son dernier résultat : ${label(prov)}, le ${day(prov.kickoff)}).`, provider: prov, briefing: brief },
    };
  }
  // Briefing plus ancien que le fournisseur : rien de contradictoire, il a simplement été publié avant le match.
  return { match: prov, origin: "provider", confirmedByBoth: briefingMatches.some((m) => sameFixture(briefingToMatch(m), prov)), divergence: null };
}
