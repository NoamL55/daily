import "server-only";
import { databaseConfigured } from "@/lib/db/client";
import { loadInnovations } from "@/lib/innovations";
import { PROJECT_META } from "@/lib/innovation-meta";
import { deepLink } from "@/lib/links";
import { listCourseNotes } from "@/lib/school/notes";
import { todayParis } from "@/lib/time";
import { allArticles, listEditions, loadBriefing, type ArticleSection } from "./briefings";
import { withEdition, type Tone } from "./nav";
import { articleContentBlocks, type Article, type Block, type Briefing } from "./schema/briefing";
import { DATE_RE, getStore } from "./store";

/* ---------- Rubriques interrogeables ---------- */

export type SearchSection = ArticleSection | "planning" | "mails" | "blessures" | "matchs" | "anecdotes" | "securite" | "dars" | "soleil" | "resumes";

export const SEARCH_SECTIONS: Record<SearchSection, { label: string; tone: Tone }> = {
  monde: { label: "Monde", tone: "news" },
  france: { label: "France", tone: "news" },
  paris: { label: "Paris", tone: "news" },
  tech: { label: "Tech & IA", tone: "tech" },
  psg: { label: "PSG", tone: "psg" },
  jeux: { label: "Jeux vidéo", tone: "gaming" },
  gamedev: { label: "Développement de jeu", tone: "lastsun" },
  planning: { label: "Planning", tone: "planning" },
  mails: { label: "Mails", tone: "mails" },
  blessures: { label: "Blessures PSG", tone: "psg" },
  matchs: { label: "Matchs PSG", tone: "psg" },
  anecdotes: { label: "Anecdotes", tone: "motivation" },
  securite: { label: "Alertes de sécurité", tone: "security" },
  dars: { label: "DARS", tone: "dars" },
  soleil: { label: "Le Dernier Soleil", tone: "lastsun" },
  resumes: { label: "Résumés de cours", tone: "planning" },
};

export function isSearchSection(value: unknown): value is SearchSection {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SEARCH_SECTIONS, value);
}

/* ---------- Normalisation (fonctions pures) ---------- */

const LIGATURES: Record<string, string> = { œ: "oe", æ: "ae", ß: "ss", "’": "'", "‘": "'", ʼ: "'" };

function foldRaw(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[œæß’‘ʼ]/g, (c) => LIGATURES[c] ?? c);
}

/** Minuscules, sans accents ni ligatures, espaces réduits : « Élève  Œuvre » devient « eleve oeuvre ». */
export function normalizeText(s: string): string {
  return foldRaw(s).replace(/\s+/g, " ").trim();
}

/** Mots recherchés, normalisés et dédoublonnés. */
export function queryTerms(query: string): string[] {
  return [...new Set(normalizeText(query).split(" ").filter(Boolean))].slice(0, 12);
}

export type TextFields = { title?: string | null; summary?: string | null; body?: string | null };

const WEIGHT = { title: 10, summary: 4, body: 1 } as const;

function scoreNormalized(title: string, summary: string, body: string, terms: string[]): number {
  if (!terms.length) return 0;
  let score = 0;
  for (const term of terms) {
    const inTitle = title.includes(term);
    const inSummary = summary.includes(term);
    const inBody = body.includes(term);
    if (!inTitle && !inSummary && !inBody) return 0;
    score += (inTitle ? WEIGHT.title : 0) + (inSummary ? WEIGHT.summary : 0) + (inBody ? WEIGHT.body : 0);
  }
  if (terms.length > 1 && title.includes(terms.join(" "))) score += WEIGHT.title;
  return score;
}

/**
 * Pertinence d'un élément pour une requête. 0 si un seul des mots manque (tous sont requis)
 * ou si la requête est vide. Un mot trouvé dans le titre pèse plus que dans le résumé,
 * lui-même plus que dans le corps.
 */
export function matchScore(textFields: TextFields, query: string): number {
  return scoreNormalized(normalizeText(textFields.title ?? ""), normalizeText(textFields.summary ?? ""), normalizeText(textFields.body ?? ""), queryTerms(query));
}

