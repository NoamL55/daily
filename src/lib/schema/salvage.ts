import { BriefingSchema, type Briefing } from "./briefing";
import { migrate } from "./migrate";
import { findSecrets, parseJson, validateBriefing, type ValidationResult } from "./validate";

/**
 * Lecture tolérante d'une édition déjà enregistrée : un élément mal rempli ne fait plus perdre toute l'édition.
 * L'élément fautif (article, mail, image, rubrique) est retiré à la lecture et signalé ; le fichier n'est jamais réécrit,
 * rien n'est corrigé ni deviné. La publication par l'API reste stricte : elle refuse toujours le moindre défaut.
 *
 * Refus complet maintenu : JSON illisible, secret détecté, en-tête absent ou faux, ou plus aucun contenu après retrait.
 */
export type Removed = { path: string; label: string; reason: string };
export type SalvageResult = { ok: true; data: Briefing; removed: Removed[] } | { ok: false; errors: string[] };

type Path = Array<string | number>;
type Node = Record<string | number, unknown>;

const HEADER = new Set(["schemaVersion", "date", "timezone", "generatedAt", "updatedAt", "status"]);
/** Accessoires d'un élément : on retire l'accessoire et on garde l'information. Une fiabilité mal écrite, elle, fait retirer tout l'élément. */
const ACCESSORIES = new Set(["cover", "gallery", "illustration", "images", "image", "video", "videos", "charts", "chart", "tables", "blocks", "links", "actions", "entities", "keyFigures", "subjects", "tags", "related", "gmailUrl"]);
const GROUPS = new Set(["news", "technology", "psg", "football", "gaming", "gameDevelopment", "github"]);
const MAX_ROUNDS = 60;

const at = (root: unknown, path: Path) => path.reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Node)[k] : undefined), root);

/** Plus petit morceau à retirer pour ce défaut ; `null` si le défaut touche l'en-tête. */
function target(path: Path): Path | null {
  if (!path.length || HEADER.has(String(path[0]))) return null;
  const accessory = path.findIndex((k, i) => i > 0 && typeof k === "string" && ACCESSORIES.has(k) && path.slice(0, i).some((p) => typeof p === "number"));
  if (accessory > 0) return path.slice(0, typeof path[accessory + 1] === "number" ? accessory + 2 : accessory + 1);
  for (let i = path.length - 1; i > 0; i--) if (typeof path[i] === "number") return path.slice(0, i + 1);
  return path.slice(0, GROUPS.has(String(path[0])) && path.length > 1 ? 2 : 1);
}

function labelOf(value: unknown): string {
  const v = value as { title?: unknown; subject?: unknown; name?: unknown; id?: unknown } | null;
  const text = v && typeof v === "object" ? [v.title, v.subject, v.name, v.id].find((x) => typeof x === "string" && x) : null;
  return typeof text === "string" ? text.slice(0, 120) : "";
}

/** Retire les éléments désignés (indices décroissants, pour ne pas décaler les suivants). */
function remove(root: unknown, targets: Path[]) {
  const sorted = [...targets].sort((a, b) => b.length - a.length || Number(b.at(-1)) - Number(a.at(-1)) || 0);
  for (const path of sorted) {
    const parent = at(root, path.slice(0, -1));
    const key = path.at(-1)!;
    if (Array.isArray(parent) && typeof key === "number") parent.splice(key, 1);
    else if (parent && typeof parent === "object") delete (parent as Node)[key];
  }
}

/** Premier exemplaire gardé : un identifiant en double n'invalide plus l'édition. */
function dropDuplicates(raw: Node, removed: Removed[]) {
  const groups: Path[][] = [
    [["schedule"]], [["importantEmails"]], [["psg", "matches"]], [["psg", "injuries"]], [["psg", "players"]],
    [["news", "world"], ["news", "france"], ["news", "paris"], ["technology", "articles"], ["psg", "news"], ["gaming", "articles"], ["gameDevelopment", "articles"]],
  ];
  for (const group of groups) {
    const seen = new Set<string>();
    for (const path of group) {
      const list = at(raw, path);
      if (!Array.isArray(list)) continue;
      for (let i = 0; i < list.length; i++) {
        const id = (list[i] as { id?: unknown } | null)?.id;
        if (typeof id !== "string") continue;
        if (!seen.has(id)) {
          seen.add(id);
          continue;
        }
        removed.push({ path: [...path, i].join("."), label: labelOf(list[i]), reason: `identifiant en double « ${id} »` });
        list.splice(i--, 1);
      }
    }
  }
}

