import "server-only";
import type { Article, Briefing, ImageRef } from "../schema/briefing";
import { mediaKeyOf } from "./keys";
import { stockProviders, stockSearch, trackStockUse } from "./sources/stock";
import { isPersonDescription, lookupPage, lookupPages, pageAlternates, searchFootballer, verifyFiles, type MediaFile, type PageHit } from "./sources/wikimedia";
import { explicitSubjects, extractSubjects, type Subject, type SubjectKind, type Subjects } from "./subjects";
import { choiceKey, loadEditionChoices, recentUsage, saveChoices, type Choice } from "./usage";

/**
 * Moteur centralisé des images d'articles. Hiérarchie, de la plus à la moins pertinente :
 *   1. image fournie par le briefing (cover) — jamais remplacée ;
 *   2. illustration indiquée par ChatGPT (illustration.wikipedia / illustration.commons) ;
 *   3. sujet exact (personne, équipe, entreprise, produit, jeu, lieu) via Wikipédia / Commons ;
 *   4. thème (Commons), puis banques d'images optionnelles si une clé est configurée ;
 *   5. illustration par défaut de la rubrique ;
 *   6. aucune image : la carte s'affiche sans photo (repli élégant de <Photo>).
 * Les images trouvées sont TOUJOURS marquées « illustration » : elles montrent le sujet, pas l'événement.
 *
 * Anti-répétition : jamais deux fois la même image dans une édition ; sur 30 jours, à pertinence égale
 * (même sujet), une image pas encore vue est préférée. La pertinence n'est jamais sacrifiée : on ne
 * descend pas d'un sujet exact à un thème pour éviter une répétition entre éditions.
 * Stabilité : le choix est mémorisé par édition et par article (table media_usage).
 * Sobriété réseau : tous les sujets d'une édition sont résolus en une requête Wikipédia et une requête
 * Commons (par lots) ; les images secondaires d'une page ne sont demandées qu'en cas de besoin.
 */

export type Tier = "briefing" | "chatgpt" | "exact" | "theme" | "stock" | "section";

type Group = { tier: Tier; label: string; files: MediaFile[]; person: boolean; hit?: PageHit; alternatesLoaded: boolean };

type Entry = { article: Article; section: string; index: number; subjects: Subjects };

const IMPORTANCE: Record<string, number> = { lead: 0, major: 1, standard: 2, brief: 3 };

/** Délai global pour une édition : au-delà, les articles restants s'affichent sans image (sans mémorisation). */
const DEADLINE_MS = 6000;
/** Nombre maximal de demandes d'images secondaires par édition (anti-répétition). */
const ALTERNATES_BUDGET = 6;

function entries(b: Briefing, known: Array<{ name: string; kind: SubjectKind }>): Entry[] {
  const list: Array<[Article[], string]> = [
    [b.news.world, "monde"],
    [b.news.france, "france"],
    [b.news.paris, "paris"],
    [b.technology.articles, "tech"],
    [b.psg.news, "psg"],
    [b.gaming.articles, "jeux"],
    [b.gameDevelopment.articles, "gamedev"],
  ];
  let index = 0;
  return list.flatMap(([articles, section]) =>
    (articles ?? []).map((article) => ({
      article,
      section,
      index: index++,
      subjects: extractSubjects({
        title: article.title,
        subtitle: article.subtitle,
        summary: article.summary,
        category: article.category,
        tags: article.tags,
        section,
        explicit: explicitSubjects(article as unknown as Record<string, unknown>),
        known,
      }),
    })),
  );
}

/** Entités nommées présentes dans l'édition (effectif du PSG, mercato, jeux…) : complètent un nom partiel du titre. */
export function knownEntities(b: Briefing): Array<{ name: string; kind: SubjectKind }> {
  const out: Array<{ name: string; kind: SubjectKind }> = [];
  for (const p of b.psg?.players ?? []) out.push({ name: p.name, kind: "person" });
  for (const i of b.psg?.injuries ?? []) out.push({ name: i.player, kind: "person" });
  for (const t of b.psg?.transfers ?? []) out.push({ name: t.player, kind: "person" });
  for (const team of b.football?.teamInjuries ?? []) for (const i of team.injuries ?? []) out.push({ name: i.player, kind: "person" });
  for (const a of b.gaming?.articles ?? []) if (a.game?.title) out.push({ name: a.game.title, kind: "game" });
  for (const r of b.gaming?.releases ?? []) out.push({ name: r.title, kind: "game" });
  return out.filter((e) => e.name && e.name.split(/\s+/).length >= 2);
}