/** Version normalisée d'un texte avec, pour chaque caractère, sa position dans l'original. */
function foldWithMap(s: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const folded = foldRaw(s[i]);
    for (let j = 0; j < folded.length; j++) {
      text += folded[j];
      map.push(i);
    }
  }
  return { text, map };
}

function hitRanges(text: string, terms: string[]): Array<[number, number]> {
  if (!text || !terms.length) return [];
  const { text: folded, map } = foldWithMap(text);
  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    let from = 0;
    while (ranges.length < 400) {
      const at = folded.indexOf(term, from);
      if (at < 0) break;
      ranges.push([map[at], map[at + term.length - 1] + 1]);
      from = at + term.length;
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}

export type HighlightPart = { text: string; hit: boolean };

/** Découpe un texte en segments, en marquant ceux qui correspondent à un mot recherché (aucun HTML). */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const ranges = hitRanges(text, queryTerms(query));
  if (!ranges.length) return text ? [{ text, hit: false }] : [];
  const parts: HighlightPart[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) parts.push({ text: text.slice(cursor, start), hit: false });
    parts.push({ text: text.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), hit: false });
  return parts;
}

const EXCERPT_RADIUS = 90;

/** Extrait d'environ 180 caractères centré sur la première occurrence d'un mot recherché. */
export function excerptAround(text: string, query: string, radius: number = EXCERPT_RADIUS): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const first = hitRanges(clean, queryTerms(query))[0];
  let start = first ? Math.max(0, first[0] - radius) : 0;
  let end = Math.min(clean.length, (first ? first[1] : 0) + radius + (first ? 0 : radius));
  if (start > 0) {
    const space = clean.indexOf(" ", start);
    if (space >= 0 && space < (first ? first[0] : end)) start = space + 1;
  }
  if (end < clean.length) {
    const space = clean.lastIndexOf(" ", end);
    if (space > (first ? first[1] : start)) end = space;
  }
  return `${start > 0 ? "… " : ""}${clean.slice(start, end)}${end < clean.length ? " …" : ""}`;
}

/* ---------- Index ---------- */

type Entry = {
  section: SearchSection;
  title: string;
  /** Texte d'où l'extrait est tiré, du plus au moins important. */
  texts: string[];
  href: string;
  sources: string[];
  nTitle: string;
  nSummary: string;
  nBody: string;
  nSources: string[];
};

function join(parts: Array<string | number | null | undefined>): string {
  return parts.filter((p) => p !== null && p !== undefined && p !== "").join(" · ");
}

function blockText(block: Block): string {
  switch (block.type) {
    case "text":
      // La syntaxe légère des paragraphes (**gras**, [lien](url)) ne doit pas polluer les extraits.
      return block.text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*/g, "");
    case "image":
      return join([block.image.caption, block.image.alt]);
    case "gallery":
      return join(block.images.map((i) => i.caption));
    case "chart":
      return join([block.chart.title, block.chart.description]);
    case "table":
      return join([block.caption, ...block.columns, ...block.rows.flat()]);
    case "quote":
      return join([block.text, block.author, block.role]);
    case "stat":
      return join([block.label, `${block.value}${block.unit ? ` ${block.unit}` : ""}`, block.delta]);
    case "video":
      return block.title;
    case "alert":
      return join([block.title, block.text]);
    case "timeline":
      return join([block.title, ...block.events.flatMap((e) => [e.date, e.title, e.text])]);
    case "list":
      return block.items.join(" · ");
  }
}

function entry(section: SearchSection, title: string, summary: string, body: string, href: string, sources: Array<string | undefined>): Entry {
  const names = [...new Set(sources.filter((s): s is string => Boolean(s)))];
  return {
    section,
    title,
    texts: [summary, body].filter(Boolean),
    href,
    sources: names,
    nTitle: normalizeText(title),
    nSummary: normalizeText(summary),
    nBody: normalizeText(`${body} ${names.join(" ")}`),
    nSources: names.map(normalizeText),
  };
}

