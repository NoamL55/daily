import { promises as fs } from "node:fs";
import path from "node:path";

type Json = Record<string, unknown>;
/** Édition de la veille : d'autres sujets que ceux du jour, comme dans la réalité (un sujet répété serait masqué). */
function otherSubjects(example: Json): Json {
  let n = 0;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    const o = v as Json;
    const next = Object.fromEntries(Object.entries(o).map(([k, x]) => [k, walk(x)])) as Json;
    if (typeof o.id === "string" && typeof o.title === "string" && typeof o.summary === "string" && Array.isArray(o.sources)) {
      next.id = `${o.id}-veille`;
      next.title = `[DÉMO] Sujet de la veille numéro ${++n}`;
      next.sources = (o.sources as Json[]).map((s) => ({ ...s, ...(s.url ? { url: `https://example.com/veille/${n}` } : {}) }));
      delete next.related;
    }
    return next;
  };
  const out = walk(example) as Json;
  if (typeof example.headlineArticleId === "string") out.headlineArticleId = `${example.headlineArticleId}-veille`;
  delete out.anecdote;
  delete out.joke;
  out.darsInnovations = [];
  out.lastSunInnovations = [];
  return out;
}

/** Prépare un dossier de données de test : l'exemple de démonstration daté d'aujourd'hui et d'hier. */
export default async function globalSetup() {
  const root = process.env.E2E_DATA_DIR || path.join(__dirname, ".data");
  await fs.rm(root, { recursive: true, force: true });
  await fs.mkdir(path.join(root, "briefings"), { recursive: true });
  const example = JSON.parse(await fs.readFile(path.join(__dirname, "..", "..", "examples", "briefing.example.json"), "utf8"));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.now() - 86400000));
  const now = new Date().toISOString();
  for (const date of [today, yesterday]) {
    const briefing = { ...(date === today ? example : otherSubjects(example)), date, generatedAt: now, updatedAt: now, greeting: date === today ? "Bonjour, matinée de test" : "Matinée de la veille" };
    await fs.writeFile(path.join(root, "briefings", `${date}.json`), JSON.stringify(briefing, null, 2), "utf8");
  }
  // Bases d'innovations de démonstration (les vraies bases du dépôt restent vides tant que rien n'est découvert).
  await fs.mkdir(path.join(root, "innovations"), { recursive: true });
  for (const project of ["dars", "le-dernier-soleil"]) {
    const source = path.join(__dirname, "..", "..", "examples", `innovations.${project}.example.json`);
    await fs.copyFile(source, path.join(root, "innovations", `${project}.json`));
  }
  process.env.E2E_TODAY = today;
  process.env.E2E_YESTERDAY = yesterday;
}
