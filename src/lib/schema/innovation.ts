import { z } from "zod";
import { ChartSchema, ImageSchema, SourceSchema } from "./briefing";

/**
 * Base de connaissances cumulative des innovations (DARS et Le Dernier Soleil).
 * Indépendante du briefing quotidien : un fichier par projet, enrichi au fil du temps,
 * une entrée par technologie (mise à jour, jamais recréée).
 */

export const INNOVATION_SCHEMA_VERSION = "1.0";
export const INNOVATION_PROJECTS = ["dars", "le-dernier-soleil"] as const;
export type InnovationProject = (typeof INNOVATION_PROJECTS)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date attendue au format AAAA-MM-JJ");
const httpsUrl = z.string().refine((v) => /^https:\/\//i.test(v), "URL https:// attendue");
const id = z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9._-]*$/i, "Identifiant stable : lettres, chiffres, tirets, points");
const lines = z.array(z.string().min(1).max(600)).max(20).default([]);

export const InnovationStatusSchema = z
  .enum(["to-study", "promising", "to-test", "validated", "rejected", "integrated"])
  .describe("to-study = à étudier ; promising = prometteur ; to-test = à tester ; validated = validé ; rejected = non retenu ; integrated = intégré");

export const InnovationSchema = z.object({
  id,
  name: z.string().min(1).max(160).describe("Nom de la technologie"),
  category: z.string().min(1).max(60).describe("Catégorie (ex. « Modèles IA locaux », « Rendu graphique », « Audio »)"),
  discoveredAt: isoDate.describe("Date de découverte"),
  updatedAt: isoDate.optional().describe("Date de la dernière actualisation de la fiche"),
  description: z.string().min(1).max(3000),
  officialSource: SourceSchema.describe("Source officielle, obligatoire"),
  documentationUrl: httpsUrl.optional(),
  githubUrl: httpsUrl.optional(),
  license: z.string().max(120).optional().describe("Licence (ex. MIT, Apache-2.0, propriétaire). Absent si inconnue."),
  openSource: z.boolean().optional().describe("true uniquement si la licence est réellement open source"),
  cost: z.object({ kind: z.enum(["free", "freemium", "paid", "unknown"]), detail: z.string().max(300).optional() }).describe("Coût estimé"),
  hardware: z
    .object({ compatibility: z.enum(["compatible", "limited", "incompatible", "unknown"]), detail: z.string().max(500).optional() })
    .describe("Compatibilité avec le matériel disponible (serveur RTX 3060 12 Go pour DARS). detail = configuration nécessaire."),
  difficulty: z.enum(["low", "medium", "high", "unknown"]).describe("Difficulté d'intégration"),
  learningTime: z.string().max(120).optional().describe("Temps d'apprentissage estimé"),
  useCase: z.string().min(1).max(2000).describe("Usage concret : fonctionnalité potentielle pour DARS, ou cas d'utilisation dans Le Dernier Soleil"),
  benefits: lines.describe("Bénéfices attendus"),
  risks: lines.describe("Risques et limitations"),
  dependencies: lines,
  alternatives: lines,
  priority: z.enum(["low", "medium", "high", "critical"]),
  maturity: z.enum(["research", "experimental", "beta", "stable", "mature", "unknown"]).describe("Niveau de maturité"),
  status: InnovationStatusSchema,
  target: z.enum(["dars", "dars-enterprise", "both"]).optional().describe("Projet DARS uniquement : DARS, DARS Enterprise ou les deux"),
  engines: z.array(z.string().max(60)).max(10).optional().describe("Le Dernier Soleil uniquement : moteurs compatibles"),
  images: z.array(ImageSchema).max(8).optional().describe("Photographies ou illustrations autorisées"),
  video: z.object({ url: httpsUrl, title: z.string().max(300) }).optional().describe("Vidéo de démonstration"),
  charts: z.array(ChartSchema).max(6).optional(),
  tags: z.array(z.string().max(40)).max(12).optional(),
  history: z
    .array(z.object({ date: isoDate, status: InnovationStatusSchema, note: z.string().max(600) }))
    .max(60)
    .default([])
    .describe("Historique des changements d'état"),
});

export const InnovationFileSchema = z.object({
  schemaVersion: z.literal(INNOVATION_SCHEMA_VERSION),
  project: z.enum(INNOVATION_PROJECTS),
  updatedAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Date-heure ISO 8601 attendue"),
  demo: z.boolean().optional().describe("true uniquement pour des données de démonstration fictives"),
  items: z.array(InnovationSchema).max(2000).default([]),
});

export type Innovation = z.infer<typeof InnovationSchema>;
export type InnovationFile = z.infer<typeof InnovationFileSchema>;
export type InnovationStatus = z.infer<typeof InnovationStatusSchema>;

export function isInnovationProject(v: unknown): v is InnovationProject {
  return typeof v === "string" && (INNOVATION_PROJECTS as readonly string[]).includes(v);
}

/** Clé de dédoublonnage : même technologie quel que soit l'habillage du nom. */
export function innovationKey(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export type InnovationValidation = { ok: true; data: InnovationFile } | { ok: false; errors: string[] };

export function validateInnovationFile(input: unknown): InnovationValidation {
  const parsed = InnovationFileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.slice(0, 40).map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`) };
  const errors: string[] = [];
  const ids = new Map<string, string>();
  const names = new Map<string, string>();
  for (const item of parsed.data.items) {
    if (ids.has(item.id)) errors.push(`Identifiant en double « ${item.id} »`);
    ids.set(item.id, item.name);
    const key = innovationKey(item.name);
    if (names.has(key)) errors.push(`Doublon : « ${item.name} » existe déjà sous l'identifiant « ${names.get(key)} » : actualiser cette fiche au lieu d'en créer une autre`);
    names.set(key, item.id);
  }
  return errors.length ? { ok: false, errors } : { ok: true, data: parsed.data };
}