/** Empreinte stable des informations de l'article qui déterminent l'image. */
export function articleSignature(a: Article, section: string): string {
  const raw = JSON.stringify([section, a.title, a.subtitle ?? "", a.category ?? "", a.tags ?? [], a.illustration ?? null, (a as { subjects?: unknown }).subjects ?? null]);
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Flux paresseux des groupes de candidates d'un article : chaque sujet n'est examiné que si les sujets
 * plus pertinents n'ont rien donné. Après le préchargement de l'édition, ces lectures viennent du cache.
 */
class CandidateStream {
  readonly groups: Group[] = [];
  temporaryFailure = false;
  private steps: Array<() => Promise<Group | null>> = [];
  private cursor = 0;

  constructor(entry: Entry) {
    const a = entry.article;
    const { section, subjects } = entry;
    if (a.illustration) {
      const spec = a.illustration;
      this.steps.push(async () => {
        if (spec.commons) {
          const r = await verifyFiles([spec.commons]);
          this.temporaryFailure ||= r.temporaryFailure;
          if (r.value?.length) return { tier: "chatgpt", label: spec.commons, files: r.value, person: false, alternatesLoaded: true };
        }
        return spec.wikipedia ? this.page(spec.wikipedia, "chatgpt", "unknown") : null;
      });
    }
    for (const s of subjects.exact) this.steps.push(() => this.exact(s, section));
    const themes = subjects.thematic.filter((t) => t.from !== "section");
    const sectionDefaults = subjects.thematic.filter((t) => t.from === "section");
    const sectionDefault = sectionDefaults[0];
    for (const t of themes) this.steps.push(() => this.page(t.query, "theme", t.kind));
    const stockQuery = (themes[0] ?? sectionDefault)?.en;
    if (stockQuery && stockProviders().length) {
      this.steps.push(async () => {
        const r = await stockSearch(stockQuery);
        this.temporaryFailure ||= r.temporaryFailure;
        return r.value?.length ? { tier: "stock", label: stockQuery, files: r.value, person: false, alternatesLoaded: true } : null;
      });
    }
    for (const d of sectionDefaults) this.steps.push(() => this.page(d.query, "section", d.kind));
  }

  private async page(reference: string, tier: Tier, kind: SubjectKind): Promise<Group | null> {
    const hit = await lookupPage(reference);
    this.temporaryFailure ||= hit.temporaryFailure;
    if (!hit.value) return null;
    const person = kind === "person" || isPersonDescription(hit.value.description);
    let files: MediaFile[] = [];
    if (hit.value.pageimage) {
      const r = await verifyFiles([hit.value.pageimage]);
      this.temporaryFailure ||= r.temporaryFailure;
      files = r.value ?? [];
    }
    return { tier, label: hit.value.title, files, person, hit: hit.value, alternatesLoaded: false };
  }

  private async exact(s: Subject, section: string): Promise<Group | null> {
    const direct = await this.page(s.query, "exact", s.kind);
    if (direct) return direct;
    // Nom de famille seul dans une rubrique sportive : recherche encadrée (résultat unique exigé).
    if (s.kind === "person" && !s.query.includes(" ") && (section === "psg" || section === "football")) {
      const found = await searchFootballer(s.query, section === "psg" ? "Paris Saint-Germain" : undefined);
      this.temporaryFailure ||= found.temporaryFailure;
      if (found.value) return this.page(found.value, "exact", "person");
    }
    return null;
  }

  /** Charge le prochain groupe ; false quand il n'y a plus de sujet à essayer. */
  async more(): Promise<boolean> {
    while (this.cursor < this.steps.length) {
      const step = this.steps[this.cursor++];
      try {
        const group = await step();
        if (group) {
          this.groups.push(group);
          return true;
        }
      } catch {
        this.temporaryFailure = true;
      }
    }
    return false;
  }

  /** Images secondaires d'un groupe (autres photos du même sujet). */
  async loadAlternates(group: Group): Promise<void> {
    group.alternatesLoaded = true;
    if (!group.hit) return;
    const names = await pageAlternates(group.hit, group.person);
    this.temporaryFailure ||= names.temporaryFailure;
    if (!names.value?.length) return;
    const r = await verifyFiles(names.value);
    this.temporaryFailure ||= r.temporaryFailure;
    for (const f of r.value ?? []) if (!group.files.some((g) => g.key === f.key)) group.files.push(f);
  }
}

function captionFor(group: Group): string {
  switch (group.tier) {
    case "chatgpt":
      return "Illustration du sujet, pas une photographie de l'événement.";
    case "exact":
      return `Image d'archive : ${group.label}. Ce n'est pas une photographie de l'événement.`;
    case "theme":
      return `Illustration thématique (${group.label}), sans lien direct avec l'événement.`;
    case "stock":
      return "Photo d'illustration issue d'une banque d'images, sans lien direct avec l'événement.";
    default:
      return `Illustration de la rubrique (${group.label}).`;
  }
}

function toImage(file: MediaFile, group: Group, article: Article): ImageRef {
  const alt = (group.tier === "stock" ? `Photo d'illustration sur le thème « ${group.label} », pour l'article « ${article.title} »` : `Illustration : ${group.label}, pour l'article « ${article.title} »`).slice(0, 400);
  return {
    url: file.url,
    alt,
    caption: captionFor(group),
    credit: file.credit,
    license: file.license,
    source: file.source,
    kind: "illustration",
    ...(group.person ? { focus: "face" as const } : {}),
  };
}

const isUsed = (f: MediaFile, used: Set<string>) => used.has(f.key) || used.has(mediaKeyOf(f.url));

/** Choisit dans un groupe : jamais une image déjà prise dans l'édition ; à défaut d'inédite, la moins vue sur 30 jours. */
function pick(group: Group, used: Set<string>, recent: Map<string, number>): { file: MediaFile; fresh: boolean } | null {
  const free = group.files.filter((f) => !isUsed(f, used));
  if (!free.length) return null;
  let best = free[0];
  for (const f of free) if ((recent.get(f.key) ?? 0) < (recent.get(best.key) ?? 0)) best = f;
  return { file: best, fresh: !recent.get(best.key) };
}

export type IllustrateOptions = { deadlineMs?: number };

const editionInflight = new Map<string, Promise<Briefing>>();

/** Deux pages qui affichent la même édition au même moment partagent le calcul. */
export function illustrateBriefing(b: Briefing, options: IllustrateOptions = {}): Promise<Briefing> {
  const key = `${b.date}:${b.updatedAt}`;
  const running = editionInflight.get(key);
  if (running) return running;
  const task = illustrate(b, options).finally(() => editionInflight.delete(key));
  editionInflight.set(key, task);
  return task;
}

/** Précharge en lot tous les sujets et toutes les images principales des articles à illustrer. */
async function prefetch(pending: Entry[]): Promise<void> {
  const refs = new Set<string>();
  const files = new Set<string>();
  for (const e of pending) {
    if (e.article.illustration?.wikipedia) refs.add(e.article.illustration.wikipedia);
    if (e.article.illustration?.commons) files.add(e.article.illustration.commons);
    for (const s of [...e.subjects.exact, ...e.subjects.thematic]) refs.add(s.query);
  }
  const pages = await lookupPages([...refs]);
  for (const r of pages.values()) if (r.value?.pageimage) files.add(r.value.pageimage);
  if (files.size) await verifyFiles([...files]);
}

async function illustrate(b: Briefing, options: IllustrateOptions): Promise<Briefing> {
  const edition = b.date;
  const all = entries(b, knownEntities(b));
  if (!all.length) return b;
  const [memo, recent] = await Promise.all([loadEditionChoices(edition), recentUsage(edition, 30)]);
  const used = new Set<string>();
  const chosen = new Map<string, ImageRef>();

  // 1. Images fournies par le briefing : prioritaires et réservées.
  for (const e of all) if (e.article.cover) used.add(mediaKeyOf(e.article.cover.url));

  // 2. Choix déjà mémorisés pour cette édition (si l'article n'a pas changé et qu'il n'y a pas de doublon).
  const pending: Entry[] = [];
  for (const e of all) {
    if (e.article.cover) continue;
    const m = memo.get(choiceKey(e.section, e.article.id));
    if (m && m.signature === articleSignature(e.article, e.section) && !used.has(m.mediaKey)) {
      used.add(m.mediaKey);
      chosen.set(choiceKey(e.section, e.article.id), m.image);
    } else pending.push(e);
  }

  // 3. Nouveaux choix : préchargement en lot, puis attribution séquentielle (ordre stable : importance puis position).
  if (pending.length) {
    const deadline = Date.now() + (options.deadlineMs ?? DEADLINE_MS);
    let expired = false;
    const withDeadline = async <T>(p: Promise<T>): Promise<T | null> => {
      const left = deadline - Date.now();
      if (left <= 0) {
        expired = true;
        return null;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      const result = await Promise.race([p, new Promise<null>((r) => (timer = setTimeout(() => r(null), left)))]);
      clearTimeout(timer);
      if (result === null && Date.now() >= deadline) expired = true;
      return result;
    };
    await withDeadline(prefetch(pending).catch(() => undefined));
    pending.sort((x, y) => (IMPORTANCE[x.article.importance] ?? 2) - (IMPORTANCE[y.article.importance] ?? 2) || x.index - y.index);
    const toSave: Choice[] = [];
    let budget = ALTERNATES_BUDGET;
    for (const e of pending) {
      const stream = new CandidateStream(e);
      let result: { file: MediaFile; group: Group } | null = null;
      for (let gi = 0; !result; gi++) {
        if (gi >= stream.groups.length) {
          if (expired) break;
          const more = await withDeadline(stream.more());
          if (!more) break;
        }
        const group = stream.groups[gi];
        if (!group) break;
        let p = pick(group, used, recent);
        // Image principale déjà prise (ou vue récemment) : on cherche une autre photo du même sujet.
        if ((!p || !p.fresh) && !group.alternatesLoaded && group.hit && budget > 0 && !expired) {
          budget -= 1;
          await withDeadline(stream.loadAlternates(group));
          p = pick(group, used, recent);
        }
        if (p) result = { file: p.file, group };
      }
      if (!result) continue;
      const { file, group } = result;
      used.add(file.key);
      if (group.tier === "stock") trackStockUse(file);
      const image = toImage(file, group, e.article);
      chosen.set(choiceKey(e.section, e.article.id), image);
      // Un choix fait pendant une panne passagère n'est pas figé : il sera refait à la prochaine lecture,
      // sauf s'il s'agit déjà du sujet le plus pertinent.
      const best = stream.groups[0] === group;
      if ((!stream.temporaryFailure && !expired) || best) {
        toSave.push({ edition, section: e.section, articleId: e.article.id, mediaKey: file.key, url: file.url, signature: articleSignature(e.article, e.section), tier: group.tier, image });
      }
    }
    await saveChoices(toSave);
  }

  if (!chosen.size) return b;
  const apply = <T extends Article>(list: T[], section: string): T[] =>
    list.map((a) => {
      if (a.cover) return a;
      const image = chosen.get(choiceKey(section, a.id));
      return image ? { ...a, cover: image } : a;
    });
  return {
    ...b,
    news: { world: apply(b.news.world, "monde"), france: apply(b.news.france, "france"), paris: apply(b.news.paris, "paris") },
    technology: { ...b.technology, articles: apply(b.technology.articles, "tech") },
    psg: { ...b.psg, news: apply(b.psg.news, "psg") },
    gaming: { ...b.gaming, articles: apply(b.gaming.articles, "jeux") },
    gameDevelopment: { ...b.gameDevelopment, articles: apply(b.gameDevelopment.articles, "gamedev") },
  };
}

/** Réinitialisation entre tests. */
export function clearEngineState() {
  editionInflight.clear();
}

/**
 * Illustration d'un sujet isolé (ex. ambiance météo de src/lib/media/contextual.ts) :
 * « fr:Coucher de soleil » → image principale libre de la page, marquée « illustration ». Null sinon.
 */
export async function illustrationFor(reference: string, alt: string): Promise<ImageRef | null> {
  if (process.env.DAILY_DISABLE_LIVE === "1") return null;
  const hit = await lookupPage(reference);
  if (!hit.value?.pageimage) return null;
  const files = await verifyFiles([hit.value.pageimage]);
  const file = files.value?.[0];
  if (!file) return null;
  return { url: file.url, alt: alt.slice(0, 400), caption: `Illustration : ${hit.value.title}.`, credit: file.credit, license: file.license, source: file.source, kind: "illustration" };
}
