/**
 * État commun des données affichées par DAILY (rubriques du briefing et services externes).
 *
 * Principe : une absence d'information n'est JAMAIS « rien ne s'est passé ». Tant qu'aucune
 * vérification datée n'existe, l'état est « Non vérifié ». Une rubrique vide n'est « Vérifiée »
 * que si le briefing indique quand elle a été contrôlée.
 *
 * Fonctions pures, sans dépendance serveur : utilisables dans les composants et les tests.
 */

export type DataState = "verified" | "synced" | "partial" | "unverified" | "unavailable" | "error" | "stale";

export type DataTone = "ok" | "info" | "warn" | "neutral" | "bad";

export const DATA_STATE: Record<DataState, { label: string; tone: DataTone; color: string; description: string }> = {
  verified: { label: "Vérifié", tone: "ok", color: "var(--ok)", description: "Information contrôlée à l'heure indiquée." },
  synced: { label: "Synchronisé", tone: "ok", color: "var(--ok)", description: "Dernière lecture du service réussie." },
  partial: { label: "Partiellement disponible", tone: "info", color: "var(--info)", description: "Une partie seulement de l'information est disponible ou sourcée." },
  unverified: { label: "Non vérifié", tone: "neutral", color: "var(--fg-3)", description: "Aucune vérification datée : l'absence d'information ne veut pas dire qu'il ne s'est rien passé." },
  unavailable: { label: "Indisponible", tone: "neutral", color: "var(--fg-3)", description: "Service non configuré ou inaccessible." },
  error: { label: "En erreur", tone: "bad", color: "var(--bad)", description: "La dernière tentative a échoué." },
  stale: { label: "Données anciennes", tone: "warn", color: "var(--warn)", description: "La dernière vérification est trop ancienne pour être tenue pour à jour." },
};

/** Âge en minutes d'une date ISO, ou null si elle est absente ou illisible. */
export function ageMinutes(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return (now.getTime() - t) / 60_000;
}

/** Date ISO la plus récente d'une liste (les valeurs absentes ou illisibles sont ignorées). */
export function latestIso(...values: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  let bestT = -Infinity;
  for (const v of values) {
    if (!v) continue;
    const t = Date.parse(v);
    if (!Number.isNaN(t) && t > bestT) {
      best = v;
      bestT = t;
    }
  }
  return best;
}

export type SectionInput = {
  /** La rubrique contient au moins un élément. */
  present: boolean;
  /** Heure de la dernière vérification réelle (freshness[rubrique], checkedAt, verifiedAt…). */
  checkedAt?: string | null;
  /** Sources citées ; un tableau vide pour une rubrique non vide la rend « partielle ». Non fourni : non évalué. */
  sources?: readonly unknown[];
  /** L'appelant sait qu'une partie de la rubrique manque. */
  partial?: boolean;
  /** Au-delà, la vérification est jugée ancienne (défaut : 24 h). */
  maxAgeMinutes?: number;
  now?: Date;
};

export const DEFAULT_SECTION_MAX_AGE = 24 * 60;

/** État d'une rubrique du briefing. */
export function sectionState({ present, checkedAt, sources, partial, maxAgeMinutes = DEFAULT_SECTION_MAX_AGE, now = new Date() }: SectionInput): DataState {
  const age = ageMinutes(checkedAt, now);
  // Aucune vérification datée : ni « vide » ni « à jour » ne peuvent être affirmés.
  if (age === null) return "unverified";
  if (age > maxAgeMinutes) return "stale";
  // Rubrique vide mais vérifiée à l'heure dite : « rien à signaler » est alors une vraie information.
  if (!present) return "verified";
  if (partial) return "partial";
  if (sources && sources.length === 0) return "partial";
  return "verified";
}

export type ServiceInput = {
  /** false : clé, URL ou accès absent ; le service ne peut pas être interrogé. */
  configured?: boolean;
  lastSuccessAt?: string | null;
  lastErrorAt?: string | null;
  /** Le service a répondu mais sans tout fournir (ex. offre gratuite tronquée). */
  partial?: boolean;
  /** Au-delà, la dernière réussite est jugée ancienne (défaut : 24 h). */
  maxAgeMinutes?: number;
  now?: Date;
};

/** État d'un service externe à partir de sa dernière réussite et de sa dernière erreur. */
export function serviceState({ configured = true, lastSuccessAt, lastErrorAt, partial, maxAgeMinutes = DEFAULT_SECTION_MAX_AGE, now = new Date() }: ServiceInput): DataState {
  if (!configured) return "unavailable";
  const ok = ageMinutes(lastSuccessAt, now);
  const ko = ageMinutes(lastErrorAt, now);
  if (ok === null && ko === null) return "unverified";
  // Erreur plus récente que la dernière réussite (ou aucune réussite connue).
  if (ko !== null && (ok === null || ko < ok)) return "error";
  if (ok !== null && ok > maxAgeMinutes) return "stale";
  return partial ? "partial" : "synced";
}

/** Rubriques du briefing et durée au-delà de laquelle leur vérification est jugée ancienne. */
export const SECTION_MAX_AGE: Record<string, number> = {
  transport: 3 * 60,
  weather: 12 * 60,
  importantEmails: 24 * 60,
  schedule: 24 * 60,
  news: 24 * 60,
  psg: 24 * 60,
};

type BriefingLike = { freshness?: Partial<Record<string, string>>; updatedAt?: string };

/**
 * État d'une rubrique d'un briefing : la date de vérification vient de `freshness[clé]`,
 * ou d'une date propre à la rubrique (`checkedAt`). La date de publication du briefing
 * n'est PAS une preuve de vérification de chaque rubrique.
 */
export function briefingSectionState(briefing: BriefingLike | null | undefined, key: string, input: Omit<SectionInput, "checkedAt" | "maxAgeMinutes"> & { checkedAt?: string | null; maxAgeMinutes?: number }): { state: DataState; checkedAt: string | null } {
  if (!briefing) return { state: "unavailable", checkedAt: null };
  const checkedAt = latestIso(briefing.freshness?.[key], input.checkedAt);
  const state = sectionState({ ...input, checkedAt, maxAgeMinutes: input.maxAgeMinutes ?? SECTION_MAX_AGE[key] ?? DEFAULT_SECTION_MAX_AGE });
  return { state, checkedAt };
}

/**
 * Mails : « aucun mail » ne peut être affirmé que si le briefing date une vérification réelle
 * de la boîte (`freshness.importantEmails`, champ existant du schéma). Sans cette date, une
 * liste vide signifie seulement que rien n'a été transmis : état « Non vérifié ».
 */
export function emailsCheck(briefing: (BriefingLike & { importantEmails?: readonly unknown[] }) | null | undefined, now: Date = new Date()): { state: DataState; checkedAt: string | null; verified: boolean } {
  if (!briefing) return { state: "unavailable", checkedAt: null, verified: false };
  const { state, checkedAt } = briefingSectionState(briefing, "importantEmails", { present: (briefing.importantEmails?.length ?? 0) > 0, now });
  return { state, checkedAt, verified: checkedAt !== null };
}

/** Texte court pour une infobulle ou une lecture d'écran. */
export function describeState(state: DataState, opts: { checkedAt?: string | null; source?: string | null; formatted?: string } = {}): string {
  const parts = [DATA_STATE[state].label];
  if (opts.formatted) parts.push(`vérifié le ${opts.formatted}`);
  else if (!opts.checkedAt) parts.push("aucune heure de vérification");
  if (opts.source) parts.push(`source : ${opts.source}`);
  return parts.join(" · ");
}
