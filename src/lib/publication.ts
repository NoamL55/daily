import "server-only";
import { fresh, listEditions, loadBriefing, subjectMemory, type SubjectMemory } from "./briefings";
import { hasContent } from "./schema/salvage";
import { checkBriefingContent, formatIssue } from "./quality";
import type { Repeat } from "./novelty";
import type { Briefing } from "./schema/briefing";
import { getStore } from "./store";
import { addDays, todayParis } from "./time";

/**
 * État réel d'une publication, en trois étapes distinctes : enregistrée dans le dépôt, contenu valide, visible sur le site.
 * Calculé à partir de ce que le site lit vraiment : c'est ce contrôle, gratuit, qui remplace la vérification
 * automatique du dépôt privé.
 */
export type PublicationReport = {
  date: string;
  file: string;
  recorded: boolean;
  valid: boolean;
  online: boolean;
  draft: boolean;
  /** Raisons du refus complet. */
  errors: string[];
  /** Éléments écartés : le reste de l'édition est en ligne. */
  removed: string[];
  /** Les mêmes, sans intitulé pour les rubriques personnelles : seule version écrite dans le dépôt. */
  removedMasked: string[];
  updates: { applied: string[]; rejected: Array<{ name: string; errors: string[] }>; ignored: string[] };
  repeats: Repeat[];
  advice: string[];
  sections: Array<{ key: string; label: string; count: number }>;
  /** Édition enregistrée sur une autre branche que celle du site : jamais lue. */
  strayBranches: string[];
};

const PERSONAL = /^(importantEmails|schedule|courseSummaries|actions|transport)\b/;

export function sectionCounts(b: Briefing): PublicationReport["sections"] {
  const rows: Array<[string, string, number]> = [
    ["importantEmails", "Mails", b.importantEmails.length],
    ["weather", "Conseil météo", Number(Boolean(b.weather))],
    ["transport", "Transports", Number(Boolean(b.transport))],
    ["news", "Actualités", b.news.world.length + b.news.france.length + b.news.paris.length],
    ["psg", "PSG", b.psg.news.length + b.psg.injuries.length],
    ["technology", "Informatique et IA", b.technology.articles.length],
    ["gaming", "Jeux vidéo", b.gaming.articles.length],
    ["darsInnovations", "Découvertes DARS", b.darsInnovations.length],
    ["lastSunInnovations", "Découvertes Le Dernier Soleil", b.lastSunInnovations.length],
    ["motivation", "Motivation", Number(Boolean(b.motivation))],
    ["anecdote", "Anecdote", Number(Boolean(b.anecdote))],
  ];
  return rows.map(([key, label, count]) => ({ key, label, count }));
}

export async function publicationReport(date = todayParis(), now = new Date()): Promise<PublicationReport> {
  const store = getStore();
  const index = await store.index();
  const report: PublicationReport = {
    date, file: `data/briefings/${date}.json`, recorded: index.briefings.includes(date), valid: false, online: false, draft: false,
    errors: [], removed: [], removedMasked: [], updates: { applied: [], rejected: [], ignored: [] }, repeats: [], advice: [], sections: [], strayBranches: [],
  };
  if (!report.recorded) {
    report.strayBranches = await store.strayEditions(date).catch(() => []);
    if (index.updates[date]?.length) report.errors.push(`Des actualisations existent, mais le fichier ${report.file} manque : sans lui, elles ne s'affichent pas.`);
    return report;
  }
  const outcome = await loadBriefing(date, index.updates[date] ?? []);
  if (!outcome) return { ...report, recorded: false };
  if (!outcome.ok) return { ...report, errors: outcome.errors };
  const { briefing: b, removed, appliedUpdates, rejectedUpdates, ignoredUpdates } = outcome.value;
  const memory = await subjectMemory(date, index.briefings, index.updates);
  const { repeats } = fresh(b, memory);
  const history = memory.extras.map((e) => ({ date: e.date, anecdote: e.anecdote, joke: e.joke }));
  return {
    ...report,
    valid: true,
    draft: b.status === "draft",
    online: b.status !== "draft" && date <= todayParis(now),
    errors: hasContent(b) ? [] : ["L'édition est valide mais vide : aucune rubrique n'est remplie."],
    removed: removed.map((r) => `${r.path}${r.label ? ` (${r.label})` : ""} : ${r.reason}`),
    removedMasked: removed.map((r) => `${r.path}${r.label && !PERSONAL.test(r.path) ? ` (${r.label})` : ""} : ${r.reason}`),
    updates: { applied: appliedUpdates.map((u) => u.name), rejected: rejectedUpdates, ignored: ignoredUpdates },
    repeats,
    advice: checkBriefingContent(b, { history, now }).filter((i) => i.level !== "info").map(formatIssue).slice(0, 40),
    sections: sectionCounts(b),
  };
}

