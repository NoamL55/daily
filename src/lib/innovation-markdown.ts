import { COST_LABEL, DIFFICULTY_LABEL, HARDWARE_META, MATURITY_LABEL, PRIORITY_META, STATUS_META, TARGET_LABEL } from "./innovation-meta";
import type { Innovation, InnovationFile } from "./schema/innovation";

const TITLES = { dars: "Nouveautés possibles pour DARS", "le-dernier-soleil": "Nouveautés possibles pour Le Dernier Soleil" } as const;
export const MARKDOWN_PATHS = { dars: "docs/NOUVEAUTES-DARS-POSSIBLES.md", "le-dernier-soleil": "docs/NOUVEAUTES-DERNIER-SOLEIL-POSSIBLES.md" } as const;

const cell = (value: string) => value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
const list = (title: string, items: string[]) => (items.length ? `- **${title}** :\n${items.map((i) => `  - ${i}`).join("\n")}\n` : "");
const line = (title: string, value: string | undefined | null) => (value ? `- **${title}** : ${value}\n` : "");

const gb = (a?: { min?: number; recommended?: number }) => (a ? [a.min !== undefined && `${a.min} Go au minimum`, a.recommended !== undefined && `${a.recommended} Go conseillés`].filter(Boolean).join(", ") : null);

export function renderEntry(i: Innovation, project: InnovationFile["project"]): string {
  const source = i.officialSource.url ? `[${i.officialSource.name}](${i.officialSource.url})` : i.officialSource.name;
  return (
    `### ${i.name}\n\n` +
    `- **Identifiant** : \`${i.id}\`\n` +
    line("Catégorie", i.category) +
    line("État de validation", STATUS_META[i.status].label) +
    line("Priorité", PRIORITY_META[i.priority].label) +
    line("Maturité", MATURITY_LABEL[i.maturity]) +
    line("Publiée le", i.publishedAt) +
    line("Version", i.version) +
    line("Découverte le", i.discoveredAt) +
    line("Actualisée le", i.updatedAt) +
    line("Description", i.description) +
    line(project === "dars" ? "Fonctionnalité potentielle pour DARS" : "Cas d'utilisation dans Le Dernier Soleil", i.useCase) +
    line("Module concerné", i.module) +
    line("Concerne", i.target ? TARGET_LABEL[i.target] : null) +
    line("Moteurs compatibles", i.engines?.join(", ")) +
    line("Source officielle", source) +
    line("Documentation", i.documentationUrl) +
    line("Dépôt GitHub", i.githubUrl) +
    line("Licence", i.license ? `${i.license}${i.openSource ? " (open source)" : ""}` : null) +
    line("Coût", `${COST_LABEL[i.cost.kind]}${i.cost.detail ? ` — ${i.cost.detail}` : ""}`) +
    line(project === "dars" ? "Compatibilité matérielle" : "Configuration matérielle", `${HARDWARE_META[i.hardware.compatibility].label}${i.hardware.detail ? ` — ${i.hardware.detail}` : ""}`) +
    line("Carte graphique", i.requirements?.gpu) +
    line("Mémoire graphique", gb(i.requirements?.vramGb)) +
    line("Mémoire vive", gb(i.requirements?.ramGb)) +
    line("Prérequis logiciels", i.requirements?.software?.join(", ")) +
    line("À savoir sur la configuration", i.requirements?.note) +
    line("Source de la configuration", i.requirements && (i.requirements.source.url ? `[${i.requirements.source.name}](${i.requirements.source.url})` : i.requirements.source.name)) +
    line("Méthode de test proposée", i.testMethod) +
    line("Difficulté d'intégration", DIFFICULTY_LABEL[i.difficulty]) +
    line("Temps d'apprentissage", i.learningTime) +
    line("Vidéo de démonstration", i.video ? `[${i.video.title}](${i.video.url})` : null) +
    list("Bénéfices attendus", i.benefits) +
    list(project === "dars" ? "Risques" : "Limitations", i.risks) +
    list("Dépendances", i.dependencies) +
    list("Alternatives", i.alternatives) +
    list("Historique", i.history.map((h) => `${h.date} — ${STATUS_META[h.status].label} : ${h.note}`))
  );
}

/** Version Markdown de la base, lisible par les agents IA. Toujours générée depuis le JSON : les deux restent cohérents. */
export function renderInnovationsMarkdown(file: InnovationFile): string {
  const groups = new Map<string, Innovation[]>();
  for (const item of [...file.items].sort((a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || a.name.localeCompare(b.name, "fr"))) {
    groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  }
  const head =
    `# ${TITLES[file.project]}\n\n` +
    `> Fichier généré automatiquement depuis \`data/innovations/${file.project}.json\`. Ne pas le modifier à la main : modifier le JSON, ce fichier suit.\n` +
    `> Rien ici n'est une décision : toute intégration dans le projet fait l'objet d'une décision distincte.\n\n` +
    (file.demo ? "> **Données de démonstration fictives.**\n\n" : "") +
    `Dernière mise à jour : ${file.updatedAt.slice(0, 10)} — ${file.items.length} fiche${file.items.length > 1 ? "s" : ""}.\n\n`;
  if (!file.items.length) return `${head}Aucune innovation enregistrée pour l'instant.\n`;
  const summary = `| Technologie | Catégorie | Priorité | État |\n|---|---|---|---|\n${file.items.map((i) => `| ${cell(i.name)} | ${cell(i.category)} | ${PRIORITY_META[i.priority].label} | ${STATUS_META[i.status].label} |`).join("\n")}\n\n`;
  return head + summary + [...groups].sort(([a], [b]) => a.localeCompare(b, "fr")).map(([category, items]) => `## ${category}\n\n${items.map((i) => renderEntry(i, file.project)).join("\n")}`).join("\n");
}
