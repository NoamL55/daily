import { describe, expect, it } from "vitest";
import { licenseUrl, mediaKeyOf, wikimediaSrcSet } from "@/lib/media/keys";
import { extractSubjects } from "@/lib/media/subjects";
import { dayPhase, weatherScene } from "@/lib/media/contextual";

const exact = (input: Parameters<typeof extractSubjects>[0]) => extractSubjects(input).exact.map((s) => s.query);
const themes = (input: Parameters<typeof extractSubjects>[0]) => extractSubjects(input).thematic.map((s) => s.query);

describe("extraction des sujets", () => {
  it("Dembélé blessé : le nom de famille est complété par le résumé → photo du joueur", () => {
    const r = extractSubjects({ title: "Dembélé blessé à la cuisse, forfait contre Lens", summary: "Ousmane Dembélé a ressenti une gêne à l'entraînement.", section: "psg" });
    expect(r.exact[0]).toMatchObject({ query: "Ousmane Dembélé", kind: "person", exact: true });
    expect(r.exact.map((s) => s.query)).toContain("Lens");
    expect(r.thematic.map((s) => s.query)).toEqual(["Kinésithérapie", "Parc des Princes"]);
  });

  it("Dembélé seul, complété par l'effectif connu de l'édition", () => {
    const r = extractSubjects({ title: "Dembélé incertain pour samedi", section: "psg", known: [{ name: "Ousmane Dembélé", kind: "person" }] });
    expect(r.exact[0]).toMatchObject({ query: "Ousmane Dembélé", kind: "person" });
  });

  it("transfert PSG : le joueur d'abord, puis le club ; thème mercato", () => {
    const input = { title: "Transfert : le PSG proche d'un accord pour João Neves", section: "psg" };
    expect(exact(input)).toEqual(["João Neves", "Paris Saint-Germain Football Club"]);
    expect(extractSubjects(input).exact[0].kind).toBe("person");
    expect(themes(input)[0]).toBe("Transfert (football)");
  });

  it("OpenAI : l'entreprise, et le thème IA via la catégorie", () => {
    const input = { title: "OpenAI présente un nouveau modèle", category: "IA", section: "tech" };
    expect(exact(input)[0]).toBe("OpenAI");
    expect(themes(input)).toContain("Intelligence artificielle");
  });

  it("AMD : l'entreprise puis le produit cité", () => {
    expect(exact({ title: "AMD dévoile ses nouveaux Ryzen pour portables", section: "tech" })).toEqual(["Advanced Micro Devices", "AMD Ryzen"]);
  });

  it("GTA VI / GTA 6 → Grand Theft Auto VI, puis l'éditeur ; rubrique jeux → Jeu vidéo", () => {
    expect(exact({ title: "GTA VI : Rockstar confirme la date de sortie", section: "jeux" })).toEqual(["Grand Theft Auto VI", "Rockstar Games"]);
    expect(exact({ title: "Une commune bretonne apparaît dans GTA 6", section: "jeux" })[0]).toBe("Grand Theft Auto VI");
    expect(themes({ title: "GTA VI : Rockstar confirme la date de sortie", section: "jeux" })).toEqual(["Jeu vidéo", "Manette de jeu"]);
  });

  it("cyberattaque : aucun nom propre inventé, illustration thématique", () => {
    const r = extractSubjects({ title: "Cyberattaque massive contre un hôpital francilien", section: "france" });
    expect(r.exact).toEqual([]);
    expect(r.thematic.map((s) => s.query)).toEqual(["Sécurité informatique", "Hôpital"]);
    expect(r.thematic.every((s) => !s.exact && s.en)).toBe(true);
  });

  it("Unreal Engine (avec numéro de version)", () => {
    expect(exact({ title: "Unreal Engine 5.7 améliore Nanite", section: "gamedev" })[0]).toBe("Unreal Engine");
    expect(themes({ title: "Unreal Engine 5.7 améliore Nanite", section: "gamedev" })).toContain("Développement de jeux vidéo");
  });

  it("Paris : le lieu", () => {
    const r = extractSubjects({ title: "Paris : la Seine en crue, les quais fermés", section: "paris" });
    expect(r.exact.map((s) => s.query)).toEqual(["Paris", "Seine"]);
  });

  it("le résumé ne fournit jamais de sujet à lui seul (confidentialité)", () => {
    const r = extractSubjects({ title: "Grève dans les transports", summary: "Le témoignage de Jean Dupont, voisin à Marseille.", section: "france" });
    const all = [...r.exact, ...r.thematic].map((s) => s.query).join(" ");
    expect(all).not.toMatch(/Dupont|Marseille/);
  });

  it("champs explicites en priorité", () => {
    const r = extractSubjects({ title: "Le club annonce une prolongation", section: "psg", explicit: [{ name: "Vitinha", kind: "person" }] });
    expect(r.exact[0]).toMatchObject({ query: "Vitinha", kind: "person", from: "explicit" });
  });
});

