import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ArticleSchema, BlockSchema, BriefingSchema, ChartSchema, VideoSchema, articleContentBlocks } from "@/lib/schema/briefing";
import { checkBriefing, checkBriefingContent, licenseRequiresCredit, pastEditionOf, qualityReport, type CheckIssue, type CheckOptions } from "@/lib/quality";
import { validateBriefing } from "@/lib/schema/validate";
import { buildSchemas, serialize } from "../../scripts/build-schema";
import { DATE, NOW, article, loadExample, minimalBriefing, useTempData, writeBriefingFile, writeUpdateFile } from "./_helpers";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { POST as validateRoute } from "@/app/api/v1/validate/route";
import { loadBriefing } from "@/lib/briefings";
import { droppedSections, publishBriefing, publishUpdate } from "@/lib/publish";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const GUIDE_EXAMPLE = path.join(process.cwd(), "docs", "CHATGPT-BRIEFING-EXAMPLE.json");
const loadGuideExample = (): Json => JSON.parse(readFileSync(GUIDE_EXAMPLE, "utf8"));
const AFTER = new Date("2027-02-01T00:00:00Z");

function issues(input: unknown, options: CheckOptions = {}): CheckIssue[] {
  const r = checkBriefing(input, { now: AFTER, ...options });
  return [...r.errors, ...r.warnings, ...r.infos];
}
const codes = (list: CheckIssue[], level?: CheckIssue["level"]) => list.filter((i) => !level || i.level === level).map((i) => i.code);
const omit = (o: object, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const src = { name: "Source de démonstration", url: "https://www.example.org/demo" };

/* ---------- Compatibilité ascendante ---------- */

describe("anciens briefings toujours valides", () => {
  it("examples/briefing.example.json reste valide et sans erreur éditoriale", () => {
    const r = checkBriefing(loadExample(), { now: AFTER, fileDate: DATE });
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it("un briefing minimal (4 champs) reste valide", () => {
    expect(checkBriefing(minimalBriefing(), { now: AFTER }).ok).toBe(true);
  });

  it("un briefing 0.9 (technology en tableau) est migré puis validé", () => {
    const old = minimalBriefing(DATE, { schemaVersion: "0.9", technology: [article("ancien-format")] });
    const r = checkBriefing(old, { now: AFTER });
    expect(r.ok).toBe(true);
    expect(r.briefing?.technology.articles[0].id).toBe("ancien-format");
  });

  it("un ancien article n'acquiert aucun des nouveaux champs et garde exactement ses blocs", () => {
    const old = { ...article("a"), blocks: [{ type: "text", text: "Paragraphe." }] };
    const parsed = ArticleSchema.parse(old);
    for (const key of ["reliability", "body", "sections", "entities", "links", "actions"]) expect(parsed).not.toHaveProperty(key);
    expect(articleContentBlocks(parsed)).toEqual(parsed.blocks);
  });

  it("un ancien graphique (data en lignes) est lu à l'identique", () => {
    const chart = { id: "c", type: "bar", title: "T", data: [{ label: "A", value: 1 }], source: src, asOf: "2026-12-21" };
    expect(ChartSchema.parse(chart)).toEqual(chart);
  });

  it("les anciens blocs table et video (provider) restent acceptés", () => {
    expect(BlockSchema.safeParse({ type: "table", columns: ["A"], rows: [[1]] }).success).toBe(true);
    expect(BlockSchema.safeParse({ type: "video", url: "https://www.youtube.com/watch?v=x", title: "T", provider: "YouTube" }).success).toBe(true);
  });
});

/* ---------- Nouveaux champs ---------- */

describe("nouveaux champs du schéma", () => {
  it("docs/CHATGPT-BRIEFING-EXAMPLE.json passe la validation complète sans erreur ni avertissement", () => {
    const r = checkBriefing(loadGuideExample(), { now: AFTER, fileDate: "2027-01-08" });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.briefing?.demo).toBe(true);
  });

  it("graphique en points {x, y} : data est calculé, dans l'ordre, avec null pour une valeur manquante", () => {
    const chart = ChartSchema.parse({
      id: "p",
      type: "line",
      title: "Points",
      period: "saison 2026-2027",
      xKey: "mois",
      series: [
        { key: "a", label: "A", points: [{ x: "oct.", y: 1 }, { x: "nov.", y: 2 }] },
        { key: "b", label: "B", points: [{ x: "nov.", y: null }, { x: "déc.", y: 5 }] },
      ],
      source: src,
      asOf: "2026-12-21",
      verifiedAt: "2026-12-21T08:00:00+01:00",
    });
    expect(chart.data).toEqual([{ mois: "oct.", a: 1 }, { mois: "nov.", a: 2, b: null }, { mois: "déc.", b: 5 }]);
    expect(chart.period).toBe("saison 2026-2027");
    // Idempotent : revalider la sortie donne la même chose (fusion des actualisations).
    expect(ChartSchema.parse(chart)).toEqual(chart);
  });

  it("graphique : les points font foi sur des lignes data périmées", () => {
    const chart = ChartSchema.parse({ id: "p", type: "bar", title: "T", series: [{ key: "value", label: "V", points: [{ x: "A", y: 3 }] }], data: [{ label: "vieux", value: 9 }], source: src, asOf: "x" });
    expect(chart.data).toEqual([{ label: "A", value: 3 }]);
  });

  it("vidéo : plateforme et durée ; durée mal formée refusée", () => {
    expect(VideoSchema.safeParse({ url: "https://www.youtube.com/watch?v=x", title: "T", platform: "youtube", duration: "1:02:45", official: true }).success).toBe(true);
    expect(VideoSchema.safeParse({ url: "https://www.youtube.com/watch?v=x", title: "T", duration: "PT3M12S" }).success).toBe(true);
    expect(VideoSchema.safeParse({ url: "https://www.youtube.com/watch?v=x", title: "T", duration: "trois minutes" }).success).toBe(false);
    expect(VideoSchema.safeParse({ url: "https://www.youtube.com/watch?v=x", title: "T", duration: "PT" }).success).toBe(false);
    expect(VideoSchema.safeParse({ url: "https://www.youtube.com/watch?v=x", title: "T", platform: "tiktok-pirate" }).success).toBe(false);
  });

  it("fiabilité : six valeurs acceptées, toute autre refusée", () => {
    for (const reliability of ["official", "confirmed", "reliable-journalist", "analysis", "rumor", "unconfirmed"]) expect(ArticleSchema.safeParse(article("a", { reliability })).success).toBe(true);
    expect(ArticleSchema.safeParse(article("a", { reliability: "sure" })).success).toBe(false);
    expect(ArticleSchema.safeParse(article("a", { sources: [{ ...src, reliability: "analysis" }] })).success).toBe(true);
  });

  it("article détaillé : body puis blocs puis sections avec intertitre", () => {
    const a = ArticleSchema.parse(article("a", { body: "Intro.", blocks: [{ type: "text", text: "Bloc." }], sections: [{ title: "Partie 1", text: "Texte 1." }, { title: "Partie 2", blocks: [{ type: "list", items: ["x"] }] }] }));
    expect(articleContentBlocks(a)).toEqual([
      { type: "text", text: "Intro." },
      { type: "text", text: "Bloc." },
      { type: "text", text: "**Partie 1**\n\nTexte 1." },
      { type: "text", text: "**Partie 2**" },
      { type: "list", items: ["x"] },
    ]);
  });

  it("entités, liens, actions : formes valides et refus des valeurs dangereuses ou mal formées", () => {
    const ok = article("a", {
      entities: [{ name: "Parc des Princes", type: "place", wikipedia: "fr:Parc des Princes", wikidata: "Q12345" }],
      links: [{ label: "Site officiel", url: "https://www.example.org/", kind: "official" }],
      actions: [{ label: "Voir le planning", href: "/planning", kind: "open" }, { label: "Lire", href: "https://www.example.org/a" }],
    });
    const parsed = ArticleSchema.parse(ok);
    expect(parsed.actions?.[1].kind).toBe("other");
    expect(ArticleSchema.safeParse(article("a", { entities: [{ name: "X", type: "alien" }] })).success).toBe(false);
    expect(ArticleSchema.safeParse(article("a", { entities: [{ name: "X", type: "person", wikidata: "12" }] })).success).toBe(false);
    expect(ArticleSchema.safeParse(article("a", { links: [{ label: "L", url: "http://www.example.org/" }] })).success).toBe(false);
    expect(ArticleSchema.safeParse(article("a", { actions: [{ label: "L", href: "javascript:alert(1)" }] })).success).toBe(false);
    expect(ArticleSchema.safeParse(article("a", { actions: [{ label: "L", href: "//evil.example" }] })).success).toBe(false);
  });

  it("actions du jour à la racine, tableau titré et stat datée", () => {
    const b = BriefingSchema.parse(minimalBriefing(DATE, { actions: [{ id: "x", label: "Partir 10 min plus tôt", kind: "reminder", due: "08:45" }] }));
    expect(b.actions?.[0].label).toBe("Partir 10 min plus tôt");
    expect(BlockSchema.safeParse({ type: "table", id: "t", title: "Titre", columns: ["A"], rows: [[1]], asOf: "2026-12-21", verifiedAt: "2026-12-21T08:00:00+01:00" }).success).toBe(true);
    expect(BlockSchema.safeParse({ type: "stat", label: "Buts", value: "12", period: "saison", verifiedAt: "2026-12-21T08:00:00+01:00" }).success).toBe(true);
  });

  it("anecdote et blague existent déjà (id obligatoire) : pas de champ en double", () => {
    expect(BriefingSchema.shape).toHaveProperty("anecdote");
    expect(BriefingSchema.shape).toHaveProperty("joke");
    expect(BriefingSchema.shape).not.toHaveProperty("techFact");
    expect(validateBriefing(minimalBriefing(DATE, { joke: { text: "sans id" } })).ok).toBe(false);
  });

  it("JSON Schema : nouveaux champs présents et copie docs/CHATGPT-BRIEFING-SCHEMA.json à jour", () => {
    const { briefing } = buildSchemas();
    const text = serialize(briefing);
    for (const field of ['"reliability"', '"points"', '"period"', '"verifiedAt"', '"entities"', '"sections"', '"actions"', '"platform"', '"duration"']) expect(text).toContain(field);
    expect(readFileSync(path.join(process.cwd(), "docs", "CHATGPT-BRIEFING-SCHEMA.json"), "utf8")).toBe(text);
  });
});

/* ---------- Règles du validateur ---------- */

describe("validateur avant publication", () => {
  it("schéma non respecté : erreur bloquante de code schema", () => {
    const r = checkBriefing(minimalBriefing(DATE, { date: "x" }));
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatchObject({ level: "error", code: "schema", path: "date" });
  });

  it("date de l'édition différente du nom du fichier", () => {
    expect(codes(issues(minimalBriefing(), { fileDate: "2026-12-20" }), "error")).toContain("file-date");
    expect(codes(issues(minimalBriefing(), { fileDate: DATE }), "error")).not.toContain("file-date");
  });

  it("vérification datée dans le futur (avec une tolérance d'horloge)", () => {
    const now = new Date("2026-12-21T09:00:00+01:00");
    const b = minimalBriefing(DATE, { freshness: { news: "2026-12-21T10:00:00+01:00" }, news: { world: [article("a", { checkedAt: "2026-12-21T09:03:00+01:00" })] } });
    const list = issues(b, { now });
    expect(list.filter((i) => i.code === "future-date" && i.level === "error").map((i) => i.path)).toEqual(["freshness.news"]);
    const source = minimalBriefing(DATE, { news: { world: [article("a", { sources: [{ ...src, checkedAt: "2026-12-22T08:00:00+01:00" }] })] } });
    expect(issues(source, { now }).find((i) => i.code === "future-date")?.path).toBe("news.world[0].sources[0].checkedAt");
  });

  it("heure de fin avant le début dans le planning", () => {
    const b = minimalBriefing(DATE, { schedule: [{ id: "e", start: "14:00", end: "12:00", title: "Cours", category: "school", status: "confirmed" }] });
    expect(codes(issues(b), "error")).toContain("schedule-time");
    const ok = minimalBriefing(DATE, { schedule: [{ id: "e", start: "10:00", end: "12:00", title: "Cours", category: "school", status: "confirmed" }] });
    expect(codes(issues(ok))).not.toContain("schedule-time");
  });

  const match = (overrides: Json) => ({ id: "m", competition: "Ligue 1", kickoff: "2026-12-20T21:00:00+01:00", home: { name: "Paris" }, away: { name: "Lyon" }, status: "finished", score: { home: 2, away: 1 }, source: src, ...overrides });
  it("matchs : statut incohérent avec le score ou la date", () => {
    const at = (m: Json) => issues(minimalBriefing(DATE, { psg: { matches: [match(m)] } }));
    expect(codes(at({ score: undefined }), "error")).toContain("match-status"); // terminé sans score
    expect(codes(at({ kickoff: "2026-12-22T21:00:00+01:00" }), "error")).toContain("match-status"); // terminé mais pas encore joué
    expect(codes(at({ status: "scheduled", score: undefined }), "warning")).toContain("match-status"); // passé mais « à venir »
    expect(codes(at({ status: "live", score: undefined, kickoff: "2026-12-22T21:00:00+01:00" }), "error")).toContain("match-status");
    expect(codes(at({ scorers: [{ team: "home", player: "A", minute: "1" }, { team: "home", player: "B", minute: "2" }, { team: "home", player: "C", minute: "3" }] }), "error")).toContain("match-status");
    expect(codes(at({}))).not.toContain("match-status");
  });

  it("mercato : étape officielle sans confirmation officielle", () => {
    const t = { id: "t", player: "X", direction: "in", stage: "official", confirmation: "press", summary: "S", updatedAt: "2026-12-21T08:00:00+01:00", sources: [src] };
    expect(codes(issues(minimalBriefing(DATE, { psg: { transfers: [t] } })), "warning")).toContain("transfer-status");
  });

  it("Chabbat : allumage après la havdala", () => {
    const shabbat = { parasha: "P", date: "2026-12-26", candleLighting: "2026-12-26T19:00:00+01:00", havdalah: "2026-12-26T18:00:00+01:00" };
    expect(codes(issues(minimalBriefing(DATE, { shabbat })), "error")).toContain("shabbat-time");
  });

  it("transport affiché « normal » sur une vérification de plus de 4 h", () => {
    const b = minimalBriefing(DATE, { updatedAt: "2026-12-21T14:00:00+01:00", transport: { status: "normal", checkedAt: "2026-12-21T08:00:00+01:00" } });
    expect(codes(issues(b), "warning")).toContain("transport-stale");
  });

  it("rubrique remplie sans heure de vérification ; vérification de plus de 24 h", () => {
    const b = minimalBriefing(DATE, { technology: { articles: [article("a")] } });
    expect(issues(b).find((i) => i.code === "unverified-section")?.path).toBe("freshness.technology");
    const verified = minimalBriefing(DATE, { technology: { articles: [article("a")] }, freshness: { technology: "2026-12-21T07:00:00+01:00" } });
    expect(codes(issues(verified))).not.toContain("unverified-section");
    const stale = minimalBriefing(DATE, { technology: { articles: [article("a")] }, freshness: { technology: "2026-12-19T07:00:00+01:00" } });
    expect(codes(issues(stale), "warning")).toContain("stale-section");
  });

  const img = (overrides: Json = {}) => ({ url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo.jpg", alt: "Photo", credit: "Auteur", source: "https://commons.wikimedia.org/wiki/File:Photo.jpg", license: "CC BY-SA 4.0", ...overrides });
  const withCover = (cover: Json) => minimalBriefing(DATE, { news: { world: [article("a", { cover })] } });
  it("images : adresse de page, hôte refusé, licence et crédit", () => {
    expect(codes(issues(withCover(img())))).not.toContain("image-url");
    expect(codes(issues(withCover(img({ url: "https://commons.wikimedia.org/wiki/File:Photo.jpg" }))), "error")).toContain("image-url");
    expect(codes(issues(withCover(img({ url: "https://media.gettyimages.com/id/1/photo.jpg" }))), "error")).toContain("image-host");
    expect(codes(issues(withCover(img({ credit: undefined }))), "error")).toContain("image-license"); // CC BY sans auteur
    expect(codes(issues(withCover(img({ license: undefined }))), "error")).toContain("image-license"); // Wikimedia sans licence
    expect(codes(issues(withCover(img({ url: "https://www.club-officiel.example.fr/a.jpg", license: undefined, source: undefined }))), "warning")).toEqual(expect.arrayContaining(["image-license", "image-host"]));
    expect(codes(issues(withCover(img({ credit: undefined, license: "Domaine public" }))), "error")).not.toContain("image-license");
    expect(licenseRequiresCredit("CC0 1.0")).toBe(false);
    expect(licenseRequiresCredit("CC BY 2.0")).toBe(true);
  });

  it("images : la galerie est contrôlée comme la couverture", () => {
    const b = minimalBriefing(DATE, { news: { world: [article("a", { gallery: [img({ url: "https://pbs.twimg.com/media/x.jpg" })] })] } });
    expect(issues(b).find((i) => i.code === "image-host")?.path).toBe("news.world[0].gallery[0]");
  });

  it("doublons : identifiants (listes hors schéma), titres, images", () => {
    const t = { id: "t", player: "X", direction: "in", stage: "rumor", confirmation: "rumor", summary: "S", updatedAt: "2026-12-21T08:00:00+01:00", sources: [src] };
    expect(codes(issues(minimalBriefing(DATE, { psg: { transfers: [t, { ...t }] } })), "error")).toContain("duplicate-id");
    const titles = minimalBriefing(DATE, { news: { world: [article("a", { title: "Même titre !" })], france: [article("b", { title: "même  titre" })] } });
    expect(codes(issues(titles), "warning")).toContain("duplicate-title");
    const images = minimalBriefing(DATE, { news: { world: [article("a", { cover: img() }), article("b", { cover: img({ alt: "Autre texte" }) })] } });
    expect(codes(issues(images), "warning")).toContain("duplicate-image");
    // L'identifiant d'article en double reste refusé par le schéma.
    expect(checkBriefing(minimalBriefing(DATE, { news: { world: [article("a")], paris: [article("a")] } })).errors[0].code).toBe("schema");
  });

  it("sources : adresse mal formée, nom vide, adresse d'exemple hors démo", () => {
    expect(codes(issues(minimalBriefing(DATE, { news: { world: [article("a", { sources: [{ name: "S", url: "https://localhost" }] })] } })), "error")).toContain("source-url");
    expect(codes(issues(minimalBriefing(DATE, { news: { world: [article("a", { sources: [{ name: "  ", url: "https://www.lemonde.fr/a" }] })] } })), "error")).toContain("source-name");
    expect(codes(issues(minimalBriefing(DATE, { news: { world: [article("a")] } })), "warning")).toContain("example-url");
    expect(codes(issues(minimalBriefing(DATE, { demo: true, news: { world: [article("a")] } })))).not.toContain("example-url");
  });

  it("articles incomplets : résumé vide ou très court, aucune source consultable, une sans image", () => {
    const blank = minimalBriefing(DATE, { news: { world: [article("a", { summary: "   " })] } });
    expect(codes(issues(blank), "error")).toContain("article-incomplete");
    const short = minimalBriefing(DATE, { news: { world: [article("a", { summary: "Court." })] } });
    expect(codes(issues(short), "warning")).toContain("article-incomplete");
    const noUrl = minimalBriefing(DATE, { news: { world: [article("a", { summary: "Un résumé suffisamment long pour ne pas être signalé ici.", sources: [{ name: "Sans adresse" }] })] } });
    expect(issues(noUrl).find((i) => i.code === "article-incomplete")?.message).toMatch(/aucune source consultable/);
    const lead = minimalBriefing(DATE, { news: { world: [article("a", { importance: "lead" })] } });
    expect(codes(issues(lead), "warning")).toContain("missing-image");
    const leadWithSubject = minimalBriefing(DATE, { news: { world: [article("a", { importance: "lead", entities: [{ name: "Paris", type: "place", wikipedia: "fr:Paris" }] })] } });
    expect(codes(issues(leadWithSubject))).not.toContain("missing-image");
  });

  it("fiabilité incompatible avec la confirmation ; une introuvable", () => {
    expect(codes(issues(minimalBriefing(DATE, { news: { world: [article("a", { confirmation: "official", reliability: "rumor" })] } })), "warning")).toContain("reliability");
    expect(codes(issues(minimalBriefing(DATE, { headlineArticleId: "absent" })), "error")).toContain("headline");
  });

  it("graphique sans données ou série absente des données", () => {
    const chart = (c: Json) => minimalBriefing(DATE, { technology: { charts: [{ id: "c", type: "bar", title: "C", source: src, asOf: "x", ...c }] } });
    expect(codes(issues(chart({ data: [] })), "warning")).toContain("chart-data");
    expect(codes(issues(chart({ data: [{ label: "A", autre: 1 }], series: [{ key: "value", label: "V" }] })), "warning")).toContain("chart-data");
    expect(codes(issues(chart({ data: [{ label: "A", value: 1 }] })))).not.toContain("chart-data");
  });

  it("anecdote et blague déjà publiées : même id, même texte, reformulation proche", () => {
    const anecdote = { id: "anecdote-premier-bug", title: "Le premier bug", text: "En 1947, une équipe trouva un papillon de nuit coincé dans un relais du calculateur Mark II.", source: src };
    const joke = { id: "blague-recursion", text: "Pour comprendre la récursivité, il faut d'abord comprendre la récursivité." };
    const history = [{ date: "2026-12-01", anecdote: { ...anecdote }, joke: { ...joke } }];
    const sameId = issues(minimalBriefing(DATE, { anecdote, joke }), { history });
    expect(codes(sameId, "error")).toEqual(expect.arrayContaining(["reused-anecdote", "reused-joke"]));
    const sameText = issues(minimalBriefing(DATE, { anecdote: { ...anecdote, id: "autre-id" }, joke: { ...joke, id: "autre-blague" } }), { history });
    expect(codes(sameText, "error")).toEqual(expect.arrayContaining(["reused-anecdote", "reused-joke"]));
    const close = issues(minimalBriefing(DATE, { anecdote: { ...anecdote, id: "x", title: "Autre titre", text: "En 1947, l'équipe trouva un papillon de nuit coincé dans un relais du Mark II." } }), { history });
    expect(codes(close, "warning")).toContain("reused-anecdote");
    const fresh = issues(minimalBriefing(DATE, { anecdote: { ...anecdote, id: "y", title: "Autre", text: "Une histoire entièrement différente sur les cartes perforées et le recensement américain." } }), { history });
    expect(codes(fresh)).not.toContain("reused-anecdote");
    // L'édition du même jour (republication) n'est pas comparée à elle-même.
    expect(codes(issues(minimalBriefing(DATE, { anecdote }), { history: [{ date: DATE, anecdote }] }))).not.toContain("reused-anecdote");
  });

  it("pastEditionOf lit un briefing brut, même invalide", () => {
    expect(pastEditionOf({ date: "2026-12-01", joke: { id: "j", text: "t" }, anecdote: "cassé" })).toEqual({ date: "2026-12-01", anecdote: null, joke: { id: "j", text: "t" } });
    expect(pastEditionOf("pas un objet")).toBeNull();
  });

  it("qualityReport (administration) garde son format et remonte les erreurs comme avertissements", () => {
    const b = validateBriefing(minimalBriefing(DATE, { schedule: [{ id: "e", start: "14:00", end: "12:00", title: "Cours", category: "school", status: "confirmed" }] }));
    if (!b.ok) throw new Error("invalide");
    const q = qualityReport(b.data, { now: AFTER });
    expect(q.find((i) => /heure de fin/.test(i.message))).toMatchObject({ level: "warning", section: "Planning" });
    expect(q.every((i) => i.level === "warning" || i.level === "info")).toBe(true);
    expect(checkBriefingContent(b.data, { now: AFTER }).some((i) => i.level === "error")).toBe(true);
  });
});

/* ---------- Mise à jour partielle : jamais de perte ---------- */

describe("une mise à jour partielle n'efface jamais une édition complète", () => {
  let dir: string;
  let cleanup: () => void;
  beforeEach(() => {
    ({ dir, cleanup } = useTempData());
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });
  const briefingFile = () => path.join(dir, "briefings", `${DATE}.json`);
  const served = async () => {
    const o = await loadBriefing(DATE);
    if (!o || !o.ok) throw new Error("illisible");
    return o.value;
  };

  it("une actualisation d'une seule rubrique laisse toutes les autres identiques et ne touche pas au fichier complet", async () => {
    await publishBriefing(loadExample(), "test");
    const file = readFileSync(briefingFile(), "utf8");
    const before = (await served()).briefing;
    vi.setSystemTime(new Date(NOW.getTime() + 60_000));
    const r = await publishUpdate(DATE, { transport: { status: "disrupted", checkedAt: "2026-12-21T09:00:00+01:00" } }, "test");
    expect(r).toMatchObject({ ok: true, status: "created" });
    expect(readFileSync(briefingFile(), "utf8")).toBe(file);
    const after = (await served()).briefing;
    expect(after.transport?.status).toBe("disrupted");
    expect(after.transport?.disruptions).toEqual(before.transport?.disruptions);
    expect(omit(after, ["transport", "updatedAt"])).toEqual(omit(before, ["transport", "updatedAt"]));
  });

  it("une actualisation qui viderait une rubrique entière par erreur (null) est refusée ; rien n'est écrit", async () => {
    await publishBriefing(loadExample(), "test");
    vi.setSystemTime(new Date(NOW.getTime() + 60_000));
    for (const patch of [{ news: null }, { psg: null }, { news: [] }, { technology: "vide" }]) {
      const r = await publishUpdate(DATE, patch, "test");
      expect(r.ok).toBe(false);
    }
    expect(existsSync(path.join(dir, "updates", DATE))).toBe(false);
    expect((await served()).briefing.news.world.length).toBe(loadExample().news.world.length);
  });

  it("un fichier d'actualisation déposé directement (GitHub) qui casserait l'édition est rejeté, l'édition complète reste servie", async () => {
    writeBriefingFile(dir, DATE, loadExample());
    writeUpdateFile(dir, DATE, "120000-mauvais.json", { schemaVersion: "1.0", date: DATE, updatedAt: "2026-12-21T12:00:00+01:00", patch: { news: null, psg: null } });
    const { briefing, rejectedUpdates } = await served();
    expect(rejectedUpdates.map((u) => u.name)).toEqual(["120000-mauvais.json"]);
    expect(briefing.news.world.length).toBe(loadExample().news.world.length);
    expect(briefing.psg.injuries.length).toBe(loadExample().psg.injuries.length);
  });

  it("une republication complète qui omet des rubriques publiées est refusée (mise à jour partielle envoyée au mauvais endroit)", async () => {
    await publishBriefing(loadExample(), "test");
    const file = readFileSync(briefingFile(), "utf8");
    vi.setSystemTime(new Date(NOW.getTime() + 60_000));
    const partial = minimalBriefing(DATE, { updatedAt: "2026-12-21T09:01:00+01:00", transport: { status: "normal", checkedAt: "2026-12-21T09:00:00+01:00" } });
    const r = await publishBriefing(partial, "test");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/Republication incomplète refusée : .*news\.world/);
    expect(readFileSync(briefingFile(), "utf8")).toBe(file);
    // Une sous-liste omise suffit aussi.
    const psgWithoutPlayers = omit(loadExample().psg, ["players"]);
    const noPlayers = { ...loadExample(), updatedAt: "2026-12-21T09:01:00+01:00", psg: psgWithoutPlayers };
    const r2 = await publishBriefing(noPlayers, "test");
    if (loadExample().psg.players.length) expect(r2.ok).toBe(false);
  });

  it("vider volontairement une rubrique reste possible en l'envoyant vide", async () => {
    await publishBriefing(loadExample(), "test");
    vi.setSystemTime(new Date(NOW.getTime() + 60_000));
    const emptied = { ...loadExample(), updatedAt: "2026-12-21T09:01:00+01:00", importantEmails: [], news: { world: [], france: [], paris: [] } };
    expect(await publishBriefing(emptied, "test")).toMatchObject({ ok: true, status: "updated" });
    expect((await served()).briefing.news.world).toEqual([]);
  });

  it("droppedSections : rien à signaler sans édition existante ou sans contenu perdu", () => {
    expect(droppedSections(null, minimalBriefing())).toEqual([]);
    expect(droppedSections(minimalBriefing(), minimalBriefing())).toEqual([]);
    expect(droppedSections(loadExample(), loadExample())).toEqual([]);
    expect(droppedSections({ schedule: [{ id: "a" }], news: { world: [{}], france: [] } }, { news: {} })).toEqual(["schedule", "news.world"]);
  });
});

/* ---------- Route /api/v1/validate ---------- */

describe("POST /api/v1/validate : contrôles éditoriaux et historique", () => {
  const TOKEN = `jeton-de-test-${"v".repeat(24)}`;
  let dir: string;
  let cleanup: () => void;
  beforeAll(() => {
    process.env.DAILY_PUBLISH_TOKEN_SHA256 = createHash("sha256").update(TOKEN).digest("hex");
  });
  afterAll(() => {
    delete process.env.DAILY_PUBLISH_TOKEN_SHA256;
  });
  beforeEach(() => {
    ({ dir, cleanup } = useTempData());
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });
  const call = async (body: unknown) => {
    const headers = new Headers({ host: "daily.example.test", "x-real-ip": "198.51.100.250", authorization: `Bearer ${TOKEN}`, "content-type": "application/json" });
    const res = await validateRoute(new Request("https://daily.example.test/api/v1/validate", { method: "POST", headers, body: JSON.stringify(body) }));
    return { status: res.status, body: (await res.json()) as Json };
  };

  it("exemple valide : valid true, avertissements et informations renvoyés", async () => {
    const { status, body } = await call(loadExample());
    expect(status).toBe(200);
    expect(body.valid).toBe(true);
    expect(body.errors).toEqual([]);
    expect(Array.isArray(body.warnings)).toBe(true);
    expect(body.briefing.date).toBe(DATE);
  });

  it("blague déjà publiée dans une édition précédente du dépôt : valid false", async () => {
    const past = minimalBriefing("2026-12-01", { joke: { id: "blague-deja-vue", text: "Texte de la blague." } });
    writeBriefingFile(dir, "2026-12-01", past);
    const { body } = await call(minimalBriefing(DATE, { joke: { id: "blague-deja-vue", text: "Texte de la blague." } }));
    expect(body.valid).toBe(false);
    expect(body.errors.join("\n")).toMatch(/déjà publiée le 2026-12-01/);
    expect(body.issues.find((i: Json) => i.code === "reused-joke")).toMatchObject({ level: "error", path: "joke.id" });
  });
});
