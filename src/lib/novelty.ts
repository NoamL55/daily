import type { Article, Briefing } from "./schema/briefing";

/**
 * Mémoire des sujets : ce que les éditions précédentes ont déjà présenté.
 * Un sujet déjà vu ne revient que si l'article explique ce qui a changé (`followUp.change`).
 * Module pur : lecture seule, aucune édition n'est modifiée.
 */
export type Subject = { date: string; id: string; title: string; section: string; urls: string[]; publishedAt?: string };
export type Repeat = { id: string; title: string; section: string; previous: { date: string; id: string; title: string }; why: "identifiant" | "titre" | "source" | "sujet proche" };

type Listed = { section: string; article: Article; list: "world" | "france" | "paris" | "tech" | "psg" | "gaming" | "gamedev" };

export function newsArticles(b: Briefing): Listed[] {
  const of = (list: Listed["list"], section: string, items: Article[]) => items.map((article) => ({ section, article, list }));
  return [
    ...of("world", "Monde", b.news.world), ...of("france", "France", b.news.france), ...of("paris", "Paris", b.news.paris),
    ...of("tech", "Informatique et IA", b.technology.articles), ...of("psg", "PSG", b.psg.news),
    ...of("gaming", "Jeux vidéo", b.gaming.articles), ...of("gamedev", "Développement de jeu", b.gameDevelopment.articles),
  ];
}

const STOP = new Set("avec dans pour plus sans sous leur leurs cette sont etre avoir fait faire apres avant entre tout tous toute toutes comme mais donc ainsi depuis contre vers chez nouveau nouvelle nouveaux nouvelles annonce annoncent sera seront deja aussi selon apres jour".split(" "));
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Mots porteurs de sens ; les nombres comptent (« 5.6 » et « 5.7 » sont deux sujets). */
const terms = (s: string) => new Set(fold(s).split(" ").filter((w) => (/\d/.test(w) || w.length >= 4) && !STOP.has(w)));

/** Adresse comparable : sans protocole, www, ancre ni paramètres de suivi. Une page d'accueil n'identifie pas un sujet. */
export function urlKey(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, "");
    if (!path) return null;
    const kept = [...u.searchParams].filter(([k]) => !/^(utm_|fbclid|gclid|ref$|source$)/i.test(k)).sort().map(([k, v]) => `${k}=${v}`).join("&");
    return `${u.hostname.replace(/^www\./, "")}${path}${kept ? `?${kept}` : ""}`.toLowerCase();
  } catch {
    return null;
  }
}

const urlsOf = (a: Article) => a.sources.map((s) => urlKey(s.url)).filter((u): u is string => Boolean(u));

export function subjectsOf(date: string, b: Briefing): Subject[] {
  return newsArticles(b).map(({ section, article }) => ({ date, id: article.id, title: article.title, section, urls: urlsOf(article), publishedAt: article.publishedAt }));
}

function similarity(a: Set<string>, b: Set<string>): number {
  if (a.size < 3 || b.size < 3) return 0;
  const common = [...a].filter((w) => b.has(w)).length;
  // Des nombres différents (score, version, date) désignent des sujets différents.
  const digits = (s: Set<string>) => [...s].filter((w) => /\d/.test(w)).sort().join(" ");
  if (digits(a) !== digits(b)) return 0;
  return common / (a.size + b.size - common);
}

/** Même sujet qu'une édition passée ? La plus récente l'emporte. */
export function findRepeat(article: Article, section: string, past: Subject[]): Repeat | null {
  const title = fold(article.title);
  const mine = terms(article.title);
  const urls = new Set(urlsOf(article));
  const hit = (p: Subject, why: Repeat["why"]): Repeat => ({ id: article.id, title: article.title, section, previous: { date: p.date, id: p.id, title: p.title }, why });
  let near: Repeat | null = null;
  for (const p of [...past].sort((a, b) => b.date.localeCompare(a.date))) {
    if (p.id === article.id) return hit(p, "identifiant");
    if (fold(p.title) === title) return hit(p, "titre");
    const score = similarity(mine, terms(p.title));
    // Une même page peut suivre plusieurs sujets : la source commune ne suffit que si les titres se recoupent un peu.
    if (p.urls.some((u) => urls.has(u)) && score >= 0.2) return hit(p, "source");
    if (!near && score >= 0.6) near = hit(p, "sujet proche");
  }
  return near;
}

export function findRepeats(b: Briefing, past: Subject[]): Repeat[] {
  const before = past.filter((p) => p.date < b.date);
  return newsArticles(b).flatMap(({ section, article }) => {
    if (article.followUp?.change.trim()) return [];
    const r = findRepeat(article, section, before);
    return r ? [r] : [];
  });
}

/** Édition sans les sujets déjà présentés. Les données durables (matchs, rendez-vous, blessures) ne sont pas concernées. */
export function withoutRepeats(b: Briefing, repeats: Repeat[]): Briefing {
  if (!repeats.length) return b;
  const ids = new Set(repeats.map((r) => r.id));
  const keep = <T extends { id: string }>(list: T[]) => list.filter((a) => !ids.has(a.id));
  return {
    ...b,
    news: { world: keep(b.news.world), france: keep(b.news.france), paris: keep(b.news.paris) },
    technology: { ...b.technology, articles: keep(b.technology.articles) },
    psg: { ...b.psg, news: keep(b.psg.news) },
    gaming: { ...b.gaming, articles: keep(b.gaming.articles) },
    gameDevelopment: { ...b.gameDevelopment, articles: keep(b.gameDevelopment.articles) },
    headlineArticleId: b.headlineArticleId && ids.has(b.headlineArticleId) ? undefined : b.headlineArticleId,
  };
}

type Extra = { id: string; title?: string; text: string };
export type PastExtras = { date: string; anecdote?: Extra; joke?: Extra };

/** Anecdote ou blague déjà publiée : même identifiant ou même texte. */
export function repeatedExtras(b: Briefing, past: PastExtras[]): Array<"anecdote" | "joke"> {
  return (["anecdote", "joke"] as const).filter((k) => {
    const mine = b[k];
    return mine && past.some((p) => p.date < b.date && p[k] && (p[k]!.id === mine.id || fold(p[k]!.text) === fold(mine.text)));
  });
}
