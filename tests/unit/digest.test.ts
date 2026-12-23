import { describe, expect, it } from "vitest";
import { buildDigest, DIGEST_LIMIT, DIGEST_ORDER } from "@/lib/digest";
import type { Match as ProviderMatch } from "@/lib/football/types";
import { deepLink } from "@/lib/links";
import { BriefingSchema, type Briefing } from "@/lib/schema/briefing";

/* Données entièrement fictives. */

const DATE = "2026-12-21";
const src = [{ name: "Source fictive", url: "https://exemple.test/a" }];

function article(id: string, extra: Record<string, unknown> = {}) {
  return { id, title: `Titre ${id}`, summary: `Résumé ${id}`, sources: src, ...extra };
}

function briefing(patch: Record<string, unknown> = {}): Briefing {
  return BriefingSchema.parse({ schemaVersion: "1.0", date: DATE, generatedAt: `${DATE}T06:00:00Z`, updatedAt: `${DATE}T06:00:00Z`, ...patch });
}

const full = briefing({
  headlineArticleId: "monde-1",
  news: {
    world: [article("monde-1"), article("monde-2"), article("monde-3"), article("monde-4"), article("monde-5"), article("monde-6")],
    france: [article("france-1"), article("france-2", { urgent: true })],
    paris: [],
  },
  technology: {
    articles: [article("tech-1")],
    securityAlerts: [
      { id: "faille-basse", title: "Faille basse", severity: "low", summary: "x", source: src[0] },
      { id: "faille-critique", title: "Faille critique", severity: "critical", cvss: 9.8, summary: "x", source: src[0] },
    ],
    repositories: [{ id: "depot-a", name: "exemple/outil", url: "https://exemple.test/depot", description: "Outil fictif" }],
  },
  gaming: { articles: [article("jeu-1"), article("jeu-2")] },
  psg: {
    news: [article("psg-1")],
    transfers: [{ id: "dossier-1", player: "Joueur Fictif", direction: "in", club: "Club Imaginaire", stage: "talks", confirmation: "press", summary: "x", updatedAt: `${DATE}T05:00:00Z`, sources: src }],
    injuries: [
      { id: "bless-1", player: "Autre Joueur", status: "out", lastUpdate: "Absent", confirmation: "official", source: src[0] },
      { id: "bless-2", player: "Joueur Remis", status: "available", lastUpdate: "Rétabli", confirmation: "official", source: src[0] },
    ],
  },
  importantEmails: [
    { id: "mail-info", from: "Expéditeur A", subject: "Pour information", date: `${DATE}T07:00:00Z`, summary: "x", state: "info" },
    { id: "mail-urgent", from: "Expéditeur B", subject: "À traiter vite", date: `${DATE}T06:00:00Z`, summary: "x", state: "urgent" },
  ],
  transport: { line: "8", status: "disrupted", checkedAt: `${DATE}T07:00:00Z`, disruptions: [{ id: "panne-1", title: "Panne fictive", severity: "major", impactOnTrip: "partial" }] },
});

const team = (id: string, name: string) => ({ id, name });
const nextMatch: ProviderMatch = { id: "m-100", provider: "thesportsdb", competition: { id: "c1", name: "Championnat fictif" }, kickoff: "2026-12-23T20:00:00Z", home: team("t1", "Équipe A"), away: team("t2", "Équipe B"), status: "scheduled" } as ProviderMatch;
const lastMatch: ProviderMatch = { ...nextMatch, id: "m-99", kickoff: "2026-12-18T20:00:00Z", status: "finished", score: { home: 2, away: 1 } };

