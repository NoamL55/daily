import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setDatabase } from "@/lib/db/client";
import { TTL_ERROR, TTL_MISS, clearMediaCache, setMediaClock } from "@/lib/media/cache";
import { clearEngineState, illustrateBriefing } from "@/lib/media/engine";
import { lookupPage } from "@/lib/media/sources/wikimedia";
import { clearUsageMemory } from "@/lib/media/usage";
import { BriefingSchema, type Briefing } from "@/lib/schema/briefing";

/* ---------- Faux Wikipédia / Commons (aucun appel réseau réel) ---------- */

type FakePage = { description?: string; pageimage?: string; images?: string[]; disambiguation?: boolean };
const PAGES: Record<string, FakePage> = {
  "Ousmane Dembélé": { description: "footballeur international français", pageimage: "Ousmane Dembélé 2018.jpg", images: ["Fichier:Ousmane Dembélé 2022.jpg", "Fichier:Flag of France.svg", "Fichier:Camp Nou.jpg"] },
  "Dembélé": { disambiguation: true },
  "Paris Saint-Germain Football Club": { description: "club de football", pageimage: "PSG Logo.png", images: ["Fichier:Paris Saint-Germain 2024 squad.jpg"] },
  "Parc des Princes": { description: "stade à Paris", pageimage: "Parc des Princes 2019.jpg" },
  "Kinésithérapie": { description: "discipline paramédicale", pageimage: "Kinesitherapie seance.jpg" },
  "Sécurité informatique": { description: "protection des systèmes", pageimage: "Cybersecurity lock.jpg" },
  "Intelligence artificielle": { description: "ensemble de techniques", pageimage: "Intelligence artificielle robot.jpg" },
  "OpenAI": { description: "entreprise américaine", pageimage: "OpenAI headquarters.jpg" },
  "Grand Theft Auto VI": { description: "jeu vidéo", images: ["Fichier:Grand Theft Auto Vice City goodies.jpg", "Fichier:Grand Theft Auto IV 03.jpg", "Fichier:Grand Theft Auto VI trailer.jpg"] },
};
let fetchLog: string[] = [];
let failWikipedia = 0; // nombre de réponses 503 à renvoyer avant de répondre normalement
let wikipediaThrows = false;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function commonsInfo(name: string) {
  const file = name.replace(/ /g, "_");
  return {
    title: `File:${name}`,
    imageinfo: [
      {
        thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${encodeURIComponent(file)}/1280px-${encodeURIComponent(file)}`,
        thumbwidth: 1280,
        thumbheight: 853,
        descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
        mime: "image/jpeg",
        extmetadata: { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: "<a href='x'>Photographe</a>" } },
      },
    ],
  };
}

const fakeFetch = vi.fn(async (input: string | URL | Request) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  fetchLog.push(url.href);
  if (url.host === "fr.wikipedia.org") {
    if (wikipediaThrows) throw new TypeError("fetch failed");
    if (failWikipedia > 0) {
      failWikipedia -= 1;
      return json({ error: "indisponible" }, 503);
    }
    if (url.searchParams.get("generator") === "search") return json({ query: { pages: [] } });
    const titles = (url.searchParams.get("titles") ?? "").split("|");
    if (url.searchParams.get("prop") === "images") {
      const page = PAGES[titles[0]];
      return json({ query: { pages: [{ title: titles[0], images: (page?.images ?? []).map((t) => ({ title: t })) }] } });
    }
    return json({
      query: {
        pages: titles.map((title) => {
          const page = PAGES[title];
          if (!page) return { title, missing: true };
          return { title, description: page.description, pageimage: page.pageimage, pageprops: page.disambiguation ? { disambiguation: "" } : undefined };
        }),
      },
    });
  }
  if (url.host === "commons.wikimedia.org") {
    const titles = (url.searchParams.get("titles") ?? "").split("|").map((t) => t.replace(/^File:/, ""));
    return json({ query: { pages: titles.map(commonsInfo) } });
  }
  if (url.host === "api.pexels.com") {
    return json({ photos: [{ id: 42, width: 4000, height: 2667, url: "https://www.pexels.com/photo/42/", photographer: "Photographe Pexels", src: { large2x: "https://images.pexels.com/photos/42/pexels-photo-42.jpeg?w=1880" } }] });
  }
  return json({}, 404);
});

/* ---------- Briefings de test ---------- */

const SUMMARY = "Ousmane Dembélé a ressenti une gêne. Détail confidentiel : rendez-vous privé de Monsieur Témoin.";

function art(id: string, title: string, extra: Record<string, unknown> = {}) {
  return { id, title, summary: SUMMARY, sources: [{ name: "Source", url: "https://example.com/a" }], ...extra };
}

function briefing(date: string, psgNews: unknown[], extra: Record<string, unknown> = {}): Briefing {
  return BriefingSchema.parse({ schemaVersion: "1.0", date, generatedAt: `${date}T08:00:00+01:00`, updatedAt: `${date}T08:00:00+01:00`, psg: { news: psgNews }, ...extra });
}

const covers = (b: Briefing) => b.psg.news.map((a) => a.cover?.url ?? null);

let pg: PGlite;
let clock = Date.parse("2026-12-21T09:00:00Z");

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
  delete process.env.DAILY_LOCAL_DB;
  delete process.env.DAILY_PEXELS_KEY;
  delete process.env.DAILY_UNSPLASH_KEY;
  vi.stubGlobal("fetch", fakeFetch);
  pg = new PGlite();
});
afterAll(async () => {
  await pg.close();
  vi.unstubAllGlobals();
  setMediaClock(null);
});
beforeEach(async () => {
  await pg.query("DROP TABLE IF EXISTS schema_versions, media_usage");
  await pg.query("DROP TABLE IF EXISTS media_cache");
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
  clearMediaCache();
  clearUsageMemory();
  clearEngineState();
  fetchLog = [];
  failWikipedia = 0;
  wikipediaThrows = false;
  clock = Date.parse("2026-12-21T09:00:00Z");
  setMediaClock(() => clock);
});
afterEach(() => {
  setDatabase(null);
});

describe("moteur d'images", () => {
  it("photo du sujet exact (Dembélé), marquée illustration, cadrée sur le visage, crédit et licence repris", async () => {
    const out = await illustrateBriefing(briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse")]));
    const cover = out.psg.news[0].cover!;
    expect(cover.url).toContain("Ousmane_Demb");
    expect(cover).toMatchObject({ kind: "illustration", focus: "face", license: "CC BY-SA 4.0", credit: "Photographe" });
    expect(cover.caption).toMatch(/pas une photographie de l'événement/);
    expect(cover.source).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
  });

  it("n'envoie jamais le résumé aux fournisseurs, seulement des noms de sujets publics", async () => {
    await illustrateBriefing(briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse")]));
    expect(fetchLog.length).toBeGreaterThan(0);
    for (const u of fetchLog) expect(decodeURIComponent(u)).not.toMatch(/confidentiel|Témoin|ressenti/);
  });

  it("jamais deux fois la même image dans une édition", async () => {
    const out = await illustrateBriefing(
      briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse", { importance: "lead" }), art("a2", "Dembélé : les examens sont rassurants"), art("a3", "Dembélé reprend la course")]),
    );
    const urls = covers(out).filter(Boolean);
    expect(new Set(urls).size).toBe(urls.length);
    // Les deux photos de Dembélé sont utilisées ; le troisième article passe au sujet suivant (défaut de rubrique).
    expect(urls.filter((u) => u!.includes("Ousmane_Demb"))).toHaveLength(2);
    expect(covers(out)[2]).toContain("Parc_des_Princes");
  });

  it("une image fournie par le briefing est gardée et réservée", async () => {
    const provided = { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Ousmane_Demb%C3%A9l%C3%A9_2018.jpg/960px-Ousmane_Demb%C3%A9l%C3%A9_2018.jpg", alt: "Photo fournie", kind: "photo" };
    const out = await illustrateBriefing(briefing("2026-12-21", [art("a1", "Match nul au Parc", { cover: provided }), art("a2", "Dembélé blessé à la cuisse")]));
    expect(out.psg.news[0].cover).toEqual(provided);
    expect(out.psg.news[1].cover?.url).toContain("2022");
  });

  it("stable : la même édition garde ses images, même sur une nouvelle instance (mémoire vide)", async () => {
    const b = briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse"), art("a2", "OpenAI au Parc des Princes ?")]);
    const first = covers(await illustrateBriefing(b));
    await new Promise((r) => setTimeout(r, 30));
    clearMediaCache();
    clearUsageMemory();
    clearEngineState();
    fetchLog = [];
    const second = covers(await illustrateBriefing(b));
    expect(second).toEqual(first);
    expect(fetchLog).toHaveLength(0); // relu depuis media_usage, aucun appel réseau
  });

  it("fonctionne sans base de données (mémoire) et reste stable", async () => {
    setDatabase(null);
    const b = briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse")]);
    const first = covers(await illustrateBriefing(b));
    fetchLog = [];
    clearMediaCache();
    expect(covers(await illustrateBriefing(b))).toEqual(first);
    expect(fetchLog).toHaveLength(0);
  });

  it("sur 30 jours : préfère une autre photo du même sujet, sans descendre au thème", async () => {
    const yesterday = covers(await illustrateBriefing(briefing("2026-12-20", [art("a1", "Dembélé blessé à la cuisse")])));
    expect(yesterday[0]).toContain("2018");
    const today = covers(await illustrateBriefing(briefing("2026-12-21", [art("b1", "Dembélé reprend la course")])));
    expect(today[0]).toContain("2022");
    // Les deux photos ont servi récemment : on garde quand même le joueur (pertinence d'abord).
    const later = covers(await illustrateBriefing(briefing("2026-12-22", [art("c1", "Dembélé titulaire samedi")])));
    expect(later[0]).toContain("Ousmane_Demb");
  });

  it("un article modifié par ChatGPT est réillustré ; sinon le choix ne bouge pas", async () => {
    const b1 = briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse")]);
    const c1 = covers(await illustrateBriefing(b1));
    const b2 = briefing("2026-12-21", [art("a1", "OpenAI signe avec le club")], { updatedAt: "2026-12-21T10:00:00+01:00" });
    const c2 = covers(await illustrateBriefing(b2));
    expect(c2[0]).not.toEqual(c1[0]);
    expect(c2[0]).toContain("OpenAI");
  });

  it("illustration indiquée par ChatGPT prioritaire sur le sujet déduit", async () => {
    const out = await illustrateBriefing(briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse", { illustration: { wikipedia: "fr:Parc des Princes" } })]));
    expect(out.psg.news[0].cover?.url).toContain("Parc_des_Princes");
  });

  it("une édition entière se résout en quelques requêtes groupées (limite anti-429 de Wikimedia)", async () => {
    const out = await illustrateBriefing(
      briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse"), art("a2", "OpenAI au Parc ?")], {
        news: { world: [art("w1", "Cyberattaque massive contre un hôpital")], france: [], paris: [] },
        technology: { articles: [art("t1", "OpenAI présente un modèle", { category: "IA" })] },
      }),
    );
    expect(covers(out).every(Boolean)).toBe(true);
    expect(fetchLog.filter((u) => u.includes("fr.wikipedia.org")).length).toBeLessThanOrEqual(3);
    expect(fetchLog.filter((u) => u.includes("commons.wikimedia.org")).length).toBeLessThanOrEqual(2);
  });

  it("autres images d'un sujet : le nom de fichier doit citer tout le sujet (GTA VI ≠ Vice City ni GTA IV)", async () => {
    const out = await illustrateBriefing(briefing("2026-12-21", [], { gaming: { articles: [art("g1", "GTA VI : nouvelle bande-annonce")] } }));
    expect(out.gaming.articles[0].cover?.url).toContain("Grand_Theft_Auto_VI_trailer");
  });

  it("banque d'images : inactive sans clé ; avec clé, seul le mot-clé du thème est envoyé", async () => {
    const b = briefing("2026-12-21", [], { news: { world: [], france: [art("f1", "Grève dans les transports en Bretagne")], paris: [] } });
    const without = await illustrateBriefing(b);
    expect(without.news.france[0].cover).toBeUndefined();
    expect(fetchLog.some((u) => u.includes("pexels"))).toBe(false);
    clearMediaCache();
    clearUsageMemory();
    clearEngineState();
    process.env.DAILY_PEXELS_KEY = "cle-de-test";
    try {
      const out = await illustrateBriefing(briefing("2026-12-22", [], { news: { world: [], france: [art("f1", "Grève dans les transports en Bretagne")], paris: [] } }));
      expect(out.news.france[0].cover).toMatchObject({ kind: "illustration", license: "Licence Pexels", credit: "Photographe Pexels (Pexels)" });
      const calls = fetchLog.filter((u) => u.includes("pexels"));
      expect(calls).toHaveLength(1);
      expect(new URL(calls[0]).searchParams.get("query")).toBe("strike protest");
    } finally {
      delete process.env.DAILY_PEXELS_KEY;
    }
  });

  it("aucune image plutôt qu'une image sans rapport", async () => {
    const out = await illustrateBriefing(briefing("2026-12-21", [], { news: { world: [art("w1", "Rien de particulier aujourd'hui")] } }));
    expect(out.news.world[0].cover).toBeUndefined();
  });
});

describe("cache et pannes", () => {
  it("nouvelle tentative après une erreur 503", async () => {
    failWikipedia = 1;
    const r = await lookupPage("Parc des Princes");
    expect(r.value?.title).toBe("Parc des Princes");
    expect(fetchLog.filter((u) => u.includes("fr.wikipedia.org"))).toHaveLength(2);
  });

  it("échec temporaire mis en cache 10 min seulement, puis nouvel essai", async () => {
    expect(TTL_ERROR).toBeLessThanOrEqual(3600_000);
    wikipediaThrows = true;
    const r1 = await lookupPage("Parc des Princes");
    expect(r1).toEqual({ value: null, temporaryFailure: true });
    const calls = fetchLog.length;
    wikipediaThrows = false;
    await lookupPage("Parc des Princes");
    expect(fetchLog.length).toBe(calls); // pas de nouvel appel pendant la courte pause
    clock += TTL_ERROR + 1000;
    const r2 = await lookupPage("Parc des Princes");
    expect(r2.value?.title).toBe("Parc des Princes");
  });

  it("absence définitive mise en cache 1 h au plus (jamais 24 h)", async () => {
    expect(TTL_MISS).toBeLessThanOrEqual(3600_000);
    await lookupPage("Page Inexistante");
    const calls = fetchLog.length;
    await lookupPage("Page Inexistante");
    expect(fetchLog.length).toBe(calls);
    clock += TTL_MISS + 1000;
    PAGES["Page Inexistante"] = { description: "créée entre-temps", pageimage: "Nouvelle page.jpg" };
    const r = await lookupPage("Page Inexistante");
    expect(r.value?.pageimage).toBe("Nouvelle page.jpg");
    delete PAGES["Page Inexistante"];
  });

  it("une panne n'est pas figée dans l'édition : l'image arrive à la lecture suivante", async () => {
    wikipediaThrows = true;
    const b = briefing("2026-12-21", [art("a1", "Dembélé blessé à la cuisse")]);
    expect(covers(await illustrateBriefing(b))[0]).toBeNull();
    wikipediaThrows = false;
    clock += TTL_ERROR + 1000;
    clearEngineState();
    expect(covers(await illustrateBriefing(b))[0]).toContain("Ousmane_Demb");
  });

  it("requêtes simultanées dédupliquées", async () => {
    await Promise.all([lookupPage("Parc des Princes"), lookupPage("Parc des Princes"), lookupPage("Parc des Princes")]);
    expect(fetchLog.filter((u) => u.includes("fr.wikipedia.org"))).toHaveLength(1);
  });
});
