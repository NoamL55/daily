import { z } from "zod";
import { MemoryEntrySchema } from "./memory";

/**
 * Données personnelles partagées entre les appareils, une valeur par clé et la plus récente l'emporte.
 * Chaque réglage a sa propre clé : modifier une note ici et une priorité ailleurs garde les deux.
 * Module pur, commun au navigateur et au serveur.
 */
export const SCOPES = ["favorites", "dars", "le-dernier-soleil", "materiel", "options", "memoire"] as const;
export type Scope = (typeof SCOPES)[number];
export type Entry = { value: unknown; at: string };
export type Records = Record<string, Entry>;
export type Change = { key: string; value: unknown; at: string };

export const STAGES = ["to-evaluate", "to-test", "testing", "test-ok", "test-ko", "integrating", "integrated"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_META: Record<Stage, { label: string; color: string }> = {
  "to-evaluate": { label: "À évaluer", color: "var(--fg-3)" },
  "to-test": { label: "À tester", color: "var(--warn)" },
  testing: { label: "Test en cours", color: "var(--info)" },
  "test-ok": { label: "Test réussi", color: "var(--ok)" },
  "test-ko": { label: "Test raté", color: "var(--bad)" },
  integrating: { label: "En cours d'intégration", color: "var(--accent-2)" },
  integrated: { label: "Intégrée", color: "var(--ok)" },
};

export const FavoriteSchema = z.object({
  id: z.string().min(1).max(160),
  date: z.string().max(40),
  title: z.string().min(1).max(300),
  section: z.string().max(80),
  href: z.string().max(400).refine((v) => v.startsWith("/") && !v.startsWith("//") && !v.includes("\\"), "Lien interne attendu"),
  summary: z.string().max(3000).optional(),
  image: z.string().max(1000).optional(),
  savedAt: z.string().max(40),
});

export const MachineSchema = z.object({
  label: z.string().trim().min(1).max(60),
  os: z.enum(["windows", "linux", "macos"]),
  osDetail: z.string().trim().max(60).default(""),
  cpu: z.string().trim().max(80).default(""),
  gpu: z.string().trim().max(80).default(""),
  gpuVendor: z.enum(["nvidia", "amd", "intel", "apple"]).nullable().default(null),
  vramGb: z.number().min(0).max(1024).nullable().default(null),
  ramGb: z.number().min(0).max(4096).nullable().default(null),
  usage: z.string().trim().max(160).default(""),
});
export type Machine = z.infer<typeof MachineSchema>;

export const AudioOptionsSchema = z.object({ speed: z.number().min(0.5).max(2), view: z.enum(["images", "texte", "audio"]) }).partial();
/** Copie de la mémoire dans le dépôt privé, pour un ChatGPT qui ne peut lire que GitHub. Éteinte tant que le propriétaire ne l'a pas demandée. */
export const MemoryOptionsSchema = z.object({ copy: z.boolean() });

const ITEM = /^[a-z0-9][a-z0-9._-]{0,119}\|(note|priority|stage)$/i;

/** Valeur acceptée pour cette clé, ou `undefined` si elle est refusée. `null` efface. */
export function cleanValue(scope: Scope, key: string, value: unknown): unknown {
  if (key.length > 260) return undefined;
  const pick = (schema: z.ZodType) => {
    if (value === null) return null;
    const r = schema.safeParse(value);
    return r.success ? r.data : undefined;
  };
  if (scope === "favorites") return key ? pick(FavoriteSchema) : undefined;
  if (scope === "materiel") return /^[a-z0-9-]{1,40}$/.test(key) ? pick(MachineSchema) : undefined;
  if (scope === "options") return key === "audio" ? pick(AudioOptionsSchema) : key === "memoire" ? pick(MemoryOptionsSchema) : undefined;
  if (scope === "memoire") return /^[a-z0-9-]{1,60}$/.test(key) ? pick(MemoryEntrySchema) : undefined;
  if (!ITEM.test(key)) return undefined;
  const field = key.slice(key.indexOf("|") + 1);
  if (field === "note") return pick(z.string().max(8000));
  return pick(field === "priority" ? z.enum(["low", "medium", "high", "critical"]) : z.enum(STAGES));
}

/** Une date future (horloge d'appareil déréglée) ne peut pas bloquer les changements suivants. */
export const clampAt = (at: string, now = Date.now()): string => {
  const t = Date.parse(at);
  return new Date(Number.isFinite(t) ? Math.min(t, now) : now).toISOString();
};

/** Le plus récent l'emporte, clé par clé ; les changements locaux non envoyés restent. */
export function mergeRecords(local: Records, server: Records, pending: readonly string[]): Records {
  const next: Records = { ...server };
  for (const key of pending) {
    const mine = local[key];
    if (mine && (!server[key] || Date.parse(mine.at) >= Date.parse(server[key].at))) next[key] = mine;
  }
  return next;
}
