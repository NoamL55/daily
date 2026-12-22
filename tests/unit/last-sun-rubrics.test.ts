import { describe, expect, it } from "vitest";
import { RUBRICS, byRubric, inspirations, isRubric, rubricOf } from "@/lib/last-sun-rubrics";
import type { Article } from "@/lib/schema/briefing";
import type { Innovation } from "@/lib/schema/innovation";

const item = (id: string, category: string, over: Partial<Innovation> = {}) => ({ id, name: `Fiche ${id}`, category, status: "to-study", ...over }) as Innovation;
const image = (n: number, over = {}) => ({ url: `https://example.com/${n}.jpg`, alt: `Image ${n}`, ...over });

describe("rubriques du Dernier Soleil", () => {
  it("chaque libellé de rubrique se range dans sa propre rubrique", () => {
    for (const r of RUBRICS) expect(rubricOf(item("a", r.label)), r.label).toBe(r.key);
  });

  it("reconnaît les catégories usuelles, accents et pluriels compris", () => {
    expect(rubricOf(item("a", "Rendu graphique"))).toBe("rendu");
    expect(rubricOf(item("a", "Moteurs de jeu"))).toBe("moteurs");
    expect(rubricOf(item("a", "Animation faciale"))).toBe("animation");
    expect(rubricOf(item("a", "Dialogues interactifs"))).toBe("narration");
    expect(rubricOf(item("a", "Audio"))).toBe("audio");
    expect(rubricOf(item("a", "Outils"))).toBe("assets");
    expect(rubricOf(item("a", "Intelligence artificielle"))).toBe("gameplay");
  });

  it("la catégorie passe avant les étiquettes ; sans correspondance, « Autres » et rien de deviné", () => {
    expect(rubricOf(item("a", "Audio", { tags: ["Blender", "textures"] }))).toBe("audio");
    expect(rubricOf(item("a", "Divers", { tags: ["photogrammétrie"] }))).toBe("assets");
    expect(rubricOf(item("a", "Personnalisation"))).toBe("autres");
    expect(byRubric([item("a", "Audio")]).map((r) => r.key)).toEqual(RUBRICS.map((r) => r.key));
    expect(byRubric([item("a", "Inconnu")]).at(-1)).toMatchObject({ key: "autres", items: [{ id: "a" }] });
    expect(isRubric("audio")).toBe(true);
    expect(isRubric(["audio"])).toBe(false);
  });

  it("aucune fiche n'est perdue ni comptée deux fois", () => {
    const items = ["Audio", "Outils d'animation", "X", "Rendu", "Moteurs"].map((c, i) => item(String(i), c));
    expect(byRubric(items).flatMap((r) => r.items).map((i) => i.id).sort()).toEqual(["0", "1", "2", "3", "4"]);
  });
});

describe("galerie d'inspirations", () => {
  it("fiches puis articles, sans doublon, sans logo ni fiche écartée, crédits gardés", () => {
    const items = [item("a", "Audio", { images: [image(1, { credit: "Autrice", license: "CC BY 4.0", caption: "Studio" }), image(2, { kind: "logo" })] }), item("b", "Rendu", { status: "rejected", images: [image(3)] })];
    const articles = [{ title: "Article", cover: image(1), gallery: [image(4)] }] as unknown as Article[];
    expect(inspirations(items, articles)).toEqual([image(1, { credit: "Autrice", license: "CC BY 4.0", caption: "Fiche a : Studio" }), image(4, { caption: "Article" })]);
    expect(inspirations(items, articles, 1)).toHaveLength(1);
    expect(inspirations([], [])).toEqual([]);
  });
});
