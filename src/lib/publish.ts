import "server-only";
import { createHash } from "node:crypto";
import { loadBriefing } from "./briefings";
import { ArticleSchema, SCHEMA_VERSION } from "./schema/briefing";
import { parseLoose, salvageBriefing } from "./schema/salvage";
import { mergePatch, sanitizePatch } from "./schema/merge";
import { parseJson, validateBriefing, validateUpdate } from "./schema/validate";
import { getStore, DATE_RE } from "./store";

export type PublishResult =
  | { ok: true; status: "created" | "updated" | "unchanged"; date: string; updatedAt: string; file: string }
  | { ok: false; status: "invalid" | "not-found"; errors: string[] };

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Rubriques (et sous-listes) dont l'absence dans une republication ferait disparaître du contenu publié. */
const GUARDED_LISTS = ["schedule", "importantEmails", "courseSummaries", "darsInnovations", "lastSunInnovations"] as const;
const GUARDED_GROUPS = ["news", "technology", "psg", "football", "gaming", "gameDevelopment"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null);

/**
 * Une republication complète remplace le fichier du jour. Si elle omet une rubrique (clé absente) qui contient
 * du contenu dans l'édition publiée, c'est presque toujours une mise à jour partielle envoyée au mauvais endroit :
 * elle effacerait l'édition. On la refuse ; pour vider volontairement une rubrique, il suffit de l'envoyer vide.
 */
export function droppedSections(previous: unknown, input: unknown): string[] {
  if (!isRecord(previous) || !isRecord(input)) return [];
  const dropped: string[] = [];
  for (const key of GUARDED_LISTS) if (nonEmpty(previous[key]) && !(key in input)) dropped.push(key);
  for (const key of GUARDED_GROUPS) {
    const before = previous[key];
    if (!isRecord(before)) continue;
    const after = input[key];
    for (const [sub, value] of Object.entries(before)) {
      if (!nonEmpty(value)) continue;
      if (!isRecord(after) || !(sub in after)) dropped.push(`${key}.${sub}`);
    }
  }
  return dropped;
}

/** Retire d'une actualisation tout ce qui a déjà du contenu en ligne. `skipped` nomme ce qui a été laissé de côté. */
export function onlyEmpty(shown: unknown, patch: Record<string, unknown>): { patch: Record<string, unknown>; skipped: string[] } {
  const current = isRecord(shown) ? shown : {};
  const kept: Record<string, unknown> = {};
  const skipped: string[] = [];
  for (const [key, value] of Object.entries(patch)) {
    if ((GUARDED_GROUPS as readonly string[]).includes(key) && isRecord(value)) {
      const before = isRecord(current[key]) ? (current[key] as Record<string, unknown>) : {};
      const rest = Object.entries(value).filter(([sub]) => !nonEmpty(before[sub]) || (skipped.push(`${key}.${sub}`), false));
      if (rest.length) kept[key] = Object.fromEntries(rest);
    } else if (nonEmpty(current[key])) skipped.push(key);
    else kept[key] = value;
  }
  return { patch: kept, skipped };
}

type Json = Record<string, unknown>;

/**
 * Heures posées par le serveur : une horloge fausse côté ChatGPT ne peut ni dater l'édition du futur ni faire ignorer une rubrique.
 * Renvoyer exactement le même contenu garde les heures en place, donc ne crée pas de version.
 */
export async function stampedBriefing(input: Json, date: string, now: Date): Promise<Json> {
  const content = (o: Json) => JSON.stringify(Object.entries(o).filter(([k]) => !["schemaVersion", "generatedAt", "updatedAt", "date", "status"].includes(k)).sort(([a], [b]) => a.localeCompare(b)));
  const status = input.status ?? "published";
  const raw = await getStore().readBriefing(date).catch(() => null);
  const old = raw ? parseLoose(raw) : null;
  if (old?.ok && old.data && typeof old.data === "object" && content(old.data as Json) === content(input) && ((old.data as Json).status ?? "published") === status) return old.data as Json;
  const at = now.toISOString();
  return { ...input, schemaVersion: SCHEMA_VERSION, date, status, generatedAt: at, updatedAt: at };
}

/** Publication complète. Idempotente : republier le même contenu ne crée aucune nouvelle version. */
export async function publishBriefing(input: unknown, actor: string, options: { tolerant?: boolean } = {}): Promise<PublishResult> {
  const strict = validateBriefing(input);
  // Mode tolérant : les éléments mal remplis seront écartés à la lecture, comme pour un fichier déposé dans le dépôt.
  const checked = strict.ok || !options.tolerant ? strict : salvageBriefing(input);
  if (!checked.ok) return { ok: false, status: "invalid", errors: strict.ok ? checked.errors : [...new Set([...checked.errors, ...strict.errors])] };
  const briefing = checked.data;
  const store = getStore();
  const file = `data/briefings/${briefing.date}.json`;
  const existing = await store.readBriefing(briefing.date);
  if (existing !== null) {
    const previous = parseJson(existing);
    if (previous.ok && canonical(previous.data) === canonical(input)) {
      return { ok: true, status: "unchanged", date: briefing.date, updatedAt: briefing.updatedAt, file };
    }
    // Comparé à ce qui est affiché, actualisations comprises : le nouveau fichier les remplacera toutes.
    const shown = await loadBriefing(briefing.date).catch(() => null);
    const dropped = shown?.ok ? droppedSections(shown.value.briefing, input) : [];
    if (dropped.length) {
      return {
        ok: false,
        status: "invalid",
        errors: [
          `Republication incomplète refusée : ${dropped.join(", ")} ${dropped.length > 1 ? "contiennent" : "contient"} du contenu dans l'édition publiée mais ${dropped.length > 1 ? "sont absentes" : "est absente"} du nouveau fichier.`,
          "Pour modifier une seule rubrique, publie une actualisation partielle (PATCH /api/v1/briefings/AAAA-MM-JJ ou data/updates/). Pour vider volontairement une rubrique, envoie-la vide ([]).",
        ],
      };
    }
  }
  await store.writeBriefing(briefing.date, `${JSON.stringify(input, null, 2)}\n`, `briefing(${briefing.date}): ${existing === null ? "publication" : "mise à jour"} via ${actor}`);
  return { ok: true, status: existing === null ? "created" : "updated", date: briefing.date, updatedAt: briefing.updatedAt, file };
}

