import type { Innovation, InnovationProject, InnovationStatus } from "./schema/innovation";

/** Libellés et couleurs partagés par les pages d'innovations (utilisable côté navigateur : aucune donnée personnelle). */
export const STATUS_META: Record<InnovationStatus, { label: string; color: string; rank: number }> = {
  "to-study": { label: "À étudier", color: "var(--fg-3)", rank: 3 },
  promising: { label: "Prometteur", color: "var(--info)", rank: 2 },
  "to-test": { label: "À tester", color: "var(--warn)", rank: 1 },
  validated: { label: "Validé", color: "var(--ok)", rank: 0 },
  rejected: { label: "Non retenu", color: "var(--bad)", rank: 5 },
  integrated: { label: "Intégré", color: "var(--accent-2)", rank: 4 },
};
export const PRIORITY_META: Record<Innovation["priority"], { label: string; color: string; rank: number }> = {
  critical: { label: "Critique", color: "var(--bad)", rank: 0 },
  high: { label: "Haute", color: "#ff7a3d", rank: 1 },
  medium: { label: "Moyenne", color: "var(--info)", rank: 2 },
  low: { label: "Basse", color: "var(--fg-3)", rank: 3 },
};
export const MATURITY_LABEL: Record<Innovation["maturity"], string> = { research: "Recherche", experimental: "Expérimental", beta: "Bêta", stable: "Stable", mature: "Éprouvé", unknown: "Inconnue" };
export const DIFFICULTY_LABEL: Record<Innovation["difficulty"], string> = { low: "Facile", medium: "Moyenne", high: "Difficile", unknown: "Inconnue" };
export const HARDWARE_META: Record<Innovation["hardware"]["compatibility"], { label: string; color: string }> = {
  compatible: { label: "Compatible avec mon matériel", color: "var(--ok)" },
  limited: { label: "Compatible avec des limites", color: "var(--warn)" },
  incompatible: { label: "Incompatible avec mon matériel", color: "var(--bad)" },
  unknown: { label: "Compatibilité inconnue", color: "var(--fg-3)" },
};
export const COST_LABEL: Record<Innovation["cost"]["kind"], string> = { free: "Gratuit", freemium: "Gratuit avec options payantes", paid: "Payant", unknown: "Coût inconnu" };
export const TARGET_LABEL = { dars: "DARS", "dars-enterprise": "DARS Enterprise", both: "DARS et DARS Enterprise" } as const;
export const PROJECT_META: Record<InnovationProject, { label: string; short: string; tone: "dars" | "lastsun"; href: string }> = {
  dars: { label: "DARS — Innovations", short: "DARS", tone: "dars", href: "/innovations/dars" },
  "le-dernier-soleil": { label: "Le Dernier Soleil — Laboratoire", short: "Le Dernier Soleil", tone: "lastsun", href: "/innovations/dernier-soleil" },
};

export type InnovationStats = { total: number; newThisWeek: number; priority: number; free: number; openSource: number; hardwareOk: number; toTest: number; validated: number };

export function innovationStats(items: Innovation[], today: string): InnovationStats {
  const weekAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  return {
    total: items.length,
    newThisWeek: items.filter((i) => i.discoveredAt >= weekAgo && i.discoveredAt <= today).length,
    priority: items.filter((i) => (i.priority === "high" || i.priority === "critical") && i.status !== "rejected").length,
    free: items.filter((i) => i.cost.kind === "free").length,
    openSource: items.filter((i) => i.openSource === true).length,
    hardwareOk: items.filter((i) => i.hardware.compatibility === "compatible").length,
    toTest: items.filter((i) => i.status === "to-test").length,
    validated: items.filter((i) => i.status === "validated").length,
  };
}

/** Répartition par catégorie, triée par effectif décroissant. */
export function byCategory(items: Innovation[]): Array<{ label: string; value: number }> {
  const map = new Map<string, number>();
  for (const i of items) map.set(i.category, (map.get(i.category) ?? 0) + 1);
  return [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

/** Nombre cumulé de fiches par mois de découverte. */
export function overTime(items: Innovation[]): Array<{ label: string; value: number }> {
  const months = new Map<string, number>();
  for (const i of items) months.set(i.discoveredAt.slice(0, 7), (months.get(i.discoveredAt.slice(0, 7)) ?? 0) + 1);
  let total = 0;
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([label, count]) => ({ label, value: (total += count) }));
}
