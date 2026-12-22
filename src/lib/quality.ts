import type { Article, Block, Briefing, Chart, ImageRef, SectionKey, Source } from "./schema/briefing";
import { validateBriefing } from "./schema/validate";

/**
 * Validateur éditorial d'un briefing, avant et après publication.
 *
 * Deux niveaux s'ajoutent à la validation du schéma (src/lib/schema/validate.ts) :
 * - erreur : le contenu est incohérent ou faux (match « terminé » sans score, heure de fin avant le début,
 *   vérification datée dans le futur, image sans crédit alors que sa licence l'exige, blague déjà publiée…) ;
 * - avertissement : le contenu est valide mais incomplet ou suspect (rubrique non vérifiée, doublon de titre,
 *   source sans adresse, image sans licence…) ;
 * - information : simple remarque.
 *
 * Aucune dépendance serveur : utilisable dans l'administration (navigateur), la route /api/v1/validate
 * et le script scripts/validate-data.ts.
 */

/** Texte qui décrit l'état du site ou de la publication au lieu de s'adresser au lecteur. */
export function isTechnicalText(text: string): boolean {
  return /(?<![\p{L}\p{N}])(daily|briefing|édition|publication|synchronis\p{L}*|json|github|api|jeton|schéma|dépôt|valid(ée?|ation)|généré\p{L}*|mise à jour|actualisation)(?![\p{L}\p{N}])/iu.test(text.normalize("NFC"));
}

export type IssueLevel = "error" | "warning" | "info";
export type CheckIssue = { level: IssueLevel; code: string; section: string; path?: string; message: string };

/** Ce qu'il faut connaître d'une édition antérieure pour l'anti-répétition. */
export type PastEdition = { date: string; anecdote?: { id?: string; title?: string; text?: string } | null; joke?: { id?: string; text?: string } | null };

export type CheckOptions = {
  /** Date tirée du nom du fichier (AAAA-MM-JJ) : doit être égale au champ date. */
  fileDate?: string;
  /** Heure de référence pour détecter les vérifications datées dans le futur (défaut : maintenant). */
  now?: Date;
  /** Tolérance d'horloge pour les dates futures, en millisecondes (défaut : 5 minutes). */
  futureToleranceMs?: number;
  /** Éditions précédentes (au moins les 30 dernières) pour l'anti-répétition des anecdotes et blagues. */
  history?: PastEdition[];
};

export type CheckResult = { ok: boolean; errors: CheckIssue[]; warnings: CheckIssue[]; infos: CheckIssue[]; briefing?: Briefing };

/* ---------- Règles d'images ---------- */

/** Hôtes dont les images sont libres de droits ou sous licence claire (licence et crédit attendus). */
export const TRUSTED_IMAGE_HOSTS = ["upload.wikimedia.org", "images.unsplash.com", "plus.unsplash.com", "images.pexels.com", "cdn.pixabay.com", "pixabay.com"];

/** Hôtes refusés : agences et banques payantes, réseaux sociaux, miniatures de moteurs de recherche (droits non cédés, liens instables). */
export const BLOCKED_IMAGE_HOSTS = [
  "gettyimages.com",
  "gettyimages.fr",
  "istockphoto.com",
  "shutterstock.com",
  "alamy.com",
  "afp.com",
  "reuters.com",
  "apnews.com",
  "abacapress.com",
  "panoramic.fr",
  "maxppp.com",
  "fbcdn.net",
  "cdninstagram.com",
  "pbs.twimg.com",
  "encrypted-tbn0.gstatic.com",
  "encrypted-tbn1.gstatic.com",
  "encrypted-tbn2.gstatic.com",
  "encrypted-tbn3.gstatic.com",
  "mm.bing.net",
  "lookaside.fbsbx.com",
];

const hostMatches = (host: string, list: string[]) => list.some((h) => host === h || host.endsWith(`.${h}`));

/** Licences qui imposent de citer l'auteur. */
export function licenseRequiresCredit(license: string): boolean {
  if (/\b(cc0|cc-zero|public domain|domaine public|pd-|unsplash license|pexels license|pixabay (content )?license)\b/i.test(license)) return false;
  return /\b(cc[ -]?by|creative commons|gfdl|gnu free documentation|art libre|licence ouverte|etalab|odbl)\b/i.test(license);
}