/** Reste-t-il quelque chose à lire, au-delà de l'en-tête ? */
export function hasContent(b: Briefing): boolean {
  const lists = [b.schedule, b.importantEmails, b.courseSummaries, b.news.world, b.news.france, b.news.paris, b.technology.articles, b.technology.securityAlerts, b.psg.news, b.psg.matches, b.psg.injuries, b.gaming.articles, b.gameDevelopment.articles, b.darsInnovations, b.lastSunInnovations];
  return lists.some((l) => l.length > 0) || Boolean(b.weather || b.transport || b.motivation || b.anecdote || b.joke || b.github || b.greeting);
}

export function salvageBriefing(input: unknown): SalvageResult {
  const strict = validateBriefing(input);
  if (strict.ok) return { ok: true, data: strict.data, removed: [] };
  if (!input || typeof input !== "object" || Array.isArray(input)) return strict;
  if (findSecrets(JSON.stringify(input)).length) return strict;

  const raw = structuredClone(migrate(input)) as Node;
  const removed: Removed[] = [];
  dropDuplicates(raw, removed);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const parsed = BriefingSchema.safeParse(raw);
    if (parsed.success) {
      const final = validateBriefing(raw);
      return final.ok && hasContent(final.data) ? { ok: true, data: final.data, removed } : strict;
    }
    const targets = new Map<string, Path>();
    for (const issue of parsed.error.issues) {
      const path = target(issue.path as Path);
      if (!path || at(raw, path) === undefined) return strict;
      const key = path.join(".");
      if (targets.has(key)) continue;
      targets.set(key, path);
      removed.push({ path: key, label: labelOf(at(raw, path)), reason: `${issue.path.join(".")} : ${issue.message}` });
    }
    // Un élément contenu dans un autre élément retiré n'a pas à l'être deux fois.
    remove(raw, [...targets.values()].filter((p) => ![...targets.values()].some((q) => q.length < p.length && q.every((k, i) => k === p[i]))));
  }
  return strict;
}

const LISTS: Path[] = [["schedule"], ["importantEmails"], ["courseSummaries"], ["darsInnovations"], ["lastSunInnovations"], ["news", "world"], ["news", "france"], ["news", "paris"], ["technology", "articles"], ["technology", "securityAlerts"], ["psg", "news"], ["psg", "matches"], ["psg", "injuries"], ["psg", "players"], ["gaming", "articles"], ["gameDevelopment", "articles"]];
const idsAt = (root: unknown, path: Path) => {
  const list = at(root, path);
  return Array.isArray(list) ? (list as Array<{ id?: string; _delete?: boolean }>) : [];
};

/**
 * Actualisation partielle : on peut écarter un élément qu'elle ajoute mal, jamais quelque chose qui était déjà en ligne.
 * Si une rubrique entière ou un élément existant devait disparaître, toute l'actualisation est refusée.
 */
export function salvageUpdate(current: Briefing, merged: unknown, patch: Record<string, unknown>): SalvageResult {
  const result = salvageBriefing(merged);
  if (!result.ok || !result.removed.length) return result;
  const lost =
    result.removed.some((r) => !/\.\d+(\.|$)/.test(r.path)) ||
    LISTS.some((path) => {
      const deleted = new Set(idsAt(patch, path).filter((x) => x?._delete).map((x) => x.id));
      const after = new Set(idsAt(result.data, path).map((x) => x.id));
      return idsAt(current, path).some((x) => !after.has(x.id) && !deleted.has(x.id));
    });
  return lost ? { ok: false, errors: result.removed.map((r) => r.reason) } : result;
}

/** Le connecteur d'un assistant ajoute parfois un BOM ou entoure le fichier d'un bloc de code Markdown. */
export function parseLoose(text: string): ValidationResult<unknown> {
  const clean = text.replace(/^\uFEFF/, "").trim();
  const fenced = /^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(clean);
  return parseJson(fenced ? fenced[1] : clean);
}
