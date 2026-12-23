import { PRIORITY_META } from "./innovation-meta";
import type { Innovation } from "./schema/innovation";

/**
 * Propositions d'innovations : logique pure (aucun accès réseau ni base), utilisable côté navigateur.
 *
 * - Propositions du jour : fiches renvoyées par le briefing du jour (à défaut, fiches découvertes ce jour-là)
 *   et pas encore décidées.
 * - Gardées : décision « kept ».
 * - Archives : décision « dismissed », plus toute proposition d'un jour précédent restée sans décision
 *   (archivage automatique le lendemain, calculé : rien n'est écrit en base). Une fiche ajoutée un jour sans
 *   édition compte comme proposée ce jour-là : elle ne disparaît jamais des listes.
 * - Rejetées : décision « rejected ».
 * Une fiche déjà proposée ne revient que si l'édition signale une évolution (`isNew: false` et une note qui l'explique).
 */

/** Onglets de la rubrique, reflétés dans l'adresse par `?vue=`. */
export const PROPOSAL_VIEWS = ["jour", "gardees", "archives", "rejetees"] as const;
export type ProposalView = (typeof PROPOSAL_VIEWS)[number];

export function proposalView(value: unknown): ProposalView {
  return typeof value === "string" && (PROPOSAL_VIEWS as readonly string[]).includes(value) ? (value as ProposalView) : "jour";
}

export const DECISIONS = ["kept", "dismissed", "rejected"] as const;
export type DecisionKind = (typeof DECISIONS)[number];
export type Decision = { itemId: string; decision: DecisionKind; decidedAt: string; editionDate: string };

/** Renvois d'une édition (darsInnovations ou lastSunInnovations). */
export type EditionRefs = { date: string; refs: Array<{ id: string; note?: string; isNew?: boolean }> };

export type Proposal = {
  item: Innovation;
  /** Date de l'édition où la fiche a été proposée (la plus récente). */
  proposedOn: string;
  note?: string;
  isNew?: boolean;
  decision?: Decision;
  /** Archivée automatiquement faute de décision le jour même. */
  auto?: boolean;
  /** Déjà proposée auparavant : elle revient parce que l'édition explique ce qui a changé. */
  evolution?: boolean;
};

export type ArchiveGroup = { date: string; items: Proposal[] };
export type ProposalBoard = { today: Proposal[]; kept: Proposal[]; archives: ArchiveGroup[]; rejected: Proposal[] };

type Proposed = { date: string; note?: string; isNew?: boolean; evolution?: boolean };

/** Identifiants proposés par une édition : ses renvois, ou à défaut les fiches découvertes ce jour-là. */
export function proposedIds(edition: EditionRefs, items: Innovation[]): Array<{ id: string; note?: string; isNew?: boolean }> {
  if (edition.refs.length) return edition.refs;
  return items.filter((i) => i.discoveredAt === edition.date).map((i) => ({ id: i.id, isNew: true }));
}

function byPriority(a: Proposal, b: Proposal): number {
  return PRIORITY_META[a.item.priority].rank - PRIORITY_META[b.item.priority].rank || a.item.name.localeCompare(b.item.name, "fr");
}

/**
 * Classe les fiches en trois listes.
 * `editions` : éditions relues (les plus récentes) ; `today` : date du jour (AAAA-MM-JJ).
 * Une édition du jour absente revient à appliquer le repli « découvertes aujourd'hui ».
 */
export function classifyProposals({ items, editions, decisions, today }: { items: Innovation[]; editions: EditionRefs[]; decisions: Decision[]; today: string }): ProposalBoard {
  const byId = new Map(items.map((i) => [i.id, i]));
  const all = editions.filter((e) => e.date <= today);
  if (!all.some((e) => e.date === today)) all.push({ date: today, refs: [] });

  // Dernière proposition de chaque fiche, de la plus ancienne édition à la plus récente.
  const last = new Map<string, Proposed>();
  for (const edition of all.sort((a, b) => a.date.localeCompare(b.date))) {
    for (const ref of proposedIds(edition, items)) {
      if (!byId.has(ref.id)) continue;
      const seen = last.has(ref.id) || byId.get(ref.id)!.discoveredAt < edition.date;
      const evolution = seen && ref.isNew === false && Boolean(ref.note?.trim());
      if (last.has(ref.id) && !evolution) continue;
      last.set(ref.id, { date: edition.date, note: ref.note, isNew: ref.isNew, ...(evolution ? { evolution } : {}) });
    }
  }
  // Fiche ajoutée un jour sans édition (ou sans renvoi) : proposée à sa date de découverte.
  for (const item of items) if (!last.has(item.id) && item.discoveredAt <= today) last.set(item.id, { date: item.discoveredAt, isNew: true });
  const decided = new Map(decisions.filter((d) => byId.has(d.itemId)).map((d) => [d.itemId, d]));

  const todayList: Proposal[] = [];
  const kept: Proposal[] = [];
  const archived: Proposal[] = [];
  const rejected: Proposal[] = [];

  for (const [id, p] of last) {
    if (decided.has(id)) continue;
    const proposal: Proposal = { item: byId.get(id)!, proposedOn: p.date, note: p.note, isNew: p.isNew, evolution: p.evolution };
    if (p.date === today) todayList.push(proposal);
    else archived.push({ ...proposal, auto: true });
  }
  for (const [id, d] of decided) {
    const p = last.get(id);
    const proposal: Proposal = { item: byId.get(id)!, proposedOn: p?.date ?? d.editionDate, note: p?.note, isNew: p?.isNew, evolution: p?.evolution, decision: d };
    if (d.decision === "kept") kept.push(proposal);
    // Écartée avant, elle a réellement évolué aujourd'hui : à revoir une fois, l'ancien choix reste enregistré.
    else if (p?.evolution && p.date === today && d.editionDate < today) todayList.push(proposal);
    else if (d.decision === "rejected") rejected.push(proposal);
    else archived.push(proposal);
  }

  const groups = new Map<string, Proposal[]>();
  for (const p of archived) groups.set(p.proposedOn, [...(groups.get(p.proposedOn) ?? []), p]);
  const archives = [...groups]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => ({ date, items: list.sort(byPriority) }));

  return { today: todayList.sort(byPriority), kept: kept.sort(byPriority), archives, rejected: rejected.sort(byPriority) };
}

/** Applique localement une décision (mise à jour optimiste) ; `null` retire la décision. */
export function applyDecision(decisions: Decision[], itemId: string, next: Omit<Decision, "itemId"> | null): Decision[] {
  const rest = decisions.filter((d) => d.itemId !== itemId);
  return next ? [...rest, { itemId, ...next }] : rest;
}