/** Adresse d'une page web (et non du fichier image) : refusée comme image. */
function isPageUrl(u: URL): boolean {
  if (/(^|\.)wikipedia\.org$/.test(u.hostname) && u.pathname.startsWith("/wiki/")) return true;
  if (u.hostname === "commons.wikimedia.org" && u.pathname.startsWith("/wiki/")) return true;
  if (/(^|\.)youtube\.com$/.test(u.hostname) && u.pathname.startsWith("/watch")) return true;
  if (u.hostname === "youtu.be") return true;
  return false;
}

const EXAMPLE_HOSTS = ["example.org", "example.com", "example.net"];

/* ---------- Outils ---------- */

function parseUrl(v: string): URL | null {
  try {
    const u = new URL(v);
    if (!u.hostname.includes(".")) return null;
    return u;
  } catch {
    return null;
  }
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function words(s: string): Set<string> {
  return new Set(norm(s).split(" ").filter((w) => w.length >= 4));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter += 1;
  return inter / (a.size + b.size - inter);
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

type Visit = (obj: Record<string, unknown>, path: string, key: string) => void;
function walk(value: unknown, path: string, key: string, visit: Visit) {
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`, key, visit));
  else if (isObj(value)) {
    visit(value, path, key);
    for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k, k, visit);
  }
}

type LabeledArticle = { section: string; path: string; article: Article };

export function editionArticles(b: Briefing): LabeledArticle[] {
  const list = (section: string, path: string, arr: Article[]) => arr.map((article, i) => ({ section, path: `${path}[${i}]`, article }));
  return [
    ...list("Monde", "news.world", b.news.world),
    ...list("France", "news.france", b.news.france),
    ...list("Paris", "news.paris", b.news.paris),
    ...list("Tech", "technology.articles", b.technology.articles),
    ...list("PSG", "psg.news", b.psg.news),
    ...list("Jeux vidéo", "gaming.articles", b.gaming.articles),
    ...list("Développement de jeu", "gameDevelopment.articles", b.gameDevelopment.articles),
  ];
}

function articleBlocks(a: Article): Block[] {
  return [...a.blocks, ...(a.sections ?? []).flatMap((s) => s.blocks ?? [])];
}

function editionCharts(b: Briefing): Array<{ path: string; chart: Chart }> {
  const out: Array<{ path: string; chart: Chart }> = [];
  const push = (path: string, arr: Chart[]) => arr.forEach((chart, i) => out.push({ path: `${path}[${i}]`, chart }));
  push("technology.charts", b.technology.charts);
  push("psg.statistics", b.psg.statistics);
  push("gaming.charts", b.gaming.charts);
  push("gameDevelopment.charts", b.gameDevelopment.charts);
  for (const { path, article } of editionArticles(b)) articleBlocks(article).forEach((bl, i) => bl.type === "chart" && out.push({ path: `${path}.blocks[${i}].chart`, chart: bl.chart }));
  return out;
}

/** Contenu présent par rubrique de `freshness`. */
function sectionHasContent(b: Briefing, key: SectionKey): boolean {
  switch (key) {
    case "schedule":
      return b.schedule.length > 0;
    case "importantEmails":
      return b.importantEmails.length > 0;
    case "weather":
      return !!b.weather;
    case "transport":
      return !!b.transport;
    case "news":
      return b.news.world.length + b.news.france.length + b.news.paris.length > 0;
    case "technology":
      return Object.values(b.technology).some((l) => l.length > 0);
    case "github":
      return !!b.github && (b.github.repositories.length > 0 || b.github.alerts.length > 0);
    case "psg":
      return Object.values(b.psg).some((l) => l.length > 0);
    case "shabbat":
      return !!b.shabbat;
    case "motivation":
      return !!b.motivation;
    case "gaming":
      return Object.values(b.gaming).some((l) => l.length > 0);
    case "gameDevelopment":
      return Object.values(b.gameDevelopment).some((l) => l.length > 0);
    case "darsInnovations":
      return b.darsInnovations.length > 0;
    case "lastSunInnovations":
      return b.lastSunInnovations.length > 0;
  }
}

/** Une rubrique est vérifiée si freshness la date, ou si elle porte sa propre heure de vérification. */
function sectionSelfVerified(b: Briefing, key: SectionKey): boolean {
  const allChecked = (arr: Array<{ checkedAt?: string }>) => arr.length > 0 && arr.every((a) => !!a.checkedAt);
  switch (key) {
    case "transport":
      return !!b.transport?.checkedAt;
    case "weather":
      return !!b.weather?.checkedAt;
    case "github":
      return !!b.github?.checkedAt;
    case "news":
      return allChecked([...b.news.world, ...b.news.france, ...b.news.paris]);
    default:
      return false;
  }
}

const SECTION_LABELS: Record<SectionKey, string> = {
  schedule: "Planning",
  importantEmails: "Mails",
  weather: "Météo",
  transport: "Transports",
  news: "Actualités",
  technology: "Tech",
  github: "GitHub",
  psg: "PSG",
  shabbat: "Chabbat",
  motivation: "Motivation",
  gaming: "Jeux vidéo",
  gameDevelopment: "Développement de jeu",
  darsInnovations: "Innovations DARS",
  lastSunInnovations: "Innovations Le Dernier Soleil",
};

/** Niveaux de fiabilité compatibles avec chaque niveau de confirmation. */
const RELIABILITY_FOR: Record<string, string[]> = {
  official: ["official", "confirmed"],
  press: ["confirmed", "reliable-journalist", "analysis"],
  rumor: ["rumor", "unconfirmed"],
  unconfirmed: ["unconfirmed", "rumor", "analysis"],
};

const HOUR = 3600_000;

const ROOT_LABELS: Record<string, string> = { ...SECTION_LABELS, courseSummaries: "Cours", football: "Football", anecdote: "Anecdote", joke: "Blague", actions: "Actions", sources: "Sources" };
/** Libellé de rubrique à partir d'un chemin (« news.world[0].cover » → « Actualités »). */
const sectionOf = (path: string, fallback: string) => {
  const root = path.split(/[.[]/)[0];
  return ROOT_LABELS[root] ?? (root || fallback);
};

/* ---------- Contrôles d'un briefing valide ---------- */

/** Tous les contrôles éditoriaux d'un briefing déjà conforme au schéma. */
export function checkBriefingContent(b: Briefing, options: CheckOptions = {}): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const add = (level: IssueLevel, code: string, section: string, message: string, path?: string) => issues.push({ level, code, section, message, ...(path ? { path } : {}) });
  const now = (options.now ?? new Date()).getTime();
  const tolerance = options.futureToleranceMs ?? 5 * 60_000;
  const ref = Date.parse(b.updatedAt);
  const articles = editionArticles(b);

  /* Date de l'édition */
  if (options.fileDate && options.fileDate !== b.date) add("error", "file-date", "Édition", `Le champ date (${b.date}) ne correspond pas au nom du fichier (${options.fileDate})`, "date");
  if (Date.parse(b.updatedAt) < Date.parse(b.generatedAt)) add("warning", "timeline", "Édition", "updatedAt est antérieur à generatedAt", "updatedAt");
  if (b.status === "draft") add("info", "draft", "Édition", "Brouillon : il ne sera pas affiché en page d'accueil");

  /* Horodatages dans le futur */
  const future = (value: unknown, path: string, section: string, level: IssueLevel = "error") => {
    if (typeof value !== "string") return;
    const t = Date.parse(value);
    if (!Number.isNaN(t) && t > now + tolerance) add(level, "future-date", section, `${path} (${value}) est dans le futur : une vérification ne peut pas être postérieure à maintenant`, path);
  };
  future(b.generatedAt, "generatedAt", "Édition");
  future(b.updatedAt, "updatedAt", "Édition");
  for (const [k, v] of Object.entries(b.freshness)) future(v, `freshness.${k}`, "Fraîcheur");
  walk(b, "", "", (obj, path) => {
    if (path === "") return;
    for (const key of ["checkedAt", "verifiedAt"]) if (key in obj) future(obj[key], `${path}.${key}`, sectionOf(path, "Édition"));
    if ("publishedAt" in obj) future(obj.publishedAt, `${path}.publishedAt`, sectionOf(path, "Édition"), "warning");
  });
  b.psg.transfers.forEach((t, i) => future(t.updatedAt, `psg.transfers[${i}].updatedAt`, "PSG"));

  /* Fraîcheur : rubriques non vérifiées ou anciennes */
  for (const key of Object.keys(SECTION_LABELS) as SectionKey[]) {
    const has = sectionHasContent(b, key);
    const at = b.freshness[key];
    if (has && !at && !sectionSelfVerified(b, key)) add("warning", "unverified-section", SECTION_LABELS[key], `Rubrique remplie sans heure de vérification (freshness.${key})`, `freshness.${key}`);
    if (at && Date.parse(b.generatedAt) - Date.parse(at) > 24 * HOUR) add("warning", "stale-section", SECTION_LABELS[key], `Dernière vérification (${at}) antérieure de plus de 24 h à la rédaction`, `freshness.${key}`);
  }
  if (!Object.keys(b.freshness).length) add("info", "no-freshness", "Fraîcheur", "Aucune date de vérification par rubrique (freshness)");

  /* Planning */
  b.schedule.forEach((e, i) => {
    if (e.start && e.end) {
      if (e.end < e.start) add("error", "schedule-time", "Planning", `« ${e.title} » : l'heure de fin (${e.end}) précède l'heure de début (${e.start})`, `schedule[${i}]`);
      else if (e.end === e.start) add("warning", "schedule-time", "Planning", `« ${e.title} » : heure de fin égale à l'heure de début`, `schedule[${i}]`);
    }
    if (e.end && !e.start) add("warning", "schedule-time", "Planning", `« ${e.title} » : heure de fin sans heure de début`, `schedule[${i}]`);
  });
  b.courseSummaries.forEach((c, i) => {
    if (c.date > b.date) add("error", "course-date", "Cours", `Résumé du cours « ${c.course} » daté du ${c.date}, après l'édition du ${b.date}`, `courseSummaries[${i}]`);
  });

  /* Matchs */
  b.psg.matches.forEach((m, i) => {
    const path = `psg.matches[${i}]`;
    const label = `${m.home.name} - ${m.away.name}`;
    const kickoff = Date.parse(m.kickoff);
    if (m.status === "finished" && !m.score) add("error", "match-status", "PSG", `${label} : match « terminé » sans score`, path);
    if ((m.status === "scheduled" || m.status === "postponed") && m.score) add("warning", "match-status", "PSG", `${label} : score renseigné pour un match ${m.status === "scheduled" ? "à venir" : "reporté"}`, path);
    if (m.status === "finished" && kickoff > ref) add("error", "match-status", "PSG", `${label} : match « terminé » alors que le coup d'envoi (${m.kickoff}) est postérieur à la mise à jour (${b.updatedAt})`, path);
    if (m.status === "live" && kickoff > ref + 15 * 60_000) add("error", "match-status", "PSG", `${label} : match « en cours » alors que le coup d'envoi (${m.kickoff}) n'a pas eu lieu`, path);
    if (m.status === "scheduled" && kickoff + 3 * HOUR < ref) add("warning", "match-status", "PSG", `${label} : coup d'envoi passé (${m.kickoff}) mais match toujours « à venir »`, path);
    if (m.status === "live" && kickoff + 4 * HOUR < ref) add("warning", "match-status", "PSG", `${label} : match toujours « en cours » plus de 4 h après le coup d'envoi`, path);
    if (m.scorers?.length && m.score) {
      const home = m.scorers.filter((s) => s.team === "home").length;
      const away = m.scorers.filter((s) => s.team === "away").length;
      if (home > m.score.home || away > m.score.away) add("error", "match-status", "PSG", `${label} : plus de buteurs que de buts`, path);
    }
  });

  /* Ton : DAILY parle de la journée, jamais de sa propre fabrication. */
  if (b.greeting && isTechnicalText(b.greeting)) add("warning", "technical-greeting", "Salutation", `La salutation parle du site et non de la journée : « ${b.greeting} ». Le site affichera la sienne`, "greeting");
  if (b.greeting && b.greeting.length > 48) add("info", "long-greeting", "Salutation", `Salutation de ${b.greeting.length} caractères : au-delà de 48, elle passe sous le titre`, "greeting");
  if (b.motivation?.tip && isTechnicalText(b.motivation.tip)) add("warning", "technical-tip", "Motivation", "Le conseil du jour parle de DAILY : il doit concerner la journée du lecteur", "motivation.tip");

  /* Mercato */
  b.psg.transfers.forEach((t, i) => {
    const path = `psg.transfers[${i}]`;
    if (t.stage === "official" && t.confirmation !== "official") add("warning", "transfer-status", "PSG", `Mercato ${t.player} : étape « officielle » sans confirmation officielle`, path);
    if ((t.stage === "agreement" || t.stage === "medical") && (t.confirmation === "rumor" || t.confirmation === "unconfirmed")) add("warning", "transfer-status", "PSG", `Mercato ${t.player} : étape « ${t.stage} » appuyée sur une rumeur`, path);
  });

  /* Transports */
  if (b.transport && b.transport.status !== "unknown" && ref - Date.parse(b.transport.checkedAt) > 4 * HOUR)
    add("warning", "transport-stale", "Transports", `État « ${b.transport.status} » vérifié plus de 4 h avant la mise à jour : le site affichera « État non confirmé »`, "transport.checkedAt");

  /* Chabbat */
  if (b.shabbat) {
    if (Date.parse(b.shabbat.candleLighting) >= Date.parse(b.shabbat.havdalah)) add("error", "shabbat-time", "Chabbat", "L'allumage des bougies est postérieur à la havdala", "shabbat");
    if (new Date(`${b.shabbat.date}T12:00:00Z`).getUTCDay() !== 6) add("warning", "shabbat-time", "Chabbat", `shabbat.date (${b.shabbat.date}) n'est pas un samedi`, "shabbat.date");
  }

  /* Identifiants en double (listes non contrôlées par le schéma) */
  const idLists: Array<[string, string, Array<{ id?: string }>]> = [
    ["PSG", "psg.transfers", b.psg.transfers],
    ["PSG", "psg.press", b.psg.press],
    ["PSG", "psg.statistics", b.psg.statistics],
    ["Tech", "technology.charts", b.technology.charts],
    ["Tech", "technology.modelComparisons", b.technology.modelComparisons],
    ["Tech", "technology.securityAlerts", b.technology.securityAlerts],
    ["Tech", "technology.repositories", b.technology.repositories],
    ["Jeux vidéo", "gaming.releases", b.gaming.releases],
    ["Jeux vidéo", "gaming.charts", b.gaming.charts],
    ["Développement de jeu", "gameDevelopment.charts", b.gameDevelopment.charts],
    ["Cours", "courseSummaries", b.courseSummaries],
    ["GitHub", "github.repositories", b.github?.repositories ?? []],
    ["Transports", "transport.disruptions", b.transport?.disruptions ?? []],
    ["Innovations DARS", "darsInnovations", b.darsInnovations],
    ["Innovations Le Dernier Soleil", "lastSunInnovations", b.lastSunInnovations],
    ["Actions", "actions", b.actions ?? []],
    ...b.football.teamInjuries.map((t, i) => ["Football", `football.teamInjuries[${i}].injuries`, t.injuries] as [string, string, Array<{ id?: string }>]),
  ];
  for (const [section, path, list] of idLists) {
    const seen = new Set<string>();
    for (const item of list) {
      if (!item.id) continue;
      if (seen.has(item.id)) add("error", "duplicate-id", section, `${path} : identifiant en double « ${item.id} »`, path);
      seen.add(item.id);
    }
  }

  /* Articles */
  const titles = new Map<string, string>();
  for (const { section, path, article: a } of articles) {
    const major = a.importance === "lead" || a.importance === "major";
    if (!a.title.trim()) add("error", "article-incomplete", section, "Article sans titre", path);
    if (!a.summary.trim()) add("error", "article-incomplete", section, `« ${a.title} » : résumé vide`, path);
    else if (a.summary.trim().length < 40) add("warning", "article-incomplete", section, `« ${a.title} » : résumé très court (${a.summary.trim().length} caractères)`, path);
    if (!a.sources.some((s) => s.url)) add("warning", "article-incomplete", section, `« ${a.title} » : aucune source consultable (aucune URL)`, path);
    const imageHint = a.cover || a.illustration || a.gallery?.length || a.subjects?.length || a.entities?.some((e) => e.wikipedia || e.commons);
    if (major && !imageHint) add("warning", "missing-image", section, `« ${a.title} » : article important sans photo (cover, gallery), illustration ni sujet à illustrer (subjects, entities)`, path);
    const detailed = a.blocks.length > 0 || !!a.body?.trim() || (a.sections?.length ?? 0) > 0 || !!a.context;
    if (major && !detailed) add("info", "short-article", section, `« ${a.title} » : aucun contenu détaillé (blocks, body, sections, context)`, path);
    if (a.confirmation && a.reliability && !RELIABILITY_FOR[a.confirmation]?.includes(a.reliability))
      add("warning", "reliability", section, `« ${a.title} » : confirmation « ${a.confirmation} » incompatible avec la fiabilité « ${a.reliability} »`, path);
    const key = norm(a.title);
    const first = titles.get(key);
    if (key && first) add("warning", "duplicate-title", section, `« ${a.title} » : même titre qu'un autre article (${first})`, path);
    else titles.set(key, path);
  }
  if (!articles.some(({ article }) => article.importance === "lead") && !b.headlineArticleId) add("info", "no-lead", "Une", "Aucun article « lead » : la une est choisie automatiquement");
  if (b.headlineArticleId && !articles.some(({ article }) => article.id === b.headlineArticleId)) add("error", "headline", "Une", `headlineArticleId « ${b.headlineArticleId} » ne correspond à aucun article`, "headlineArticleId");
  for (const { section, path, article: a } of articles) {
    for (const r of a.related ?? []) if (!articles.some(({ article }) => article.id === r)) add("warning", "related", section, `« ${a.title} » : article associé « ${r} » introuvable dans l'édition`, path);
  }

  /* Graphiques */
  for (const { path, chart } of editionCharts(b)) {
    if (!chart.data.length) add("warning", "chart-data", "Graphiques", `« ${chart.title} » : aucune donnée (le site affichera « Aucune donnée »)`, path);
    else if (chart.series?.length) {
      for (const s of chart.series) if (!chart.data.some((row) => s.key in row)) add("warning", "chart-data", "Graphiques", `« ${chart.title} » : la série « ${s.key} » n'apparaît dans aucune ligne de data`, path);
    } else if (!["timeline"].includes(chart.type) && !chart.data.some((row) => "value" in row)) {
      add("warning", "chart-data", "Graphiques", `« ${chart.title} » : sans series, les valeurs sont lues dans la clé « value », absente des données`, path);
    }
  }

  /* Images, sources, liens */
  const demo = b.demo === true;
  const imageSeen = new Map<string, string>();
  walk(b, "", "", (obj, path, key) => {
    // Image : objet avec url et alt.
    if (typeof obj.url === "string" && typeof obj.alt === "string") {
      const img = obj as unknown as ImageRef;
      const section = sectionOf(path, "Images");
      const u = parseUrl(img.url);
      if (!u) {
        add("error", "image-url", section, `Image « ${img.alt} » : adresse mal formée (${img.url})`, path);
        return;
      }
      if (u.protocol !== "https:") add("error", "image-url", section, `Image « ${img.alt} » : adresse non https`, path);
      if (isPageUrl(u)) add("error", "image-url", section, `Image « ${img.alt} » : adresse d'une page web, pas du fichier image (${u.hostname}${u.pathname})`, path);
      if (hostMatches(u.hostname, BLOCKED_IMAGE_HOSTS)) add("error", "image-host", section, `Image « ${img.alt} » : hôte non autorisé (${u.hostname}) : photo d'agence, de réseau social ou de moteur de recherche`, path);
      else if (!demo && hostMatches(u.hostname, EXAMPLE_HOSTS)) add("warning", "example-url", section, `Image « ${img.alt} » : adresse d'exemple (${u.hostname})`, path);
      const isLogo = img.kind === "logo" || key === "logo";
      const trusted = hostMatches(u.hostname, TRUSTED_IMAGE_HOSTS);
      if (img.license && licenseRequiresCredit(img.license) && !img.credit?.trim()) add("error", "image-license", section, `Image « ${img.alt} » : la licence « ${img.license} » impose de citer l'auteur (credit absent)`, path);
      if (!img.license && u.hostname === "upload.wikimedia.org") add("error", "image-license", section, `Image « ${img.alt} » : image Wikimedia sans licence (reprends-la depuis la page du fichier)`, path);
      else if (!img.license && !isLogo && img.kind !== "official") add("warning", "image-license", section, `Image « ${img.alt} » : licence absente`, path);
      if (!img.credit?.trim() && !isLogo && !(img.license && licenseRequiresCredit(img.license))) add("warning", "image-license", section, `Image « ${img.alt} » : crédit absent`, path);
      if (!trusted && !isLogo && img.kind !== "official" && !img.source) add("warning", "image-host", section, `Image « ${img.alt} » : hôte ${u.hostname} hors des banques libres, sans page d'origine (source) ; vérifie qu'il s'agit d'une ressource officielle`, path);
      if (!isLogo) {
        const k = `${u.hostname}${u.pathname}`;
        const first = imageSeen.get(k);
        if (first) add("warning", "duplicate-image", section, `Image « ${img.alt} » : même image que ${first}`, path);
        else imageSeen.set(k, path);
      }
      return;
    }
    // Source : objet nommé sous une clé source/sources/officialSource.
    if ((key === "source" || key === "sources" || key === "officialSource") && typeof obj.name === "string") {
      const s = obj as unknown as Source;
      const section = sectionOf(path, "Sources");
      if (!s.name.trim()) add("error", "source-name", section, "Source sans nom", path);
      if (s.url !== undefined) {
        const u = parseUrl(s.url);
        if (!u) add("error", "source-url", section, `Source « ${s.name} » : adresse mal formée (${s.url})`, path);
        else if (!demo && hostMatches(u.hostname, EXAMPLE_HOSTS)) add("warning", "example-url", section, `Source « ${s.name} » : adresse d'exemple (${u.hostname}), recopiée d'un modèle ?`, path);
      }
      if (s.kind && s.reliability && !RELIABILITY_FOR[s.kind]?.includes(s.reliability)) add("warning", "reliability", section, `Source « ${s.name} » : kind « ${s.kind} » incompatible avec la fiabilité « ${s.reliability} »`, path);
      return;
    }
    // Lien ou vidéo : adresse bien formée.
    if (typeof obj.url === "string" && (typeof obj.label === "string" || typeof obj.title === "string")) {
      const u = parseUrl(obj.url);
      const section = sectionOf(path, "Liens");
      if (!u) add("error", "link-url", section, `Lien « ${String(obj.label ?? obj.title)} » : adresse mal formée (${obj.url})`, path);
      else if (!demo && hostMatches(u.hostname, EXAMPLE_HOSTS)) add("warning", "example-url", section, `Lien « ${String(obj.label ?? obj.title)} » : adresse d'exemple (${u.hostname})`, path);
    }
  });

  /* Anecdote et blague : jamais déjà publiées */
  const past = (options.history ?? []).filter((e) => e.date !== b.date);
  if (b.anecdote) {
    const a = b.anecdote;
    for (const e of past) {
      if (!e.anecdote) continue;
      if (e.anecdote.id === a.id) add("error", "reused-anecdote", "Anecdote", `Anecdote « ${a.id} » déjà publiée le ${e.date}`, "anecdote.id");
      else if ((e.anecdote.text && norm(e.anecdote.text) === norm(a.text)) || (e.anecdote.title && norm(e.anecdote.title) === norm(a.title)))
        add("error", "reused-anecdote", "Anecdote", `Anecdote déjà publiée le ${e.date} sous l'identifiant « ${e.anecdote.id} »`, "anecdote");
      else if (e.anecdote.text && jaccard(words(e.anecdote.text), words(a.text)) >= 0.6) add("warning", "reused-anecdote", "Anecdote", `Anecdote très proche de celle du ${e.date} (« ${e.anecdote.id} ») : reformulation ?`, "anecdote");
    }
  } else add("info", "no-anecdote", "Anecdote", "Pas d'anecdote informatique");
  if (b.joke) {
    const j = b.joke;
    for (const e of past) {
      if (!e.joke) continue;
      if (e.joke.id === j.id) add("error", "reused-joke", "Blague", `Blague « ${j.id} » déjà publiée le ${e.date}`, "joke.id");
      else if (e.joke.text && norm(e.joke.text) === norm(j.text)) add("error", "reused-joke", "Blague", `Blague déjà publiée le ${e.date} sous l'identifiant « ${e.joke.id} »`, "joke");
      else if (e.joke.text && jaccard(words(e.joke.text), words(j.text)) >= 0.6) add("warning", "reused-joke", "Blague", `Blague très proche de celle du ${e.date} (« ${e.joke.id} ») : reformulation ?`, "joke");
    }
  }

  /* Rubriques attendues */
  if (!b.news.world.length) add("info", "empty-section", "Monde", "Aucune actualité Monde");
  if (!b.importantEmails.length && b.freshness.importantEmails) add("info", "empty-section", "Mails", "Boîte vérifiée : aucun mail important");
  if (!b.importantEmails.length && !b.freshness.importantEmails) add("info", "empty-section", "Mails", "Aucun mail important et aucune vérification de la boîte (freshness.importantEmails absent) : rien ne permet d'affirmer qu'il n'y a aucun mail");
  if (!b.transport) add("warning", "no-transport", "Transports", "Pas d'état de la ligne 8 : le site affichera « État non confirmé »");
  if (!b.weather) add("info", "no-weather", "Météo", "Pas de conseil vestimentaire (les prévisions restent affichées en direct)");

  return issues;
}

