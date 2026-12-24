import type { AgendaEntry } from "./agenda";

/** Couleurs de campus : éloignées les unes des autres et des couleurs de catégorie (cours, alternance, tâche…). */
const PALETTE = ["#22d3ee", "#ff6b5e", "#a3e635", "#e056fd", "#facc15", "#14b8a6", "#818cf8", "#d6a07a"];

const keyOf = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Une couleur par campus. `known` : tous les campus déjà vus, du plus ancien au plus récent,
 * pour qu'un campus garde sa couleur d'une semaine à l'autre et quand un nouveau apparaît.
 */
export function paintCampuses(entries: AgendaEntry[], known: string[]): AgendaEntry[] {
  const order = [...new Set([...known, ...entries.flatMap((e) => (e.campus ? [e.campus] : []))].map(keyOf))];
  return entries.map((e) => (e.source === "myges" && e.campus ? { ...e, color: PALETTE[order.indexOf(keyOf(e.campus)) % PALETTE.length] } : e));
}

/** Campus présents dans ces entrées, avec leur couleur (légende). */
export function campusLegend(entries: AgendaEntry[]): Array<{ name: string; color: string }> {
  const seen = new Map<string, { name: string; color: string }>();
  for (const e of entries) if (e.campus && e.color && !seen.has(keyOf(e.campus))) seen.set(keyOf(e.campus), { name: e.campus, color: e.color });
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
