import type { Transfer } from "@/lib/schema/briefing";

/**
 * Mercato : fusion des dossiers publiés dans plusieurs éditions du briefing. Pour un même `id`,
 * la version de l'édition la plus récente l'emporte ; la chronologie de toutes les versions est
 * conservée. Rien n'est déduit ni complété : un dossier n'existe que s'il a été publié.
 */

export type Stage = Transfer["stage"];

/** Ordre d'avancement, du plus abouti au moins abouti ; les dossiers démentis ou échoués ferment la marche. */
export const STAGE_ORDER: Stage[] = ["official", "medical", "agreement", "talks", "interest", "rumor", "denied", "collapsed"];

export const STAGE_META: Record<Stage, { label: string; color: string; step: number }> = {
  rumor: { label: "Rumeur", color: "var(--fg-3)", step: 1 },
  interest: { label: "Intérêt", color: "var(--info)", step: 2 },
  talks: { label: "Discussions", color: "var(--info)", step: 3 },
  agreement: { label: "Accord", color: "var(--warn)", step: 4 },
  medical: { label: "Visite médicale", color: "var(--warn)", step: 5 },
  official: { label: "Officiel", color: "var(--ok)", step: 6 },
  denied: { label: "Démenti", color: "var(--bad)", step: 0 },
  collapsed: { label: "Dossier tombé à l'eau", color: "var(--bad)", step: 0 },
};

export const KIND_LABEL: Record<NonNullable<Transfer["kind"]>, string> = {
  transfer: "Transfert",
  loan: "Prêt",
  extension: "Prolongation",
  free: "Libre",
};

export function stageLabel(stage: string): string {
  return (STAGE_META as Record<string, { label: string } | undefined>)[stage]?.label ?? stage;
}

export type MergedTransfer = Transfer & {
  /** Première et dernière édition du briefing où le dossier apparaît. */
  firstSeen: string;
  lastSeen: string;
  /** Nombre d'éditions qui en parlent. */
  editions: number;
};

type History = Transfer["history"][number];

const historyKey = (h: History) => `${h.date}|${h.stage}|${h.note.trim().toLowerCase()}`;

export function mergeTransfers(editions: Array<{ date: string; transfers: Transfer[] }>): MergedTransfer[] {
  const sorted = [...editions].sort((a, b) => a.date.localeCompare(b.date));
  const byId = new Map<string, MergedTransfer>();
  for (const { date, transfers } of sorted) {
    for (const t of transfers) {
      const prev = byId.get(t.id);
      if (!prev) {
        byId.set(t.id, { ...t, history: [...t.history], firstSeen: date, lastSeen: date, editions: 1 });
        continue;
      }
      // Édition plus récente : sa version l'emporte, sauf si elle porte une mise à jour plus ancienne.
      const newer = Date.parse(t.updatedAt) >= Date.parse(prev.updatedAt) || Number.isNaN(Date.parse(prev.updatedAt));
      const base = newer ? t : prev;
      const seen = new Set<string>();
      const history = [...prev.history, ...t.history].filter((h) => {
        const k = historyKey(h);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      const sources = [...base.sources];
      for (const s of [...prev.sources, ...t.sources]) if (!sources.some((x) => x.name === s.name && x.url === s.url)) sources.push(s);
      byId.set(t.id, { ...base, history, sources, firstSeen: prev.firstSeen, lastSeen: date, editions: prev.editions + 1 });
    }
  }
  return [...byId.values()].map((t) => ({ ...t, history: [...t.history].sort((a, b) => a.date.localeCompare(b.date)) }));
}

/** Tri par avancement, puis par date de mise à jour (la plus récente d'abord). */
export function sortByProgress<T extends Pick<Transfer, "stage" | "updatedAt">>(list: T[]): T[] {
  return [...list].sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function byRecent<T extends Pick<Transfer, "updatedAt">>(list: T[]): T[] {
  return [...list].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}
