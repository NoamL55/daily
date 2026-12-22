import type { Article, ImageRef } from "./schema/briefing";
import type { Innovation } from "./schema/innovation";

/**
 * Rubriques du Dernier Soleil, reprises de la liste de sujets de veille du propriétaire (guide, § 18.8).
 * Une fiche appartient à une seule rubrique ; rien n'est écrit dans la base, le classement est calculé.
 */
export const RUBRICS = [
  { key: "moteurs", label: "Moteurs", hint: "Unreal Engine, Unity, Godot", words: ["moteur", "moteur de jeu", "game engine"] },
  { key: "rendu", label: "Rendu et éclairage", hint: "Lumen, Nanite, ray tracing, FSR", words: ["rendu", "eclairage", "lumiere", "shader", "ray tracing", "path tracing", "particules", "upscaling", "optimisation des performances"] },
  { key: "gameplay", label: "Gameplay et IA", hint: "Combat, ennemis, boss, caméra", words: ["gameplay", "combat", "ennemi", "boss", "pathfinding", "intelligence artificielle", "ia des ennemis", "collisions", "level design"] },
  { key: "animation", label: "Animation et personnages", hint: "Motion matching, capture, visages", words: ["animation", "personnage", "motion matching", "motion capture", "retargeting", "synchronisation labiale", "inverse kinematics"] },
  { key: "narration", label: "Cinématiques et narration", hint: "Mise en scène, dialogues", words: ["cinematique", "narration", "dialogue", "mise en scene"] },
  { key: "audio", label: "Musique et audio", hint: "Musique adaptative, son spatial", words: ["audio", "musique", "sonore", "son spatial", "orchestration"] },
  { key: "assets", label: "Création d'assets", hint: "Blender, textures, photogrammétrie", words: ["asset", "modelisation", "texture", "photogrammetrie", "production", "outils", "pipeline"] },
] as const;

export type RubricKey = (typeof RUBRICS)[number]["key"] | "autres";
export type Rubric = { key: RubricKey; label: string; hint: string; items: Innovation[] };

const plain = (text: string) => ` ${text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** Mot entier, pluriel compris : « son » ne reconnaît pas « personnage ». */
const has = (text: string, word: string) => text.includes(` ${word} `) || text.includes(` ${word}s `);

/** Rubrique d'une fiche : sa catégorie d'abord, ses étiquettes ensuite. Sans correspondance : « Autres », jamais devinée. */
export function rubricOf(item: Pick<Innovation, "category" | "tags">): RubricKey {
  for (const text of [plain(item.category), ...(item.tags ?? []).map(plain)]) {
    // Libellé exact de la rubrique, puis premier mot reconnu dans l'ordre du texte.
    const exact = RUBRICS.find((r) => plain(r.label) === text);
    if (exact) return exact.key;
    const found = RUBRICS.flatMap((r) => r.words.filter((w) => has(text, w)).map((w) => ({ key: r.key, at: text.indexOf(` ${w}`), size: w.length }))).sort((a, b) => a.at - b.at || b.size - a.size)[0];
    if (found) return found.key;
  }
  return "autres";
}

/** Toutes les rubriques, même vides ; « Autres » seulement si une fiche s'y trouve. */
export function byRubric(items: Innovation[]): Rubric[] {
  const all: Rubric[] = [...RUBRICS.map(({ key, label, hint }) => ({ key, label, hint, items: [] as Innovation[] })), { key: "autres", label: "Autres", hint: "Fiches sans rubrique reconnue", items: [] }];
  for (const item of items) all.find((r) => r.key === rubricOf(item))!.items.push(item);
  return all.filter((r) => r.key !== "autres" || r.items.length);
}

export const isRubric = (value: unknown): value is RubricKey => value === "autres" || RUBRICS.some((r) => r.key === value);

/** Images de la galerie : fiches (non écartées), puis articles de développement de jeu. Une même image n'apparaît qu'une fois. */
export function inspirations(items: Innovation[], articles: Article[], limit = 24): ImageRef[] {
  const seen = new Set<string>();
  const from = (images: Array<ImageRef | undefined>, title: string) =>
    images.filter((i): i is ImageRef => Boolean(i?.url) && i?.kind !== "logo").map((i) => ({ ...i, caption: i.caption ? `${title} : ${i.caption}` : title }));
  return [...items.filter((i) => i.status !== "rejected").flatMap((i) => from(i.images ?? [], i.name)), ...articles.flatMap((a) => from([a.cover, ...(a.gallery ?? [])], a.title))]
    .filter((i) => !seen.has(i.url) && seen.add(i.url))
    .slice(0, limit);
}