/** Extrait d'un briefing brut (même invalide) ce qui sert à l'anti-répétition. */
export function pastEditionOf(raw: unknown, fallbackDate?: string): PastEdition | null {
  if (!isObj(raw)) return null;
  const date = typeof raw.date === "string" ? raw.date : fallbackDate;
  if (!date) return null;
  const pick = (v: unknown, keys: string[]) => {
    if (!isObj(v)) return null;
    const out: Record<string, string> = {};
    for (const k of keys) if (typeof v[k] === "string") out[k] = v[k] as string;
    return out;
  };
  return { date, anecdote: pick(raw.anecdote, ["id", "title", "text"]), joke: pick(raw.joke, ["id", "text"]) };
}

function split(issues: CheckIssue[]): Pick<CheckResult, "errors" | "warnings" | "infos"> {
  return { errors: issues.filter((i) => i.level === "error"), warnings: issues.filter((i) => i.level === "warning"), infos: issues.filter((i) => i.level === "info") };
}

/**
 * Validation complète avant publication : schéma (bloquant), puis contrôles éditoriaux.
 * `ok` est faux dès qu'il existe une erreur, de schéma ou de cohérence.
 */
export function checkBriefing(input: unknown, options: CheckOptions = {}): CheckResult {
  const schema = validateBriefing(input);
  if (!schema.ok) {
    const errors = schema.errors.map((m): CheckIssue => ({ level: "error", code: "schema", section: "Schéma", path: m.split(" : ")[0], message: m }));
    return { ok: false, errors, warnings: [], infos: [] };
  }
  const parts = split(checkBriefingContent(schema.data, options));
  return { ok: parts.errors.length === 0, ...parts, briefing: schema.data };
}

export const formatIssue = (i: CheckIssue) => `[${i.section}] ${i.message}${i.path && !i.message.includes(i.path) ? ` (${i.path})` : ""}`;

/* ---------- Compatibilité : rapport affiché dans l'administration ---------- */

export type QualityIssue = { level: "warning" | "info"; section: string; message: string };

/**
 * Contrôle de qualité éditoriale (sans bloquer la publication) : ce qui est valide mais pauvre, absent
 * ou incohérent. Les erreurs de cohérence de checkBriefingContent sont remontées comme avertissements.
 */
export function qualityReport(b: Briefing, options: CheckOptions = {}): QualityIssue[] {
  return checkBriefingContent(b, options).map((i) => ({ level: i.level === "info" ? "info" : "warning", section: i.section, message: i.message }));
}
