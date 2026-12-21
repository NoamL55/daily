import "server-only";
import type { Article, Briefing } from "./schema/briefing";
import { autoIllustration, resolveIllustration } from "./services/wikimedia";

/** Sujets par défaut, uniquement quand le sujet de l'illustration est certain (rubrique PSG = le club). */
const SECTION_DEFAULT: Partial<Record<string, { wikipedia: string }>> = {
  psg: { wikipedia: "fr:Parc des Princes" },
};

async function withIllustration(article: Article, section: string): Promise<Article> {
  if (article.cover) return article;
  const alt = `Illustration : ${article.title}`;
  // 1. Sujet indiqué par ChatGPT ; 2. sujet déduit du titre (nom exact) ; 3. sujet par défaut de la rubrique.
  let image = article.illustration ? await resolveIllustration(article.illustration, alt) : null;
  if (!image) image = await autoIllustration(article.title, alt, article.tags ?? []);
  if (!image && SECTION_DEFAULT[section]) image = await resolveIllustration(SECTION_DEFAULT[section], alt);
  if (!image) return article;
  return { ...article, cover: { ...image, caption: image.caption ?? "Illustration du sujet, pas une photographie de l'événement." } };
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
