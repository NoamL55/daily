/**
 * Valide tous les fichiers de données avec les validateurs du projet :
 *   data/briefings/*.json, data/updates/<date>/*.json, data/innovations/*.json, examples/*.json
 * Chaque briefing passe aussi le validateur éditorial (src/lib/quality.ts, checkBriefing) :
 *   cohérence (dates de matchs et statut, vérifications datées dans le futur, date ≠ nom de fichier,
 *   heure de fin avant le début), rubriques non vérifiées, images (adresse, hôte, licence, crédit),
 *   doublons (identifiants, titres, images), sources mal formées, articles incomplets,
 *   anecdotes et blagues déjà publiées (comparées aux éditions précédentes de data/briefings).
 *   Les erreurs éditoriales d'une édition passée (date < aujourd'hui, heure de Paris) sont ramenées au rang
 *   d'avertissements : l'historique publié ne fait pas échouer la validation.
 * Signale aussi :
 *   - les anecdotes / blagues d'une actualisation déjà utilisées dans une autre édition ;
 *   - les renvois darsInnovations / lastSunInnovations vers une fiche absente de la base.
 * Usage : npm run validate:data [-- --strict] [-- --verbose]
 *   --strict  : les avertissements font échouer
 *   --verbose : affiche aussi les informations
 * Code de sortie : 0 si tout est valide, 1 sinon. Un dossier data/ absent n'est pas une erreur.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { INNOVATION_PROJECTS, isInnovationProject, validateInnovationFile, type InnovationProject } from "../src/lib/schema/innovation";
import { checkBriefing, formatIssue, pastEditionOf, type CheckIssue, type PastEdition } from "../src/lib/quality";
import type { Briefing } from "../src/lib/schema/briefing";
import { mergePatch, sanitizePatch } from "../src/lib/schema/merge";
import { findSecrets, parseJson, validateBriefing, validateUpdate } from "../src/lib/schema/validate";
import { DATE_RE, UPDATE_NAME_RE } from "../src/lib/store/types";
import { todayParis } from "../src/lib/time";

const root = process.cwd();
const dataDir = path.resolve(root, process.env.DAILY_DATA_DIR || "data");
const strict = process.argv.includes("--strict");
const verbose = process.argv.includes("--verbose");
const today = todayParis();
const infos: string[] = [];

let checked = 0;
let failed = 0;
const warnings: string[] = [];
const rel = (file: string) => path.relative(root, file).split(path.sep).join("/");

function listJson(dir: string): string[] {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  return readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith(".json"))
    .sort()
    .map((f) => path.join(dir, f));
}

function report(file: string, errors: string[]) {
  checked += 1;
  if (errors.length === 0) {
    console.log(`  OK      ${rel(file)}`);
    return;
  }
  failed += 1;
  console.log(`  ERREUR  ${rel(file)}`);
  for (const e of errors) console.log(`            - ${e}`);
}

function readJson(file: string): { ok: true; data: unknown } | { ok: false; errors: string[] } {
  return parseJson(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

type Used = { date: string; kind: "anecdote" | "blague"; id: string; file: string; update: boolean };
const used: Used[] = [];

function collectIds(source: unknown, date: string, file: string, update = false) {
  if (!source || typeof source !== "object") return;
  const s = source as { anecdote?: { id?: unknown }; joke?: { id?: unknown } };
  if (typeof s.anecdote?.id === "string") used.push({ date, kind: "anecdote", id: s.anecdote.id, file, update });
  if (typeof s.joke?.id === "string") used.push({ date, kind: "blague", id: s.joke.id, file, update });
}

/** Renvois d'un briefing (ou d'un fragment de briefing) vers les bases d'innovations. */
type Ref = { project: InnovationProject; id: string; file: string };
const REF_KEYS = { darsInnovations: "dars", lastSunInnovations: "le-dernier-soleil" } as const;
function collectRefs(source: unknown, file: string, into: Ref[]) {
  if (!source || typeof source !== "object") return;
  for (const key of Object.keys(REF_KEYS) as Array<keyof typeof REF_KEYS>) {
    const list = (source as Record<string, unknown>)[key];
    if (!Array.isArray(list)) continue;
    for (const ref of list) {
      const id = (ref as { id?: unknown } | null)?.id;
      if (typeof id === "string" && (ref as { _delete?: unknown })._delete !== true) into.push({ project: REF_KEYS[key], id, file });
    }
  }
}