describe("utilitaires d'image", () => {
  it("clé indépendante de la taille de la vignette", () => {
    const a = mediaKeyOf("https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/Tour_Eiffel_Wikimedia_Commons.jpg/1280px-Tour_Eiffel_Wikimedia_Commons.jpg");
    const b = mediaKeyOf("https://upload.wikimedia.org/wikipedia/commons/a/a8/Tour_Eiffel_Wikimedia_Commons.jpg");
    expect(a).toBe("commons:Tour Eiffel Wikimedia Commons.jpg");
    expect(b).toBe(a);
  });

  it("srcset aux largeurs standard Wikimedia, jamais au-delà de la largeur fournie", () => {
    const r = wikimediaSrcSet("https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/X.jpg/1280px-X.jpg?utm_source=x");
    expect(r?.src).toBe("https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/X.jpg/1280px-X.jpg");
    expect(r?.srcSet).toBe(["330", "500", "960", "1280"].map((w) => `https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/X.jpg/${w}px-X.jpg ${w}w`).join(", "));
    expect(r?.srcSet).not.toContain("640px");
    expect(wikimediaSrcSet("https://example.com/photo.jpg")).toBeNull();
  });

  it("lien vers la licence", () => {
    expect(licenseUrl("CC BY-SA 4.0")).toBe("https://creativecommons.org/licenses/by-sa/4.0/deed.fr");
    expect(licenseUrl("Public domain")).toContain("publicdomain");
    expect(licenseUrl("Tous droits réservés")).toBeNull();
  });
});

describe("ambiance météo contextuelle", () => {
  const base = { today: { sunrise: "2026-12-21T08:42", sunset: "2026-12-21T16:56" } };
  it("jour, aube, crépuscule, nuit selon l'heure de Paris", () => {
    expect(dayPhase({ ...base, current: { condition: "clear", isDay: true } }, new Date("2026-12-21T12:00:00+01:00"))).toBe("day");
    expect(dayPhase({ ...base, current: { condition: "clear", isDay: true } }, new Date("2026-12-21T08:30:00+01:00"))).toBe("dawn");
    expect(dayPhase({ ...base, current: { condition: "clear", isDay: true } }, new Date("2026-12-21T16:40:00+01:00"))).toBe("dusk");
    expect(dayPhase({ ...base, current: { condition: "clear", isDay: false } }, new Date("2026-12-21T22:00:00+01:00"))).toBe("night");
  });
  it("scène selon la condition", () => {
    const s = weatherScene({ ...base, current: { condition: "rain", isDay: false } }, new Date("2026-12-21T22:00:00+01:00"));
    expect(s).toMatchObject({ key: "rain-night", ink: "light", illustration: { wikipedia: "fr:Pluie" } });
    expect(weatherScene({ ...base, current: { condition: "clear", isDay: true } }, new Date("2026-12-21T16:50:00+01:00")).illustration.wikipedia).toBe("fr:Coucher de soleil");
    expect(weatherScene({ current: { condition: "clear", isDay: false } }).phase).toBe("night");
  });
});
