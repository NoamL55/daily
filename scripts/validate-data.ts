/**
 * Valide tous les fichiers de données avec les validateurs du projet :
 *   data/briefings/*.json, data/updates/<date>/*.json, data/innovations/*.json, examples/*.json
 * Signale aussi :
 *   - les anecdotes / blagues déjà utilisées dans une édition antérieure ;
 *   - les renvois darsInnovations / lastSunInnovations vers une fiche absente de la base.
 * Usage : npm run validate:data [-- --strict]   (--strict : les avertissements font échouer)
 * Code de sortie : 0 si tout est valide, 1 sinon. Un dossier data/ absent n'est pas une erreur.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { INNOVATION_PROJECTS, isInnovationProject, validateInnovationFile, type InnovationProject } from "../src/lib/schema/innovation";
import { qualityReport } from "../src/lib/quality";
import { findSecrets, parseJson, validateBriefing, validateUpdate } from "../src/lib/schema/validate";
import { DATE_RE, UPDATE_NAME_RE } from "../src/lib/store/types";

const root = process.cwd();
const dataDir = path.resolve(root, process.env.DAILY_DATA_DIR || "data");
const strict = process.argv.includes("--strict");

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

type Used = { date: string; kind: "anecdote" | "blague"; id: string; file: string };
const used: Used[] = [];

function collectIds(source: unknown, date: string, file: string) {
  if (!source || typeof source !== "object") return;
  const s = source as { anecdote?: { id?: unknown }; joke?: { id?: unknown } };
  if (typeof s.anecdote?.id === "string") used.push({ date, kind: "anecdote", id: s.anecdote.id, file });
  if (typeof s.joke?.id === "string") used.push({ date, kind: "blague", id: s.joke.id, file });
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
for (const file of briefingFiles) {
  const name = path.basename(file, ".json");
  const errors: string[] = [];
  if (!DATE_RE.test(name)) errors.push("Nom de fichier attendu : AAAA-MM-JJ.json");
  const json = readJson(file);
  if (!json.ok) errors.push(...json.errors);
  else {
    const result = validateBriefing(json.data);
    if (!result.ok) errors.push(...result.errors);
    else {
      if (DATE_RE.test(name) && result.data.date !== name) errors.push(`Le champ date (${result.data.date}) ne correspond pas au nom du fichier (${name})`);
      if (result.data.demo) warnings.push(`${rel(file)} : briefing marqué « demo » dans les données publiées`);
      for (const q of qualityReport(result.data)) if (q.level === "warning") warnings.push(`${rel(file)} : [qualité] ${q.section} — ${q.message}`);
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
        collectIds(result.data.patch, result.data.date, rel(file));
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
  report(file, result.ok ? [] : result.errors);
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
  else if (first.date !== u.date) warnings.push(`${u.file} : ${u.kind} « ${u.id} » déjà utilisée dans l'édition du ${first.date} (${first.file})`);
}

console.log(`\nAvertissements : ${warnings.length}`);
for (const w of warnings) console.log(`  ! ${w}`);

const bad = failed > 0 || (strict && warnings.length > 0);
console.log(`\n${checked} fichier(s) vérifié(s), ${failed} en erreur, ${warnings.length} avertissement(s)${strict ? " (mode strict)" : ""}.`);
console.log(bad ? "ÉCHEC" : "SUCCÈS");
process.exit(bad ? 1 : 0);
