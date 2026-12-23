import type { Fit } from "./compat";
import { VERDICT_META } from "./compat";
import { renderEntry } from "./innovation-markdown";
import { PRIORITY_META } from "./innovation-meta";
import type { Decision } from "./innovation-proposals";
import { STAGE_META, type Machine, type Records, type Stage } from "./records";
import type { Innovation, InnovationProject } from "./schema/innovation";

/** Export d'une fiche, d'une sélection ou de la bibliothèque, lisible tel quel par un assistant dans une autre session. */
export type Personal = { note: string; priority: Innovation["priority"] | null; stage: Stage | null };
export type ExportItem = { item: Innovation; personal: Personal; decision?: Decision; fit: Fit | null };

export function personalOf(records: Records, id: string): Personal {
  const v = (f: string) => records[`${id}|${f}`]?.value ?? null;
  return { note: (v("note") as string | null) ?? "", priority: v("priority") as Personal["priority"], stage: v("stage") as Stage | null };
}

const TITLE: Record<InnovationProject, string> = { dars: "Bibliothèque DARS", "le-dernier-soleil": "Bibliothèque Le Dernier Soleil" };
const RULE = "Aucune de ces fiches n'est une décision d'intégration. Ne modifie aucun dépôt sans demande explicite. Les compatibilités sont théoriques, sauf mention « Test réussi » ou « Test raté ».";
const DECISION = { kept: "Conservée", dismissed: "Archivée", rejected: "Rejetée" } as const;

export function exportJson(project: InnovationProject, entries: ExportItem[], machines: Record<string, Machine>, now: Date): string {
  return `${JSON.stringify({
    format: "daily-bibliotheque", version: 1, projet: project, exporteLe: now.toISOString(), consigne: RULE,
    appareils: Object.values(machines),
    fiches: entries.map(({ item, personal, decision, fit }) => ({
      ...item,
      suivi: { decision: decision ? DECISION[decision.decision] : null, decideLe: decision?.decidedAt ?? null, priorite: personal.priority, etat: personal.stage ? STAGE_META[personal.stage].label : null, notes: personal.note || null },
      compatibiliteTheorique: fit?.machines.map((m) => ({ appareil: m.label, verdict: VERDICT_META[m.verdict].label, raisons: m.reasons, aVerifier: m.toCheck })) ?? null,
    })),
  }, null, 2)}\n`;
}

export function exportMarkdown(project: InnovationProject, entries: ExportItem[], machines: Record<string, Machine>, now: Date): string {
  const devices = Object.values(machines).map((m) => `- **${m.label}** : ${[m.cpu, m.gpu && `${m.gpu}${m.vramGb ? ` (${m.vramGb} Go)` : ""}`, m.ramGb && `${m.ramGb} Go de mémoire vive`, m.osDetail || m.os].filter(Boolean).join(", ")}`);
  const body = entries.map(({ item, personal, decision, fit }) => {
    const own = [
      decision && `- **Décision** : ${DECISION[decision.decision]} le ${decision.decidedAt.slice(0, 10)}`,
      personal.priority && `- **Priorité personnelle** : ${PRIORITY_META[personal.priority].label}`,
      personal.stage && `- **État des tests** : ${STAGE_META[personal.stage].label}`,
      ...(fit?.machines.map((m) => `- **${m.label}** : ${VERDICT_META[m.verdict].label} (théorique)${[...m.reasons, ...m.toCheck.map((t) => `à vérifier : ${t}`)].map((x) => `\n  - ${x}`).join("")}`) ?? []),
      personal.note && `- **Notes** :\n\n${personal.note.split("\n").map((l) => `  > ${l}`).join("\n")}`,
    ].filter(Boolean);
    return renderEntry(item, project).replace(/^### /, "## ") + (own.length ? `\n#### Suivi personnel\n\n${own.join("\n")}\n` : "");
  });
  return `# ${TITLE[project]}\n\n> Exporté de DAILY le ${now.toISOString().slice(0, 10)}, ${entries.length} fiche${entries.length > 1 ? "s" : ""}.\n> ${RULE}\n\n${devices.length ? `## Appareils\n\n${devices.join("\n")}\n\n` : ""}${body.join("\n")}`;
}
