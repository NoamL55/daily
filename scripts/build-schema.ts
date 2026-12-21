/**
 * Génère les JSON Schema publics à partir des schémas zod (source unique de vérité) :
 *   docs/briefing.schema.json         briefing complet
 *   docs/briefing-update.schema.json  actualisation partielle
 *   docs/innovations.schema.json      base cumulative des innovations (data/innovations/<projet>.json)
 *   docs/CHATGPT-BRIEFING-SCHEMA.json copie du schéma du briefing, référencée par le guide ChatGPT
 * Usage : npm run schema:build
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { BriefingSchema, BriefingUpdateSchema, SCHEMA_VERSION } from "../src/lib/schema/briefing";
import { INNOVATION_SCHEMA_VERSION, InnovationFileSchema } from "../src/lib/schema/innovation";

type JsonSchema = Record<string, unknown>;

function toSchema(schema: z.ZodType, meta: { $id: string; title: string; description: string }): JsonSchema {
  // io: "input" = ce qu'un éditeur doit envoyer (les champs à valeur par défaut restent facultatifs).
  const { $schema, ...rest } = z.toJSONSchema(schema, { target: "draft-2020-12", io: "input", unrepresentable: "any", reused: "ref" }) as JsonSchema;
  return { $schema, ...meta, ...rest };
}

export function buildSchemas(): { briefing: JsonSchema; update: JsonSchema; innovations: JsonSchema } {
  return {
    briefing: toSchema(BriefingSchema, {
      $id: `urn:daily:schema:briefing:${SCHEMA_VERSION}`,
      title: `Briefing DAILY (schéma ${SCHEMA_VERSION})`,
      description:
        "Briefing quotidien complet publié dans data/briefings/AAAA-MM-JJ.json. Fichier généré depuis src/lib/schema/briefing.ts : ne pas le modifier à la main. Contraintes supplémentaires vérifiées par le serveur et non exprimables ici : URL en https:// uniquement, dates-heures ISO 8601, identifiants uniques par liste, aucun secret (jeton, code, mot de passe).",
    }),
    update: toSchema(BriefingUpdateSchema, {
      $id: `urn:daily:schema:briefing-update:${SCHEMA_VERSION}`,
      title: `Actualisation partielle DAILY (schéma ${SCHEMA_VERSION})`,
      description:
        "Actualisation partielle publiée dans data/updates/AAAA-MM-JJ/<nom>.json. « patch » est un fragment de briefing : seules les rubriques présentes sont modifiées ; les éléments de liste sont fusionnés par « id » et supprimés avec { \"id\": \"…\", \"_delete\": true }. Le briefing fusionné doit rester conforme à urn:daily:schema:briefing:" +
        SCHEMA_VERSION +
        ". Fichier généré : ne pas le modifier à la main.",
    }),
    innovations: toSchema(InnovationFileSchema, {
      $id: `urn:daily:schema:innovations:${INNOVATION_SCHEMA_VERSION}`,
      title: `Base des innovations DAILY (schéma ${INNOVATION_SCHEMA_VERSION})`,
      description:
        "Base cumulative des innovations d'un projet, enregistrée dans data/innovations/<projet>.json (dars ou le-dernier-soleil). Une fiche par technologie : même identifiant ou même nom (sans tenir compte des accents, de la casse et des espaces) = actualisation, jamais de doublon. Fichier généré depuis src/lib/schema/innovation.ts : ne pas le modifier à la main. Contraintes vérifiées par le serveur et non exprimables ici : URL en https:// uniquement, identifiants et noms uniques, aucun secret.",
    }),
  };
}

export function serialize(schema: JsonSchema): string {
  return `${JSON.stringify(schema, null, 2)}\n`;
}

export const SCHEMA_FILES = { briefing: "briefing.schema.json", update: "briefing-update.schema.json", innovations: "innovations.schema.json" } as const;
/** Copies identiques, sous un nom destiné à ChatGPT (docs/CHATGPT-BRIEFING-GUIDE.md). */
export const SCHEMA_COPIES = { "CHATGPT-BRIEFING-SCHEMA.json": "briefing" } as const satisfies Record<string, keyof typeof SCHEMA_FILES>;

function main() {
  const docs = path.join(process.cwd(), "docs");
  mkdirSync(docs, { recursive: true });
  const schemas = buildSchemas();
  for (const key of Object.keys(SCHEMA_FILES) as Array<keyof typeof SCHEMA_FILES>) {
    writeFileSync(path.join(docs, SCHEMA_FILES[key]), serialize(schemas[key]), "utf8");
    console.log(`écrit : ${path.join("docs", SCHEMA_FILES[key])}`);
  }
  for (const [file, key] of Object.entries(SCHEMA_COPIES)) {
    writeFileSync(path.join(docs, file), serialize(schemas[key]), "utf8");
    console.log(`écrit : ${path.join("docs", file)}`);
  }
}

if (process.argv[1] && path.basename(process.argv[1]).startsWith("build-schema")) main();