const short = (memory: SubjectMemory, since: string) =>
  memory.subjects.filter((s) => s.date >= since).map((s) => ({ date: s.date, rubrique: s.section, id: s.id, titre: s.title, sources: s.urls.slice(0, 2) }));

/**
 * Fichier déposé dans le dépôt privé (data/etat-publication.json) : le retour lu par ChatGPT quand il passe par GitHub.
 * Aucune donnée d'agenda, de trajet ou de décision.
 */
export async function publicationStatusFile(now = new Date()): Promise<{ key: string; json: string }> {
  const body = { explication: "Écrit par DAILY après lecture réelle de l'édition, seulement quand quelque chose change : une heure ancienne ne signale donc pas une panne. Ne pas modifier.", ...(await publicationState(todayParis(now), now)) };
  const key = JSON.stringify(body);
  return { key, json: `${JSON.stringify({ verifieLe: now.toISOString(), ...body }, null, 2)}\n` };
}

/** État d'une édition et mémoire des sujets, sans rien de personnel : ce que ChatGPT peut lire, par le dépôt ou le connecteur. */
export async function publicationState(date = todayParis(), now = new Date()) {
  const today = todayParis(now);
  const [report, index] = await Promise.all([publicationReport(date, now), getStore().index()]);
  // Mémoire arrêtée à aujourd'hui inclus : ce que la prochaine édition ne doit pas répéter.
  const memory = await subjectMemory(addDays(today, 1), await listEditions(), index.updates);
  return {
    edition: {
      date: report.date,
      fichier: report.file,
      enregistree: report.recorded,
      valide: report.valid,
      enLigne: report.online,
      erreurs: report.errors,
      elementsEcartes: report.removedMasked,
      actualisations: { appliquees: report.updates.applied, refusees: report.updates.rejected, remplacees: report.updates.ignored },
      sujetsDejaPresentes: report.repeats.map((r) => `« ${r.title} » : déjà présenté le ${r.previous.date} (${r.why})`),
      // Les intitulés de mails restent dans l'édition : ils n'ont rien à faire dans un compte rendu.
      aAmeliorer: report.advice.map((a) => (/^\[Mails?/.test(a) ? a.replace(/« [^»]* »/g, "« … »") : a)),
      rubriques: Object.fromEntries(report.sections.map((s) => [s.key, s.count])),
      autresBranches: report.strayBranches,
    },
    memoire: {
      note: "Sujets des 21 dernières éditions. Ne pas les reprendre, sauf évolution réelle expliquée dans followUp.change.",
      sujets: short(memory, addDays(today, -45)),
      anecdotes: memory.extras.flatMap((e) => (e.anecdote ? [{ date: e.date, id: e.anecdote.id, titre: e.anecdote.title }] : [])),
      blagues: memory.extras.flatMap((e) => (e.joke ? [{ date: e.date, id: e.joke.id, texte: e.joke.text }] : [])),
    },
  };
}