/** Valide une base d'innovations ; renvoie les identifiants connus si elle est valide. */
function checkInnovationFile(file: string, expectedProject: string | null): { errors: string[]; project?: InnovationProject; ids?: Set<string>; demo?: boolean } {
  const json = readJson(file);
  if (!json.ok) return { errors: json.errors };
  const result = validateInnovationFile(json.data);
  if (!result.ok) return { errors: result.errors };
  const errors: string[] = [];
  if (expectedProject !== null && result.data.project !== expectedProject) errors.push(`Le champ project (${result.data.project}) ne correspond pas au nom du fichier (${expectedProject})`);
  for (const s of findSecrets(JSON.stringify(result.data))) errors.push(`Contenu refusé : semble contenir un secret (${s})`);
  return { errors, project: result.data.project, ids: new Set(result.data.items.map((i) => i.id)), demo: result.data.demo };
}

/* ---------- Bases d'innovations ---------- */
console.log(`Innovations (${rel(path.join(dataDir, "innovations")) || "."})`);
const knownIds = new Map<InnovationProject, Set<string>>();
const innovationFiles = listJson(path.join(dataDir, "innovations"));
if (innovationFiles.length === 0) console.log("  (aucun fichier)");
for (const file of innovationFiles) {
  const name = path.basename(file, ".json");
  const errors: string[] = [];
  if (!isInnovationProject(name)) errors.push(`Nom de fichier attendu : ${INNOVATION_PROJECTS.map((p) => `${p}.json`).join(" ou ")}`);
  const result = checkInnovationFile(file, isInnovationProject(name) ? name : null);
  errors.push(...result.errors);
  if (!errors.length && result.project && result.ids) {
    knownIds.set(result.project, result.ids);
    if (result.demo) warnings.push(`${rel(file)} : base marquée « demo » dans les données publiées`);
  }
  report(file, errors);
}

/* ---------- Briefings complets ---------- */
console.log(`\nBriefings (${rel(path.join(dataDir, "briefings")) || "."})`);
const dataRefs: Ref[] = [];
const briefingFiles = listJson(path.join(dataDir, "briefings"));
if (briefingFiles.length === 0) console.log("  (aucun fichier)");
// Première passe : lecture brute de toutes les éditions, pour l'anti-répétition des anecdotes et blagues.
const briefingJson = new Map(briefingFiles.map((file) => [file, readJson(file)] as const));
const history: PastEdition[] = [];
for (const [file, json] of briefingJson) {
  const past = json.ok ? pastEditionOf(json.data, path.basename(file, ".json")) : null;
  if (past) history.push(past);
}
const line = (file: string, i: CheckIssue) => `${rel(file)} : ${formatIssue(i)}`;

/**
 * État réellement servi par le site : le briefing complet, puis ses actualisations valides postérieures
 * (même ordre que src/lib/briefings.ts : updatedAt, puis nom). Repli sur le briefing seul si la fusion échoue.
 */
function servedState(date: string, briefing: Briefing): { state: unknown; applied: number } {
  const dir = path.join(dataDir, "updates", date);
  const updates = listJson(dir)
    .filter((f) => UPDATE_NAME_RE.test(path.basename(f)))
    .flatMap((f) => {
      const json = readJson(f);
      const u = json.ok ? validateUpdate(json.data) : null;
      return u?.ok && u.data.date === date && Date.parse(u.data.updatedAt) > Date.parse(briefing.updatedAt) ? [{ name: path.basename(f), update: u.data }] : [];
    })
    .sort((a, b) => Date.parse(a.update.updatedAt) - Date.parse(b.update.updatedAt) || a.name.localeCompare(b.name));
  let state: Briefing = briefing;
  let applied = 0;
  for (const { update } of updates) {
    const merged = validateBriefing(mergePatch(state, { ...sanitizePatch(update.patch), updatedAt: update.updatedAt }));
    if (merged.ok) {
      state = merged.data;
      applied += 1;
    }
  }
  return { state, applied };
}