function articleEntry(article: Article, section: ArticleSection, date: string): Entry {
  const summary = join([article.subtitle, article.summary, article.tags?.join(", ")]);
  const body = join([
    ...articleContentBlocks(article).map(blockText),
    article.context,
    article.consequences,
    article.category,
    ...(article.keyFigures ?? []).map((k) => `${k.label} ${k.value}`),
  ]);
  // Même forme que articleHref (components/sections/Articles) : la lib ne dépend pas des composants.
  return entry(section, article.title, summary, body, `/article/${date}/${encodeURIComponent(article.id)}`, article.sources.map((s) => s.name));
}

function buildEntries(b: Briefing): Entry[] {
  const date = b.date;
  const entries: Entry[] = allArticles(b).map(({ article, section }) => articleEntry(article, section, date));
  for (const m of b.importantEmails) {
    entries.push(entry("mails", m.subject, join([m.from, m.summary]), join([m.action, m.deadline]), withEdition("/mails", date), []));
  }
  for (const e of b.schedule) {
    entries.push(entry("planning", e.title, join([e.start && e.end ? `${e.start} – ${e.end}` : e.start, e.location, e.description]), "", withEdition("/planning", date), []));
  }
  for (const i of b.psg.injuries) {
    entries.push(
      entry("blessures", i.player, join([i.injury, i.lastUpdate]), join([i.position, i.since, i.expectedReturn, ...i.history.map((h) => `${h.date} ${h.note}`)]), withEdition("/psg", date), [i.source.name, ...i.history.map((h) => h.source?.name)]),
    );
  }
  for (const m of b.psg.matches) {
    const score = m.score ? ` (${m.score.home} – ${m.score.away})` : "";
    entries.push(
      entry("matchs", `${m.home.name} – ${m.away.name}${score}`, join([m.competition, m.round, m.venue]), join([m.broadcast, ...(m.scorers ?? []).map((s) => `${s.player} ${s.minute}`)]), withEdition("/psg", date), [m.source.name]),
    );
  }
  if (b.anecdote) entries.push(entry("anecdotes", b.anecdote.title, join([b.anecdote.year, b.anecdote.text]), "", withEdition("/", date), [b.anecdote.source.name]));
  for (const a of b.technology.securityAlerts) {
    entries.push(entry("securite", a.title, join([a.cve, a.summary]), join([a.affected, a.fix]), withEdition("/tech", date), [a.source.name]));
  }
  return entries;
}

/** Cache mémoire par date, reconstruit dès que `updatedAt` de l'édition change. */
const indexCache = new Map<string, { updatedAt: string; entries: Entry[] }>();

async function entriesFor(date: string, updateNames: string[]): Promise<Entry[]> {
  const outcome = await loadBriefing(date, updateNames);
  if (!outcome?.ok || outcome.value.briefing.status === "draft") {
    indexCache.delete(date);
    return [];
  }
  const { briefing } = outcome.value;
  const cached = indexCache.get(date);
  if (cached?.updatedAt === briefing.updatedAt) return cached.entries;
  const entries = buildEntries(briefing);
  indexCache.set(date, { updatedAt: briefing.updatedAt, entries });
  return entries;
}

/** Fiches des projets et résumés de cours : hors édition, datés de leur dernière mise à jour. Une panne ne bloque pas la recherche. */
async function standingEntries(): Promise<Array<Entry & { date: string }>> {
  const projects = (["dars", "le-dernier-soleil"] as const).map(async (project) => {
    const { file } = await loadInnovations(project);
    return file.items.map((i) => ({
      ...entry(project === "dars" ? "dars" : "soleil", i.name, join([i.category, i.useCase]), join([i.description, i.license, ...(i.tags ?? [])]), deepLink(PROJECT_META[project].href, { params: { fiche: i.id } }), [i.officialSource.name]),
      date: i.updatedAt ?? i.discoveredAt,
    }));
  });
  const notes = databaseConfigured()
    ? listCourseNotes().then((list) => list.map((n) => ({ ...entry("resumes", n.title || n.course, join([n.title ? n.course : null, n.text]), "", `/ecole?vue=resumes&cours=${encodeURIComponent(n.courseIds[0])}`, []), date: todayParis(new Date(n.startAt)) })))
    : Promise.resolve([]);
  return (await Promise.all([...projects, notes].map((p) => p.catch(() => [])))).flat();
}