/** Actualisation partielle : un nouveau fichier dans data/updates/, les autres rubriques ne sont pas touchées. */
export async function publishUpdate(date: string, patch: unknown, actor: string, options: { note?: string; updatedAt?: string } = {}): Promise<PublishResult> {
  if (!DATE_RE.test(date)) return { ok: false, status: "invalid", errors: ["Date invalide"] };
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { ok: false, status: "invalid", errors: ["Le corps doit être un objet JSON contenant les rubriques à modifier"] };
  const current = await loadBriefing(date);
  if (current === null) return { ok: false, status: "not-found", errors: [`Aucun briefing publié pour le ${date}`] };
  if (!current.ok) return { ok: false, status: "invalid", errors: ["Le briefing existant est invalide : republier un briefing complet", ...current.errors] };

  const clean = sanitizePatch(patch as Record<string, unknown>);
  const hash = createHash("sha256").update(canonical(clean)).digest("hex").slice(0, 10);
  const store = getStore();
  // Idempotence : si l'actualisation ne change rien à l'état actuel, on ne crée aucun fichier.
  const withoutStamp = (b: unknown) => canonical({ ...(b as Record<string, unknown>), updatedAt: null });
  const preview = validateBriefing(mergePatch(current.value.briefing, clean));
  if (preview.ok && withoutStamp(preview.data) === withoutStamp(current.value.briefing)) {
    return { ok: true, status: "unchanged", date, updatedAt: current.value.briefing.updatedAt, file: `data/briefings/${date}.json` };
  }

  let updatedAt = options.updatedAt ?? new Date().toISOString();
  if (Date.parse(updatedAt) <= Date.parse(current.value.briefing.updatedAt)) updatedAt = new Date(Date.parse(current.value.briefing.updatedAt) + 1000).toISOString();
  const update = { schemaVersion: SCHEMA_VERSION, date, updatedAt, ...(options.note ? { note: options.note } : {}), patch: clean };
  const updateCheck = validateUpdate(update);
  if (!updateCheck.ok) return { ok: false, status: "invalid", errors: updateCheck.errors };
  const merged = validateBriefing(mergePatch(current.value.briefing, { ...clean, updatedAt }));
  if (!merged.ok) return { ok: false, status: "invalid", errors: merged.errors };

  const stamp = updatedAt.replace(/\D/g, "").slice(8, 14);
  const name = `${stamp}-${hash}.json`;
  await store.writeUpdate(date, name, `${JSON.stringify(update, null, 2)}\n`, `update(${date}): ${options.note ?? "actualisation partielle"} via ${actor}`);
  return { ok: true, status: "created", date, updatedAt, file: `data/updates/${date}/${name}` };
}

const ARTICLE_TARGETS = ["world", "france", "paris", "technology", "psg", "gaming", "gameDevelopment"] as const;
export type ArticleTarget = (typeof ARTICLE_TARGETS)[number];
export function isArticleTarget(v: unknown): v is ArticleTarget {
  return typeof v === "string" && (ARTICLE_TARGETS as readonly string[]).includes(v);
}

export async function publishArticle(date: string, target: ArticleTarget, article: unknown, actor: string): Promise<PublishResult> {
  const parsed = ArticleSchema.safeParse(article);
  if (!parsed.success) return { ok: false, status: "invalid", errors: parsed.error.issues.map((i) => `article.${i.path.join(".")} : ${i.message}`) };
  const patch =
    target === "technology" || target === "gaming" || target === "gameDevelopment" ? { [target]: { articles: [article] } } : target === "psg" ? { psg: { news: [article] } } : { news: { [target]: [article] } };
  return publishUpdate(date, patch, actor, { note: `article ${parsed.data.id}` });
}

export async function restoreVersion(date: string, version: string, actor: string): Promise<PublishResult> {
  const store = getStore();
  const text = await store.readVersion(date, version);
  if (text === null) return { ok: false, status: "not-found", errors: ["Version introuvable"] };
  const parsed = parseJson(text);
  if (!parsed.ok) return { ok: false, status: "invalid", errors: parsed.errors };
  // La restauration devient la version la plus récente : les actualisations antérieures ne s'appliquent plus.
  const restored = { ...(parsed.data as Record<string, unknown>), updatedAt: new Date().toISOString() };
  const checked = validateBriefing(restored);
  if (!checked.ok) return { ok: false, status: "invalid", errors: checked.errors };
  await store.writeBriefing(date, `${JSON.stringify(restored, null, 2)}\n`, `briefing(${date}): restauration de ${version.slice(0, 19)} via ${actor}`);
  return { ok: true, status: "updated", date, updatedAt: checked.data.updatedAt, file: `data/briefings/${date}.json` };
}
