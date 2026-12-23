import type { Innovation, Requirements } from "./schema/innovation";
import type { Machine } from "./records";

/**
 * Compatibilité THÉORIQUE : compare la configuration annoncée par l'éditeur aux appareils déclarés par le propriétaire.
 * Aucune mesure, aucune estimation de vitesse. Ce qui ne peut pas être comparé est dit « à vérifier ».
 */
export type Verdict = "good" | "limited" | "no" | "unknown";
export type MachineFit = { id: string; label: string; verdict: Verdict; reasons: string[]; toCheck: string[] };
export type Fit = { verdict: Verdict; best: MachineFit | null; machines: MachineFit[] };
export type Machines = Record<string, Machine>;

export const VERDICT_META: Record<Verdict, { label: string; short: string; color: string }> = {
  good: { label: "Devrait fonctionner", short: "Devrait fonctionner", color: "var(--ok)" },
  limited: { label: "Possible avec des limites", short: "Avec des limites", color: "var(--warn)" },
  no: { label: "Configuration insuffisante", short: "Insuffisant", color: "var(--bad)" },
  unknown: { label: "Impossible à conclure", short: "À vérifier", color: "var(--fg-3)" },
};
export const OS_LABEL = { windows: "Windows", linux: "Linux", macos: "macOS" } as const;
export const VENDOR_LABEL = { nvidia: "NVIDIA", amd: "AMD", intel: "Intel", apple: "Apple" } as const;
const RANK: Record<Verdict, number> = { good: 0, limited: 1, unknown: 2, no: 3 };
const list = (values: string[]) => values.join(", ");

function fitOne(id: string, m: Machine, r: Requirements): MachineFit {
  const no: string[] = [];
  const limits: string[] = [];
  const fine: string[] = [];
  const toCheck: string[] = [];
  if (r.os?.length) (r.os.includes(m.os) ? fine : no).push(r.os.includes(m.os) ? `${OS_LABEL[m.os]} pris en charge` : `${OS_LABEL[m.os]} non pris en charge (${list(r.os.map((o) => OS_LABEL[o]))})`);

  if (r.noGpu) fine.push("fonctionne sans carte graphique dédiée");
  else {
    if (r.gpuVendors?.length) {
      if (!m.gpuVendor) toCheck.push(`carte ${list(r.gpuVendors.map((v) => VENDOR_LABEL[v]))} demandée`);
      else if (!r.gpuVendors.includes(m.gpuVendor)) no.push(`carte ${VENDOR_LABEL[m.gpuVendor]}, ${list(r.gpuVendors.map((v) => VENDOR_LABEL[v]))} demandée`);
    }
    compare("mémoire graphique", m.vramGb, r.vramGb);
    if (r.gpu) toCheck.push(r.gpu);
  }
  compare("mémoire vive", m.ramGb, r.ramGb);

  function compare(name: string, have: number | null, need?: { min?: number; recommended?: number }) {
    const goal = need?.recommended ?? need?.min;
    if (goal === undefined) return;
    if (have === null) toCheck.push(`${goal} Go de ${name} ${need?.recommended !== undefined ? "conseillés" : "au minimum"}`);
    else if (need?.min !== undefined && have < need.min) no.push(`${have} Go de ${name}, ${need.min} Go au minimum`);
    else if (need?.recommended !== undefined && have < need.recommended) limits.push(`${have} Go de ${name}, ${need.recommended} Go conseillés`);
    else fine.push(`${have} Go de ${name} pour ${goal} ${need?.recommended !== undefined ? "conseillés" : "au minimum"}`);
  }

  // Un seul système reconnu ne suffit pas à conclure : il faut au moins une exigence matérielle comparée.
  const compared = r.noGpu || limits.length || fine.some((f) => f.includes("Go de"));
  const missing = toCheck.some((t) => /Go de|demandée/.test(t));
  const verdict: Verdict = no.length ? "no" : limits.length ? "limited" : compared && !missing ? "good" : "unknown";
  return { id, label: m.label, verdict, reasons: [...no, ...limits, ...fine], toCheck };
}

export function fitOf(item: Pick<Innovation, "requirements">, machines: Machines): Fit | null {
  const r = item.requirements;
  if (!r) return null;
  const fits = Object.entries(machines).map(([id, m]) => fitOne(id, m, r));
  if (!fits.length) return null;
  // À verdict égal, l'appareil qui a le plus de marge en mémoire graphique, puis en mémoire vive.
  const room = (f: MachineFit) => (machines[f.id].vramGb ?? 0) * 1000 + (machines[f.id].ramGb ?? 0);
  const sorted = [...fits].sort((a, b) => RANK[a.verdict] - RANK[b.verdict] || room(b) - room(a));
  return { verdict: sorted[0].verdict, best: sorted[0].verdict === "no" || sorted[0].verdict === "unknown" ? null : sorted[0], machines: fits };
}

/** Nouveauté réelle, ou technologie plus ancienne découverte aujourd'hui ? `null` si la date n'est pas sourcée. */
export function noveltyOf(item: Pick<Innovation, "publishedAt" | "discoveredAt">): { recent: boolean; label: string } | null {
  if (!item.publishedAt) return null;
  const days = (Date.parse(item.discoveredAt) - Date.parse(item.publishedAt)) / 86_400_000;
  return days <= 120 ? { recent: true, label: "Nouveauté récente" } : { recent: false, label: `Existe depuis ${item.publishedAt.slice(0, 4)}` };
}
