import "server-only";
import type { Article, Briefing } from "./schema/briefing";
import { autoIllustration, resolveIllustration, subjectCandidates } from "./services/wikimedia";

/** Sujets par défaut, uniquement quand le sujet de l'illustration est certain (rubrique PSG = le club). */
const SECTION_DEFAULT: Partial<Record<string, { wikipedia: string }>> = {
  psg: { wikipedia: "fr:Parc des Princes" },
};

// Seuls les sujets publics sont envoyés à Wikipédia, jamais le résumé complet.
function topics(article: Article, section: string): string[] {
  const title = article.title;
  const hints = [title, article.category, ...(article.tags ?? [])].join(" ");
  const exact: string[] = [];
  const related: string[] = [];
  if (/\b(?:GTA|Grand Theft Auto)\s*(?:6|VI)\b/i.test(hints)) {
    exact.push("Grand Theft Auto VI");
    related.push("Grand Theft Auto", "Jeu vidéo");
  }
  if (/\bagents? (?:d['’])?(?:IA|intelligents?)\b/i.test(hints)) exact.push("Agent intelligent");
  if (/\bIA\b|intelligence artificielle/i.test(hints)) related.push("Intelligence artificielle", "Centre de données");
  if (/cyberattaque|cybersécurité|fuite de données/i.test(hints)) related.push("Sécurité informatique");
  if (/\bGPU\b|carte graphique/i.test(hints)) related.push("Processeur graphique");
  if (section === "jeux" || section === "gamedev") related.push("Jeu vidéo");
  return [...new Set([...exact, ...subjectCandidates(title).slice(0, 2), ...(article.tags ?? []).slice(0, 1), ...related, ...(article.tags ?? [])])];
}

async function withIllustration(article: Article, section: string): Promise<Article> {
  if (article.cover) return article;
  const alt = `Illustration : ${article.title}`;
  // 1. Sujet indiqué par ChatGPT ; 2. sujet déduit du titre (nom exact) ; 3. sujet par défaut de la rubrique.
  let image = article.illustration ? await resolveIllustration(article.illustration, alt) : null;
  if (!image) image = await autoIllustration(article.title, alt, topics(article, section));
  if (!image && SECTION_DEFAULT[section]) image = await resolveIllustration(SECTION_DEFAULT[section], alt);
  if (!image) return article;
  return { ...article, cover: { ...image, alt, caption: image.caption ?? "Illustration du sujet, pas une photographie de l'événement." } };
}

async function mapArticles<T extends Article>(list: T[], section: string): Promise<T[]> {
  return Promise.all(list.map((a) => withIllustration(a, section) as Promise<T>));
}

/**
 * Enrichit l'édition affichée : chaque article sans photo reçoit, si possible, une illustration
 * autorisée (Wikipédia / Commons) clairement marquée comme telle. Les données publiées ne sont pas modifiées.
 */
export async function enrichBriefing(b: Briefing): Promise<Briefing> {
  if (process.env.DAILY_DISABLE_LIVE === "1") return b;
  try {
    const [world, france, paris, tech, psg, gaming, gamedev] = await Promise.all([
      mapArticles(b.news.world, "monde"),
      mapArticles(b.news.france, "france"),
      mapArticles(b.news.paris, "paris"),
      mapArticles(b.technology.articles, "tech"),
      mapArticles(b.psg.news, "psg"),
      mapArticles(b.gaming.articles, "jeux"),
      mapArticles(b.gameDevelopment.articles, "gamedev"),
    ]);
    return { ...b, news: { world, france, paris }, technology: { ...b.technology, articles: tech }, psg: { ...b.psg, news: psg }, gaming: { ...b.gaming, articles: gaming }, gameDevelopment: { ...b.gameDevelopment, articles: gamedev } };
  } catch {
    return b;
  }
}
