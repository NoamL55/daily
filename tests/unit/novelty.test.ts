import { describe, expect, it } from "vitest";
import { findRepeat, subjectsOf, urlKey } from "@/lib/novelty";
import { BriefingSchema } from "@/lib/schema/briefing";
import { article, minimalBriefing } from "./_helpers";

const b = (date: string, ...world: unknown[]) => BriefingSchema.parse(minimalBriefing(date, { news: { world } }));
const one = (title: string, url: string, id = "x") => b("2026-12-22", article(id, { title, sources: [{ name: "S", url }] })).news.world[0];
const past = subjectsOf("2026-12-21", b("2026-12-21", article("vieux", { title: "Le modèle Aurore 5.6 arrive chez les développeurs français", sources: [{ name: "S", url: "https://www.exemple.fr/aurore?utm_source=x" }] })));
const why = (title: string, url: string, id?: string) => findRepeat(one(title, url, id), "Monde", past)?.why ?? null;

describe("reconnaître un sujet déjà présenté", () => {
  it("par identifiant, titre, source ou proximité", () => {
    expect(why("Autre chose totalement différente", "https://a.fr/1", "vieux")).toBe("identifiant");
    expect(why("Le modèle AURORE 5.6 arrive chez les développeurs français !", "https://a.fr/1")).toBe("titre");
    expect(why("Aurore 5.6 : le modèle en détail", "https://exemple.fr/aurore/")).toBe("source");
    expect(why("Modèle Aurore 5.6 : développeurs français servis, il arrive", "https://a.fr/1")).toBe("sujet proche");
  });
  it("ne confond pas deux versions, ni deux sujets de la même page d'accueil", () => {
    expect(why("Le modèle Aurore 5.7 arrive chez les développeurs français", "https://a.fr/1")).toBeNull();
    expect(why("Une grève dans les transports lyonnais", "https://exemple.fr/")).toBeNull();
    expect(why("Une grève dans les transports lyonnais", "https://exemple.fr/aurore")).toBeNull();
  });
  it("compare les adresses sans suivi", () => {
    expect(urlKey("https://www.exemple.fr/a/?utm_campaign=1#x")).toBe("exemple.fr/a");
    expect(urlKey("https://exemple.fr/")).toBeNull();
  });
});
