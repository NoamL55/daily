/**
 * Génère la version Markdown des bases d'innovations, lisible par les agents IA :
 *   data/innovations/dars.json               -> docs/NOUVEAUTES-DARS-POSSIBLES.md
 *   data/innovations/le-dernier-soleil.json  -> docs/NOUVEAUTES-DERNIER-SOLEIL-POSSIBLES.md
 * Usage : npm run innovations:md            écrit les fichiers
 *         npm run innovations:md -- --check n'écrit rien ; code 1 si un Markdown diffère du JSON
 * Code de sortie 1 si une base est absente ou invalide.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { MARKDOWN_PATHS, renderInnovationsMarkdown } from "../src/lib/innovation-markdown";
import { INNOVATION_PROJECTS, validateInnovationFile } from "../src/lib/schema/innovation";
import { parseJson } from "../src/lib/schema/validate";

export type MarkdownRun = { code: 0 | 1; lines: string[] };

/** Les fins de ligne sont comparées sans tenir compte de CRLF (git peut les convertir sous Windows). */
const normalize = (text: string) => text.replace(/\r\n/g, "\n");

export function runInnovationsMarkdown(options: { root: string; dataDir?: string; check?: boolean }): MarkdownRun {
  const dataDir = path.resolve(options.root, options.dataDir || "data");
  const lines: string[] = [];
  let code: 0 | 1 = 0;
  for (const project of INNOVATION_PROJECTS) {
    const source = path.join(dataDir, "innovations", `${project}.json`);
    const target = path.join(options.root, ...MARKDOWN_PATHS[project].split("/"));
    const label = MARKDOWN_PATHS[project];
    if (!existsSync(source)) {
      lines.push(`ERREUR  ${project} : fichier absent (${path.relative(options.root, source).split(path.sep).join("/")})`);
      code = 1;
      continue;
    }
    const json = parseJson(readFileSync(source, "utf8").replace(/^\uFEFF/, ""));
    const checked = json.ok ? validateInnovationFile(json.data) : json;
    const errors = checked.ok ? (checked.data.project === project ? [] : [`Le champ project (${checked.data.project}) ne correspond pas au fichier (${project})`]) : checked.errors;
    if (!checked.ok || errors.length) {
      lines.push(`ERREUR  ${project} : base invalide`, ...errors.map((e) => `          - ${e}`));
      code = 1;
      continue;
    }
    const markdown = renderInnovationsMarkdown(checked.data);
    if (options.check) {
      const current = existsSync(target) ? readFileSync(target, "utf8") : null;
      if (current !== null && normalize(current) === markdown) lines.push(`OK      ${label} est cohérent avec le JSON (${checked.data.items.length} fiche(s))`);
      else {
        lines.push(`ERREUR  ${label} ${current === null ? "est absent" : "diffère du JSON"} : lancer « npm run innovations:md »`);
        code = 1;
      }
    } else {
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, markdown, "utf8");
      lines.push(`écrit : ${label} (${checked.data.items.length} fiche(s))`);
    }
  }
  return { code, lines };
}

if (process.argv[1] && path.basename(process.argv[1]).startsWith("build-innovations-md")) {
  const result = runInnovationsMarkdown({ root: process.cwd(), dataDir: process.env.DAILY_DATA_DIR, check: process.argv.includes("--check") });
  for (const line of result.lines) console.log(line);
  process.exit(result.code);
}