describe("buildDigest", () => {
  const now = new Date(`${DATE}T08:00:00Z`);

  it("range les rubriques dans l'ordre prévu et exclut les rubriques vides", () => {
    const groups = buildDigest(full, { now });
    const ids = groups.map((g) => g.id);
    expect(ids).toEqual(DIGEST_ORDER.filter((id) => ids.includes(id)));
    expect(ids).toEqual(["transports", "mails", "une", "monde", "france", "psg", "tech", "securite", "jeux"]);
    expect(ids).not.toContain("paris");
    expect(ids).not.toContain("meteo");
    expect(ids).not.toContain("chabbat");
    expect(groups.every((g) => g.items.length > 0)).toBe(true);
  });

  it("limite le nombre d'éléments par rubrique et n'affiche pas deux fois un article de la une", () => {
    const groups = buildDigest(full, { now });
    for (const g of groups) expect(g.items.length).toBeLessThanOrEqual(DIGEST_LIMIT);
    const une = groups.find((g) => g.id === "une")!;
    expect(une.items.map((i) => i.key)).toEqual(["article-monde-1", "article-france-2"]);
    const monde = groups.find((g) => g.id === "monde")!;
    expect(monde.items).toHaveLength(DIGEST_LIMIT);
    expect(monde.items.map((i) => i.key)).not.toContain("article-monde-1");
    expect(groups.find((g) => g.id === "france")!.items.map((i) => i.key)).toEqual(["article-france-1"]);
  });

  it("relie chaque élément à son détail", () => {
    const groups = buildDigest(full, { now, psgNext: nextMatch, psgLast: lastMatch, psgLastResult: "W" });
    const href = (group: string, key: string) => groups.find((g) => g.id === group)!.items.find((i) => i.key === key)?.href;
    expect(href("une", "article-monde-1")).toBe(`/article/${DATE}/monde-1`);
    expect(href("jeux", "article-jeu-1")).toBe(`/article/${DATE}/jeu-1`);
    expect(href("psg", "article-psg-1")).toBe(`/article/${DATE}/psg-1`);
    expect(href("mails", "mail-mail-urgent")).toBe("/mails?id=mail-urgent#mail-mail-urgent");
    expect(href("psg", "match-m-100")).toBe("/psg/match/m-100");
    expect(href("psg", "match-m-99")).toBe("/psg/match/m-99");
    expect(href("psg", "transfert-dossier-1")).toBe("/psg?vue=mercato#transfert-dossier-1");
    // Deux matchs occupent déjà deux places : actualité puis mercato complètent le PSG, dans la limite.
    expect(groups.find((g) => g.id === "psg")!.items.map((i) => i.key)).toEqual(["match-m-100", "match-m-99", "article-psg-1", "transfert-dossier-1"]);
    const withoutMatches = buildDigest(full, { now });
    expect(withoutMatches.find((g) => g.id === "psg")!.items.find((i) => i.key === "blessure-bless-1")?.href).toBe("/psg?vue=infirmerie#blessure-bless-1");
    expect(href("securite", "alerte-faille-critique")).toBe("/tech#alerte-faille-critique");
    expect(href("tech", "depot-depot-a")).toBe("/tech#depot-depot-a");
    expect(href("transports", "transport-etat")).toBe("/transports");
  });

  it("trie les mails et les alertes par urgence, et n'invente pas de joueur à l'infirmerie", () => {
    const groups = buildDigest(full, { now });
    expect(groups.find((g) => g.id === "mails")!.items[0].key).toBe("mail-mail-urgent");
    expect(groups.find((g) => g.id === "securite")!.items[0].key).toBe("alerte-faille-critique");
    const psgKeys = groups.find((g) => g.id === "psg")!.items.map((i) => i.key);
    expect(psgKeys).toContain("blessure-bless-1");
    expect(psgKeys).not.toContain("blessure-bless-2");
  });

  it("conserve l'édition archivée avant l'ancre", () => {
    const groups = buildDigest(full, { now, edition: "2026-12-20" });
    const mail = groups.find((g) => g.id === "mails")!.items[0].href;
    expect(mail).toBe("/mails?id=mail-urgent&d=2026-12-20#mail-mail-urgent");
    expect(groups.find((g) => g.id === "securite")!.items[0].href).toBe("/tech?d=2026-12-20#alerte-faille-critique");
    expect(groups.find((g) => g.id === "monde")!.href).toBe("/actus?c=monde&d=2026-12-20");
    // L'article garde la date de son édition dans son adresse.
    expect(groups.find((g) => g.id === "une")!.items[0].href).toBe(`/article/${DATE}/monde-1`);
  });

  it("ajoute planning, météo, innovations et chabbat seulement quand ils existent", () => {
    const empty = briefing();
    expect(buildDigest(empty, { now })).toEqual([]);
    expect(buildDigest(null, { now })).toEqual([]);

    const groups = buildDigest(briefing({ shabbat: { parasha: "Paracha fictive", date: "2026-12-26", candleLighting: "2026-12-25T15:40:00Z", havdalah: "2026-12-26T17:00:00Z" } }), {
      now,
      isFriday: true,
      schedule: {
        source: "agenda",
        date: DATE,
        isToday: true,
        events: [
          { id: "fini", start: "07:00", end: "08:30", title: "Déjà terminé", category: "school", status: "confirmed" },
          { id: "annule", start: "10:00", end: "11:00", title: "Annulé", category: "school", status: "cancelled" },
          { id: "cours", start: "14:00", end: "16:00", title: "Cours fictif", location: "Salle 1", category: "school", status: "confirmed" },
        ],
      },
      weather: { location: "Ville fictive", temperature: 7, label: "Nuageux", min: 3, max: 9 },
      innovations: [{ project: "dars", id: "fiche-1", name: "Technique fictive", note: "Pourquoi" }, { project: "le-dernier-soleil", id: "fiche-2", name: null }],
    });
    expect(groups.map((g) => g.id)).toEqual(["planning", "meteo", "innovations", "chabbat"]);
    const planning = groups[0];
    expect(planning.items.map((i) => i.title)).toEqual(["Cours fictif"]);
    expect(planning.items[0].href).toBe("/agenda?vue=jour");
    expect(groups[1].items[0]).toMatchObject({ title: "7° · Nuageux", href: "/meteo" });
    expect(groups[2].items.map((i) => i.href)).toEqual(["/innovations/dars?fiche=fiche-1", "/innovations/dernier-soleil?fiche=fiche-2"]);
    expect(groups[2].items[1].title).toBe("fiche-2");
    expect(groups[3].items[0].href).toBe("/chabbat");
  });

  it("n'affiche pas le chabbat un autre jour que le vendredi", () => {
    const groups = buildDigest(briefing({ shabbat: { parasha: "Paracha fictive", date: "2026-12-26", candleLighting: "2026-12-25T15:40:00Z", havdalah: "2026-12-26T17:00:00Z" } }), { now, isFriday: false });
    expect(groups.map((g) => g.id)).not.toContain("chabbat");
  });
});

describe("deepLink", () => {
  it("place les paramètres avant l'ancre et fusionne la requête existante", () => {
    expect(deepLink("/psg?vue=mercato", { edition: "2026-12-20", hash: "transfert-x" })).toBe("/psg?vue=mercato&d=2026-12-20#transfert-x");
    expect(deepLink("/meteo")).toBe("/meteo");
  });
});
