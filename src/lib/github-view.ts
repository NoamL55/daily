import { addDays, todayParis, weekdayOf } from "./time";

/** Mises en forme pures des données GitHub. */
export type WeekPoint = { label: string; commits: number };
export type RepoDocument = { group: "Audits" | "Plans et feuilles de route" | "Décisions et passation" | "Autres documents"; title: string; path: string; url: string };

/** Commits par semaine (lundi à dimanche, heure de Paris), semaines vides comprises. */
export function chartWeeks(dates: string[], count: number, now: Date): WeekPoint[] {
  const monday = (d: string) => addDays(d, -((weekdayOf(d) + 6) % 7));
  const current = monday(todayParis(now));
  const weeks = Array.from({ length: count }, (_, i) => addDays(current, -7 * (count - 1 - i)));
  const totals = new Map(weeks.map((w) => [w, 0]));
  for (const iso of dates) {
    const w = monday(todayParis(new Date(iso)));
    if (totals.has(w)) totals.set(w, totals.get(w)! + 1);
  }
  return weeks.map((w) => ({ label: `${Number(w.slice(8))}/${w.slice(5, 7)}`, commits: totals.get(w)! }));
}

export function documentsOf(paths: string[], url: string, branch: string): RepoDocument[] {
  const order = ["Audits", "Plans et feuilles de route", "Décisions et passation", "Autres documents"] as const;
  return paths
    .filter((p) => /\.md$/i.test(p) && !/(^|\/)(node_modules|vendor)\//.test(p))
    .map((path) => {
      const name = path.split("/").pop()!.replace(/\.md$/i, "");
      const group = /audit|revue|recette/i.test(path) ? order[0] : /plan|roadmap|feuille|vision|backlog/i.test(name) ? order[1] : /decision|passation|handoff|reprise/i.test(name) ? order[2] : order[3];
      return { group, title: name.replace(/[-_]+/g, " ").trim(), path, url: `${url}/blob/${encodeURIComponent(branch)}/${path.split("/").map(encodeURIComponent).join("/")}` };
    })
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || b.path.localeCompare(a.path, "fr", { numeric: true }));
}
