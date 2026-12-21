import type { Briefing } from "./schema/briefing";

export type QualityIssue = { level: "warning" | "info"; section: string; message: string };

/**
 * Contrôle de qualité éditoriale (sans bloquer la publication) : ce qui est valide
 * mais pauvre ou absent. Affiché dans l'administration et dans la GitHub Action.
 */
export function qualityReport(b: Briefing): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const articles = [
    ...b.news.world.map((a) => ["Monde", a] as const),
    ...b.news.france.map((a) => ["France", a] as const),
    ...b.news.paris.map((a) => ["Paris", a] as const),
    ...b.technology.articles.map((a) => ["Tech", a] as const),
    ...b.psg.news.map((a) => ["PSG", a] as const),
    ...b.gaming.articles.map((a) => ["Jeux vidéo", a] as const),
    ...b.gameDevelopment.articles.map((a) => ["Développement de jeu", a] as const),
  ];
  for (const [section, a] of articles) {
    const major = a.importance === "lead" || a.importance === "major";
    if (major && !a.cover && !a.illustration) issues.push({ level: "warning", section, message: `« ${a.title} » : article important sans photo (cover) ni illustration à résoudre (illustration.wikipedia)` });
    if (major && a.blocks.length === 0 && !a.context) issues.push({ level: "info", section, message: `« ${a.title} » : aucun bloc de contenu ni contexte, l'article détaillé sera très court` });
  }
  if (!articles.some(([, a]) => a.importance === "lead") && !b.headlineArticleId) issues.push({ level: "info", section: "Une", message: "Aucun article « lead » : la une est choisie automatiquement" });
  if (!b.news.world.length) issues.push({ level: "info", section: "Monde", message: "Aucune actualité Monde" });
  if (!b.importantEmails.length) issues.push({ level: "info", section: "Mails", message: "Aucun mail important (rubrique vide)" });
  if (!b.transport) issues.push({ level: "warning", section: "Transports", message: "Pas d'état de la ligne 8 : le site affichera « État non confirmé »" });
  if (!b.weather) issues.push({ level: "info", section: "Météo", message: "Pas de conseil vestimentaire (les prévisions restent affichées en direct)" });
  if (!b.anecdote) issues.push({ level: "info", section: "Anecdote", message: "Pas d'anecdote informatique" });
  if (!Object.keys(b.freshness).length) issues.push({ level: "info", section: "Fraîcheur", message: "Aucune date de vérification par rubrique (freshness)" });
  return issues;
}
