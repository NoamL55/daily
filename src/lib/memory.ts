import { z } from "zod";

/**
 * Mémoire personnelle : ce que ChatGPT doit savoir du propriétaire pour écrire son journal.
 * Module pur, commun au navigateur et au serveur. Les textes restent en base privée, jamais dans le code.
 */
export const MEMORY_CATEGORIES = {
  interets: "Centres d'intérêt",
  eviter: "Sujets à éviter",
  redaction: "Style et préférences de lecture",
  objectifs: "Objectifs",
  projets: "Projets en cours",
  technologies: "Technologies préférées",
  contraintes: "Contraintes techniques",
  sport: "Sport",
  deplacements: "Déplacements",
  habitudes: "Habitudes",
  avis: "Avis sur des articles",
} as const;
export type MemoryCategory = keyof typeof MEMORY_CATEGORIES;
export const MEMORY_CATEGORY_KEYS = Object.keys(MEMORY_CATEGORIES) as [MemoryCategory, ...MemoryCategory[]];

/** Confirmé par le propriétaire, déduit et en attente de son accord, ou dépassé. */
export const MEMORY_STATUS = { confirme: "Confirmé", "a-confirmer": "À confirmer", perime: "Dépassé" } as const;
export type MemoryStatus = keyof typeof MEMORY_STATUS;

export const MEMORY_TEXT_MAX = 400;
export const MemoryEntrySchema = z.object({
  category: z.enum(MEMORY_CATEGORY_KEYS),
  text: z.string().trim().min(2).max(MEMORY_TEXT_MAX),
  status: z.enum(["confirme", "a-confirmer", "perime"]),
  /** Qui l'a écrit : le propriétaire, ChatGPT, ou le fichier privé de départ. */
  source: z.enum(["moi", "chatgpt", "depart"]),
  /** Pourquoi ChatGPT le propose. */
  reason: z.string().trim().max(300).optional(),
});
export type MemoryEntry = z.infer<typeof MemoryEntrySchema>;
export type Memory = Record<string, MemoryEntry>;

/** Même idée, même clé : une proposition déjà refusée ou déjà connue ne revient pas. */
export function memoryKey(category: MemoryCategory, text: string): string {
  const plain = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  // FNV-1a sur deux graines : assez pour des centaines d'entrées, et identique dans le navigateur et sur le serveur.
  const hash = (seed: number) => {
    let h = seed;
    for (let i = 0; i < plain.length; i++) h = Math.imul(h ^ plain.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  };
  return `${category}-${hash(2166136261)}${hash(84696351)}`;
}

/** Fichier de départ, puis ce qui est enregistré dans DAILY. Une valeur nulle est une information supprimée : elle ne revient pas. */
export function mergeMemory(start: Memory, saved: Record<string, unknown>): Memory {
  const all: Record<string, unknown> = { ...start, ...saved };
  return Object.fromEntries(Object.entries(all).flatMap(([key, value]) => {
    const r = MemoryEntrySchema.safeParse(value);
    return r.success ? [[key, r.data]] : [];
  }));
}

/** Lit data/profile/depart.json : `{ "entrees": [{ "category", "text" }] }`. Seul le propriétaire en est la source. */
export function parseMemoryStart(raw: string | null): Memory {
  try {
    const list = (JSON.parse(raw ?? "{}") as { entrees?: unknown[] }).entrees;
    return Object.fromEntries((Array.isArray(list) ? list : []).flatMap((e) => {
      const r = MemoryEntrySchema.safeParse({ status: "confirme", ...(e as object), source: "depart" });
      return r.success ? [[memoryKey(r.data.category, r.data.text), r.data]] : [];
    }));
  } catch {
    return {};
  }
}

const AVIS_MAX = 40;
/** Textes par catégorie pour un statut donné. Les avis, nombreux, sont limités aux derniers. */
export function byCategory(memory: Memory, status: MemoryStatus): Partial<Record<MemoryCategory, string[]>> {
  const out: Partial<Record<MemoryCategory, string[]>> = {};
  for (const category of MEMORY_CATEGORY_KEYS) {
    const list = Object.values(memory).filter((e) => e.category === category && e.status === status).map((e) => e.text);
    if (list.length) out[category] = category === "avis" ? list.slice(-AVIS_MAX) : list;
  }
  return out;
}

export const COMPACT_MAX = 6000;
/** Version courte à coller dans les instructions d'une tâche ChatGPT, quand elle ne peut pas lire la mémoire elle-même. */
export function compactMemory(memory: Memory, extras: string[] = []): string {
  const confirmed = byCategory(memory, "confirme");
  const lines = MEMORY_CATEGORY_KEYS.flatMap((c) => (confirmed[c] ? [`${MEMORY_CATEGORIES[c]} : ${confirmed[c]!.join(" ; ")}`] : []));
  const text = ["PROFIL CONFIRMÉ PAR MOI (n'en déduis rien de plus) :", ...lines.map((l) => `- ${l}`), ...extras.map((l) => `- ${l}`)].join("\n");
  return text.length > COMPACT_MAX ? `${text.slice(0, text.lastIndexOf("\n", COMPACT_MAX - 40))}\n- (suite dans DAILY, page Ma mémoire)` : text;
}

/** Avis donné depuis un article. */
export const opinionText = (more: boolean, title: string, section: string) => `${more ? "Plus" : "Moins"} de sujets comme « ${title.slice(0, 280)} » (${section.slice(0, 60)})`;