/* ---------- Recherche ---------- */

export type SearchOptions = {
  q?: string | null;
  /** Rubrique (clé de SEARCH_SECTIONS). Toute autre valeur est ignorée. */
  section?: string | null;
  /** Nom de source, complet ou partiel, insensible à la casse et aux accents. */
  source?: string | null;
  /** Bornes de dates d'édition incluses, AAAA-MM-JJ. */
  from?: string | null;
  to?: string | null;
  /** Nombre maximal de résultats (60 par défaut, 200 au plus). */
  limit?: number;
};

export type SearchResult = { date: string; section: SearchSection; title: string; excerpt: string; href: string; score: number };

export type SearchOutcome = {
  results: SearchResult[];
  /** Nombre total de correspondances avant application de `limit`. */
  total: number;
  /** Nombre d'éditions parcourues. */
  editions: number;
  /** Noms de toutes les sources rencontrées dans les éditions parcourues (pour le filtre). */
  sources: string[];
};

const BATCH = 8;

/** Recherche détaillée : résultats, total et liste des sources disponibles. */
export async function searchIndex(options: SearchOptions = {}): Promise<SearchOutcome> {
  const terms = queryTerms(options.q ?? "");
  const section = isSearchSection(options.section) ? options.section : null;
  const source = normalizeText(options.source ?? "");
  const from = options.from && DATE_RE.test(options.from) ? options.from : null;
  const to = options.to && DATE_RE.test(options.to) ? options.to : null;
  const limit = Math.min(200, Math.max(1, Math.floor(options.limit ?? 60)));
  const active = terms.length > 0 || Boolean(section) || Boolean(source);

  const [all, index, standing] = await Promise.all([listEditions(), getStore().index(), active ? standingEntries() : []]);
  for (const date of indexCache.keys()) if (!all.includes(date)) indexCache.delete(date);
  const dates = all.filter((d) => (!from || d >= from) && (!to || d <= to));

  const sources = new Map<string, string>();
  const results: SearchResult[] = [];
  const query = terms.join(" ");
  const consider = (e: Entry, date: string) => {
    if (section && e.section !== section) return;
    if (source && !e.nSources.some((s) => s.includes(source))) return;
    // Sans mot recherché, les filtres seuls servent à parcourir une rubrique ou une source.
    const score = terms.length ? scoreNormalized(e.nTitle, e.nSummary, e.nBody, terms) : 1;
    if (score <= 0) return;
    const best = e.texts.find((t) => hitRanges(t, terms).length > 0) ?? e.texts[0] ?? "";
    results.push({ date, section: e.section, title: e.title, excerpt: excerptAround(best, query), href: e.href, score });
  };
  for (const e of standing) if ((!from || e.date >= from) && (!to || e.date <= to)) consider(e, e.date);
  for (let i = 0; i < dates.length; i += BATCH) {
    const batch = dates.slice(i, i + BATCH);
    const loaded = await Promise.all(batch.map((date) => entriesFor(date, index.updates[date] ?? [])));
    loaded.forEach((entries, k) => {
      const date = batch[k];
      for (const e of entries) {
        e.sources.forEach((name, n) => {
          if (!sources.has(e.nSources[n])) sources.set(e.nSources[n], name);
        });
        if (active) consider(e, date);
      }
    });
  }

  results.sort((a, b) => b.score - a.score || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) || a.title.localeCompare(b.title, "fr"));
  return {
    results: results.slice(0, limit),
    total: results.length,
    editions: dates.length,
    sources: [...sources.values()].sort((a, b) => a.localeCompare(b, "fr")),
  };
}

/**
 * Recherche plein texte dans toutes les éditions conservées : insensible à la casse et aux accents,
 * tous les mots doivent être présents. Résultats triés par pertinence puis par date décroissante.
 */
export async function searchBriefings(options: SearchOptions = {}): Promise<SearchResult[]> {
  return (await searchIndex(options)).results;
}