for (const file of briefingFiles) {
  const name = path.basename(file, ".json");
  const errors: string[] = [];
  if (!DATE_RE.test(name)) errors.push("Nom de fichier attendu : AAAA-MM-JJ.json");
  const json = briefingJson.get(file)!;
  if (!json.ok) errors.push(...json.errors);
  else {
    const result = validateBriefing(json.data);
    if (!result.ok) errors.push(...result.errors);
    else {
      const served = servedState(result.data.date, result.data);
      if (served.applied) infos.push(`${rel(file)} : contrôles éditoriaux sur l'état servi (briefing + ${served.applied} actualisation(s))`);
      const check = checkBriefing(served.state, { fileDate: DATE_RE.test(name) ? name : undefined, history: history.filter((h) => h.date < result.data.date) });
      // Une édition passée ne peut plus être corrigée utilement : ses erreurs éditoriales deviennent des avertissements.
      const past = result.data.date < today;
      for (const i of check.errors) {
        if (i.code === "file-date" || !past) errors.push(formatIssue(i));
        else warnings.push(`${line(file, i)} (édition passée)`);
      }
      for (const i of check.warnings) warnings.push(line(file, i));
      for (const i of check.infos) infos.push(line(file, i));
      if (result.data.demo) warnings.push(`${rel(file)} : briefing marqué « demo » dans les données publiées`);
      collectIds(result.data, result.data.date, rel(file));
      collectRefs(result.data, rel(file), dataRefs);
    }
  }
  report(file, errors);
}

/* ---------- Actualisations partielles ---------- */
console.log(`\nActualisations (${rel(path.join(dataDir, "updates")) || "."})`);
const updatesRoot = path.join(dataDir, "updates");
const updateDirs = existsSync(updatesRoot) ? readdirSync(updatesRoot).filter((d) => statSync(path.join(updatesRoot, d)).isDirectory()).sort() : [];
let updateCount = 0;
for (const dir of updateDirs) {
  for (const file of listJson(path.join(updatesRoot, dir))) {
    updateCount += 1;
    const errors: string[] = [];
    if (!DATE_RE.test(dir)) errors.push("Dossier attendu : data/updates/AAAA-MM-JJ/");
    if (!UPDATE_NAME_RE.test(path.basename(file))) errors.push("Nom de fichier refusé par le site (lettres, chiffres, tirets, points ; 85 caractères au plus)");
    const json = readJson(file);
    if (!json.ok) errors.push(...json.errors);
    else {
      const result = validateUpdate(json.data);
      if (!result.ok) errors.push(...result.errors);
      else {
        if (result.data.date !== dir) errors.push(`Le champ date (${result.data.date}) ne correspond pas au dossier (${dir})`);
        if (!briefingFiles.some((b) => path.basename(b, ".json") === dir)) warnings.push(`${rel(file)} : aucun briefing complet pour le ${dir}, l'actualisation ne sera jamais appliquée`);
        collectIds(result.data.patch, result.data.date, rel(file), true);
        collectRefs(result.data.patch, rel(file), dataRefs);
      }
    }
    report(file, errors);
  }
}
if (updateCount === 0) console.log("  (aucun fichier)");

