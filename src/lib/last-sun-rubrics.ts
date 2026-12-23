import type { Article, ImageRef } from "./schema/briefing";
import type { Innovation } from "./schema/innovation";

/**
 * Rubriques du Dernier Soleil, reprises de la liste de sujets de veille du propriétaire (guide, § 18.8).
 * Une fiche appartient à une seule rubrique ; rien n'est écrit dans la base, le classement est calculé.
 */
export const RUBRICS = [
  { key: "moteurs", label: "Moteurs de jeu", hint: "Unreal Engine, Unity, Godot", words: ["moteur", "moteur de jeu", "game engine"] },
  { key: "rendu", label: "Rendu graphique", hint: "Géométrie, matériaux, effets", words: ["rendu", "shader", "particules", "nanite"] },
  { key: "eclairage", label: "Éclairage", hint: "Lumière globale, ray tracing", words: ["eclairage", "lumiere", "illumination", "ray tracing", "path tracing", "lumen"] },
  { key: "optimisation", label: "Optimisation GPU", hint: "Performances, agrandissement", words: ["optimisation", "optimisation gpu", "optimisation des performances", "upscaling", "performance"] },
  { key: "interpolation", label: "Interpolation d'images", hint: "Génération d'images intermédiaires", words: ["interpolation", "interpolation d images", "frame generation"] },
  { key: "gameplay", label: "Combat et gameplay", hint: "Combat, caméra, niveaux", words: ["gameplay", "combat", "collisions", "level design"] },
  { key: "ennemis", label: "IA des ennemis", hint: "Comportements, boss, déplacements", words: ["ia des ennemis", "ennemi", "boss", "pathfinding", "intelligence artificielle"] },
  { key: "animation", label: "Animation", hint: "Motion matching, capture", words: ["animation", "personnage", "motion matching", "motion capture", "retargeting", "inverse kinematics"] },
  { key: "visages", label: "Visages et synchronisation labiale", hint: "Animation faciale, lèvres", words: ["visage", "animation faciale", "faciale", "synchronisation labiale", "lip sync"] },
  { key: "coherence", label: "Cohérence visuelle des personnages", hint: "Même personnage d'une image à l'autre", words: ["coherence", "coherence visuelle"] },
  { key: "cinematiques", label: "Cinématiques", hint: "Mise en scène, caméras", words: ["cinematique", "mise en scene"] },
  { key: "narration", label: "Narration interactive", hint: "Dialogues, choix, embranchements", words: ["narration", "dialogue"] },
  { key: "voix", label: "Voix françaises expressives", hint: "Synthèse et doublage", words: ["voix", "synthese vocale", "doublage"] },
  { key: "audio", label: "Musiques adaptatives et son", hint: "Musique adaptative, son spatial", words: ["audio", "musique", "musiques adaptatives", "sonore", "son spatial", "orchestration"] },
  { key: "images", label: "Génération d'images et de vidéos", hint: "Concepts, plans d'ambiance", words: ["generation d images", "generation de videos", "generation d images et de videos", "generation video"] },
  { key: "assets", label: "Création et génération d'assets", hint: "Modèles 3D, textures, photogrammétrie", words: ["asset", "generation d assets", "modelisation", "texture", "photogrammetrie"] },
  { key: "outils", label: "Outils de développement", hint: "Chaîne de production, tests", words: ["outil", "outils de developpement", "outils", "production", "pipeline"] },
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

/** Domaines de veille de DARS : la catégorie d'une fiche reprend l'un de ces libellés. */
export const DARS_CATEGORIES = [
  "Modèles IA locaux", "Quantification", "Inférence GPU", "Mémoire et RAG", "Agents IA", "Synthèse vocale", "Reconnaissance vocale",
  "Interfaces conversationnelles", "Multimodalité", "Optimisation des performances", "Sécurité et confidentialité", "Projets open source récents",
] as const;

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