/* ---------- Exemples ---------- */
console.log("\nExemples (examples)");
const exampleIds = new Map<InnovationProject, Set<string>>();
const exampleRefs: Ref[] = [];
const exampleFiles = listJson(path.join(root, "examples"));
if (exampleFiles.length === 0) console.log("  (aucun fichier)");
for (const file of exampleFiles) {
  const base = path.basename(file);
  const innovationName = /^innovations\.([a-z0-9-]+)\.example\.json$/.exec(base);
  if (innovationName) {
    const result = checkInnovationFile(file, innovationName[1]);
    if (!result.errors.length && result.project && result.ids) exampleIds.set(result.project, result.ids);
    if (!result.errors.length && result.demo !== true) warnings.push(`${rel(file)} : un exemple devrait porter "demo": true`);
    report(file, result.errors);
    continue;
  }
  const json = readJson(file);
  if (!json.ok) {
    report(file, json.errors);
    continue;
  }
  const isUpdate = !!json.data && typeof json.data === "object" && "patch" in (json.data as object);
  const result = isUpdate ? validateUpdate(json.data) : validateBriefing(json.data);
  if (result.ok) collectRefs(isUpdate ? (result.data as { patch: unknown }).patch : result.data, rel(file), exampleRefs);
  const errors = result.ok ? [] : [...result.errors];
  if (result.ok && !isUpdate) {
    // Les exemples sont datés : pas de contrôle « dans le futur » (aucune horloge de référence pertinente).
    const check = checkBriefing(json.data, { now: new Date(8.64e15) });
    errors.push(...check.errors.map(formatIssue));
    for (const i of check.warnings) warnings.push(line(file, i));
  }
  report(file, errors);
}

/* ---------- Exemple de référence pour ChatGPT ---------- */
console.log("\nDocumentation (docs/CHATGPT-BRIEFING-EXAMPLE.json)");
const guideExample = path.join(root, "docs", "CHATGPT-BRIEFING-EXAMPLE.json");
if (!existsSync(guideExample)) console.log("  (absent)");
else {
  const json = readJson(guideExample);
  if (!json.ok) report(guideExample, json.errors);
  else {
    const check = checkBriefing(json.data, { now: new Date(8.64e15) });
    for (const i of check.warnings) warnings.push(line(guideExample, i));
    report(guideExample, check.errors.map(formatIssue));
  }
}

/* ---------- Renvois vers les bases d'innovations ---------- */
function checkRefs(refs: Ref[], bases: Map<InnovationProject, Set<string>>, where: string) {
  for (const ref of refs) {
    const ids = bases.get(ref.project);
    if (!ids) warnings.push(`${ref.file} : renvoi vers « ${ref.id} », mais la base ${ref.project} est absente ou invalide (${where})`);
    else if (!ids.has(ref.id)) warnings.push(`${ref.file} : renvoi vers « ${ref.id} », absent de la base ${ref.project} (${where})`);
  }
}
checkRefs(dataRefs, knownIds, rel(path.join(dataDir, "innovations")));
checkRefs(exampleRefs, exampleIds, "examples/innovations.*.example.json");

/* ---------- Anti-répétition ---------- */
used.sort((a, b) => a.date.localeCompare(b.date) || a.file.localeCompare(b.file));
const firstSeen = new Map<string, Used>();
for (const u of used) {
  const key = `${u.kind}:${u.id}`;
  const first = firstSeen.get(key);
  if (!first) firstSeen.set(key, u);
  // Les briefings complets sont déjà comparés entre eux par checkBriefing ; ici, les cas impliquant une actualisation.
  else if (first.date !== u.date && (u.update || first.update)) warnings.push(`${u.file} : ${u.kind} « ${u.id} » déjà utilisée dans l'édition du ${first.date} (${first.file})`);
}

console.log(`\nAvertissements : ${warnings.length}`);
for (const w of warnings) console.log(`  ! ${w}`);
if (verbose) {
  console.log(`\nInformations : ${infos.length}`);
  for (const i of infos) console.log(`  · ${i}`);
}

const bad = failed > 0 || (strict && warnings.length > 0);
console.log(`\n${checked} fichier(s) vérifié(s), ${failed} en erreur, ${warnings.length} avertissement(s)${strict ? " (mode strict)" : ""}.`);
console.log(bad ? "ÉCHEC" : "SUCCÈS");
process.exit(bad ? 1 : 0);
