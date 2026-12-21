import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadBriefing } from "@/lib/briefings";
import { publishArticle, publishBriefing, publishUpdate, restoreVersion } from "@/lib/publish";
import { getStore } from "@/lib/store";
import { DATE, NOW, article, loadExample, useTempData, writeUpdateFile } from "./_helpers";

let dir: string;
let cleanup: () => void;
const briefingFile = () => path.join(dir, "briefings", `${DATE}.json`);
const updateFiles = () => (existsSync(path.join(dir, "updates", DATE)) ? readdirSync(path.join(dir, "updates", DATE)).sort() : []);
const tick = (ms = 1000) => vi.setSystemTime(new Date(Date.now() + ms));

async function loaded() {
  const outcome = await loadBriefing(DATE);
  if (!outcome || !outcome.ok) throw new Error(`Briefing illisible : ${JSON.stringify(outcome)}`);
  return outcome.value;
}

beforeEach(() => {
  ({ dir, cleanup } = useTempData());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("publication complète (stockage fichiers)", () => {
  it("utilise le stockage local dans le dossier temporaire", () => {
    expect(getStore().kind).toBe("fs");
    expect(process.env.DAILY_DISABLE_LIVE).toBe("1");
  });

  it("crée le fichier du jour : created", async () => {
    const example = loadExample();
    const result = await publishBriefing(example, "test");
    expect(result).toEqual({ ok: true, status: "created", date: DATE, updatedAt: "2026-12-21T08:00:00+01:00", file: `data/briefings/${DATE}.json` });
    expect(JSON.parse(readFileSync(briefingFile(), "utf8"))).toEqual(example);
    expect((await getStore().index()).briefings).toEqual([DATE]);
  });

  it("est idempotente : republier le même contenu renvoie unchanged et ne crée aucune version", async () => {
    await publishBriefing(loadExample(), "test");
    const before = readFileSync(briefingFile(), "utf8");
    tick();
    const again = await publishBriefing(loadExample(), "test");
    expect(again).toMatchObject({ ok: true, status: "unchanged", date: DATE });
    // Même contenu avec des clés dans un autre ordre : toujours unchanged.
    const reordered = Object.fromEntries(Object.entries(loadExample()).reverse());
    expect(await publishBriefing(reordered, "test")).toMatchObject({ ok: true, status: "unchanged" });
    expect(readFileSync(briefingFile(), "utf8")).toBe(before);
    expect(await getStore().history(DATE)).toEqual([]);
    expect(existsSync(path.join(dir, ".history"))).toBe(false);
  });

  it("refuse un briefing invalide sans rien écrire", async () => {
    const bad = loadExample();
    bad.news.world[0].sources = [];
    const result = await publishBriefing(bad, "test");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe("invalid");
      expect(result.errors.join("\n")).toMatch(/news\.world\.0\.sources/);
    }
    expect(existsSync(briefingFile())).toBe(false);
  });

  it("n'écrase pas un briefing valide par une republication invalide", async () => {
    await publishBriefing(loadExample(), "test");
    const before = readFileSync(briefingFile(), "utf8");
    const bad = loadExample();
    bad.date = "21/12/2026";
    expect((await publishBriefing(bad, "test")).ok).toBe(false);
    expect(readFileSync(briefingFile(), "utf8")).toBe(before);
  });

  it("modification : updated, version précédente conservée dans l'historique, puis restauration", async () => {
    const original = loadExample();
    await publishBriefing(original, "test");
    tick();
    const changed = { ...loadExample(), greeting: "Nouvelle salutation", updatedAt: "2026-12-21T08:30:00+01:00" };
    expect(await publishBriefing(changed, "publish-token")).toMatchObject({ ok: true, status: "updated", updatedAt: "2026-12-21T08:30:00+01:00" });
    expect((await loaded()).briefing.greeting).toBe("Nouvelle salutation");

    const history = await getStore().history(DATE);
    expect(history).toHaveLength(1);
    expect(history[0].message).toBe(`briefing(${DATE}): mise à jour via publish-token`);
    expect(history[0].date).toBe(new Date(Date.now()).toISOString());
    expect(JSON.parse((await getStore().readVersion(DATE, history[0].version)) as string)).toEqual(original);

    tick();
    const restored = await restoreVersion(DATE, history[0].version, "session");
    expect(restored).toMatchObject({ ok: true, status: "updated", date: DATE, updatedAt: new Date(Date.now()).toISOString() });
    const after = (await loaded()).briefing;
    expect(after.greeting).toBe(original.greeting);
    expect(after.news.world[0].blocks).toEqual(original.news.world[0].blocks);
    // La version remplacée par la restauration est elle aussi conservée.
    const history2 = await getStore().history(DATE);
    expect(history2).toHaveLength(2);
    expect(history2[0].message).toMatch(/restauration de .* via session/);
    expect(JSON.parse((await getStore().readVersion(DATE, history2[0].version)) as string).greeting).toBe("Nouvelle salutation");
  });

  it("restauration : version inconnue ou nom de version hostile → not-found", async () => {
    await publishBriefing(loadExample(), "test");
    expect(await restoreVersion(DATE, "2020-01-01T00-00-00-000Z", "test")).toEqual({ ok: false, status: "not-found", errors: ["Version introuvable"] });
    expect(await restoreVersion(DATE, `..${path.sep}..${path.sep}briefings${path.sep}${DATE}`, "test")).toMatchObject({ ok: false, status: "not-found" });
    expect(await restoreVersion(DATE, "../../briefings/2026-12-21", "test")).toMatchObject({ ok: false, status: "not-found" });
  });
});

describe("actualisation partielle (stockage fichiers)", () => {
  beforeEach(async () => {
    await publishBriefing(loadExample(), "test");
    tick();
  });

  it("met à jour une blessure sans écraser les autres rubriques ni le fichier de base", async () => {
    const base = readFileSync(briefingFile(), "utf8");
    const before = (await loaded()).briefing;
    const patch = { psg: { injuries: [{ id: "demo-blessure-h", status: "available", lastUpdate: "Rétabli (donnée fictive).", history: [{ date: "2026-12-21", status: "available", note: "Retour à l'entraînement fictif." }] }] } };
    const result = await publishUpdate(DATE, patch, "publish-token", { note: "infirmerie" });
    expect(result).toMatchObject({ ok: true, status: "created", date: DATE, updatedAt: new Date(Date.now()).toISOString() });
    if (!result.ok) return;
    expect(result.file).toMatch(new RegExp(`^data/updates/${DATE}/\\d{6}-[0-9a-f]{10}\\.json$`));
    expect(updateFiles()).toEqual([path.posix.basename(result.file)]);
    expect(readFileSync(briefingFile(), "utf8")).toBe(base);

    const { briefing: after, appliedUpdates, rejectedUpdates } = await loaded();
    expect(appliedUpdates).toEqual([{ name: updateFiles()[0], updatedAt: result.updatedAt, note: "infirmerie" }]);
    expect(rejectedUpdates).toEqual([]);
    expect(after.updatedAt).toBe(result.updatedAt);
    expect(after.psg.injuries).toHaveLength(5);
    const h = after.psg.injuries.find((i) => i.id === "demo-blessure-h")!;
    expect(h).toMatchObject({ status: "available", lastUpdate: "Rétabli (donnée fictive).", player: "Joueur Exemple H", kind: "illness", confirmation: "press" });
    expect(h.history).toHaveLength(1);
    expect(after.psg.injuries.filter((i) => i.id !== h.id)).toEqual(before.psg.injuries.filter((i) => i.id !== h.id));
    for (const key of ["schedule", "importantEmails", "weather", "transport", "news", "technology", "github", "shabbat", "motivation", "anecdote", "joke", "freshness", "sources", "generatedAt", "date"] as const) {
      expect(after[key]).toEqual(before[key]);
    }
    expect({ ...after.psg, injuries: null }).toEqual({ ...before.psg, injuries: null });
  });

  it("ajoute un article avec photographie", async () => {
    const cover = loadExample().news.paris[0].cover;
    const result = await publishArticle(DATE, "paris", article("demo-paris-ajout", { cover, importance: "major" }), "publish-token");
    expect(result).toMatchObject({ ok: true, status: "created" });
    const { briefing, appliedUpdates } = await loaded();
    expect(appliedUpdates[0].note).toBe("article demo-paris-ajout");
    expect(briefing.news.paris.map((a) => a.id)).toEqual(["demo-paris-expo", "demo-paris-piste", "demo-paris-ajout"]);
    expect(briefing.news.paris[2].cover).toEqual(cover);
    expect(briefing.news.world).toHaveLength(3);
    expect(briefing.news.france).toHaveLength(3);
  });

  it("range l'article dans la bonne rubrique (technology, psg) et met à jour un article existant sans le dupliquer", async () => {
    await publishArticle(DATE, "technology", article("demo-tech-ajout"), "test");
    tick();
    await publishArticle(DATE, "psg", article("demo-club-ajout"), "test");
    tick();
    await publishArticle(DATE, "world", article("demo-monde-ocean", { title: "[DÉMO] Titre corrigé" }), "test");
    const { briefing } = await loaded();
    expect(briefing.technology.articles.map((a) => a.id)).toContain("demo-tech-ajout");
    expect(briefing.psg.news.map((a) => a.id)).toContain("demo-club-ajout");
    expect(briefing.news.world).toHaveLength(3);
    expect(briefing.news.world.find((a) => a.id === "demo-monde-ocean")?.title).toBe("[DÉMO] Titre corrigé");
  });

  it("refuse un article invalide (sans source, URL non https) sans rien écrire", async () => {
    const noSource = await publishArticle(DATE, "paris", article("demo-x", { sources: [] }), "test");
    expect(noSource).toMatchObject({ ok: false, status: "invalid" });
    if (!noSource.ok) expect(noSource.errors[0]).toMatch(/^article\.sources : /);
    const http = await publishArticle(DATE, "paris", article("demo-y", { cover: { url: "http://example.com/a.jpg", alt: "Image" } }), "test");
    expect(http).toMatchObject({ ok: false, status: "invalid" });
    expect(updateFiles()).toEqual([]);
  });

  it("ajoute un graphique", async () => {
    const chart = { id: "demo-chart-ajout", type: "line", title: "[DÉMO] Courbe ajoutée", data: [{ label: "A", value: 1 }, { label: "B", value: 3 }], source: { name: "Source de démonstration" }, asOf: "2026-12-21" };
    expect(await publishUpdate(DATE, { technology: { charts: [chart] } }, "test")).toMatchObject({ ok: true, status: "created" });
    const { briefing } = await loaded();
    expect(briefing.technology.charts).toHaveLength(8);
    expect(briefing.technology.charts[7]).toEqual(chart);
    expect(briefing.technology.articles).toHaveLength(2);
    expect(briefing.technology.securityAlerts).toHaveLength(2);
  });

  it("modifie le planning : changement, ajout et suppression par identifiant", async () => {
    const patch = {
      schedule: [
        { id: "demo-rdv", status: "cancelled" },
        { id: "demo-reunion", start: "14:00", end: "15:00", title: "[DÉMO] Réunion ajoutée", category: "work", status: "confirmed" },
        { id: "demo-sport", _delete: true },
      ],
    };
    expect(await publishUpdate(DATE, patch, "test", { note: "planning" })).toMatchObject({ ok: true, status: "created" });
    const { briefing } = await loaded();
    expect(briefing.schedule.map((e) => [e.id, e.status])).toEqual([["demo-travail", "confirmed"], ["demo-rdv", "cancelled"], ["demo-reunion", "confirmed"]]);
    expect(briefing.schedule[1]).toMatchObject({ start: "12:45", end: "13:15", title: "[DÉMO] Rendez-vous d'exemple" });
    expect(JSON.stringify(briefing.schedule)).not.toContain("_delete");
  });

  it("déduplique une même actualisation envoyée deux fois", async () => {
    const patch = { transport: { status: "normal", summary: "[DÉMO] Trafic rétabli.", disruptions: [{ id: "demo-incident-daumesnil", _delete: true }] } };
    const first = await publishUpdate(DATE, patch, "test");
    tick(5000);
    const second = await publishUpdate(DATE, JSON.parse(JSON.stringify(patch)), "test");
    // Même contenu, clés dans un autre ordre.
    const third = await publishUpdate(DATE, { transport: { disruptions: [{ _delete: true, id: "demo-incident-daumesnil" }], summary: "[DÉMO] Trafic rétabli.", status: "normal" } }, "test");
    expect(first).toMatchObject({ ok: true, status: "created" });
    expect(second).toMatchObject({ ok: true, status: "unchanged" });
    expect(third).toMatchObject({ ok: true, status: "unchanged" });
    if (second.ok) expect(second.file).toBe(`data/briefings/${DATE}.json`);
    expect(updateFiles()).toHaveLength(1);
    const { briefing, appliedUpdates } = await loaded();
    expect(appliedUpdates).toHaveLength(1);
    expect(briefing.transport?.status).toBe("normal");
    expect(briefing.transport?.disruptions.map((d) => d.id)).toEqual(["demo-travaux-balard"]);
  });

  it("ne crée aucun fichier pour une actualisation qui ne change rien à l'état servi", async () => {
    const example = loadExample();
    const noop = await publishUpdate(DATE, { greeting: example.greeting, schedule: [{ id: "demo-rdv", status: "tentative" }, { id: "absent", _delete: true }], psg: { injuries: [{ id: "demo-repos-m", kind: "rest" }] } }, "test");
    expect(noop).toEqual({ ok: true, status: "unchanged", date: DATE, updatedAt: "2026-12-21T08:00:00+01:00", file: `data/briefings/${DATE}.json` });
    expect(await publishUpdate(DATE, {}, "test")).toMatchObject({ ok: true, status: "unchanged" });
    expect(updateFiles()).toEqual([]);
  });

  it("renvoyer un patch A après un patch B qui l'a annulé crée un nouveau fichier", async () => {
    const a = { greeting: "Version A" };
    expect(await publishUpdate(DATE, a, "test")).toMatchObject({ ok: true, status: "created" });
    expect(await publishUpdate(DATE, { greeting: "Version B" }, "test")).toMatchObject({ ok: true, status: "created" });
    const again = await publishUpdate(DATE, a, "test");
    expect(again).toMatchObject({ ok: true, status: "created" });
    expect(updateFiles()).toHaveLength(3);
    const { briefing, appliedUpdates } = await loaded();
    expect(appliedUpdates).toHaveLength(3);
    expect(briefing.greeting).toBe("Version A");
  });

  it("applique plusieurs actualisations dans l'ordre chronologique : la dernière l'emporte", async () => {
    await publishUpdate(DATE, { greeting: "Première", motivation: { tip: "Conseil modifié" } }, "test");
    await publishUpdate(DATE, { greeting: "Seconde" }, "test"); // même instant : horodatage décalé d'une seconde
    const { briefing, appliedUpdates } = await loaded();
    expect(appliedUpdates).toHaveLength(2);
    expect(Date.parse(appliedUpdates[1].updatedAt) - Date.parse(appliedUpdates[0].updatedAt)).toBe(1000);
    expect(briefing.greeting).toBe("Seconde");
    expect(briefing.motivation).toEqual({ text: loadExample().motivation.text, tip: "Conseil modifié" });
  });

  it("refuse une actualisation qui rendrait le briefing invalide et n'écrit aucun fichier", async () => {
    const before = (await loaded()).briefing;
    const cases: Array<[unknown, RegExp]> = [
      [{ schedule: [{ id: "demo-incomplet", title: "Sans catégorie ni statut" }] }, /schedule\.3\.category/],
      [{ psg: { injuries: [{ id: "demo-blessure-h", status: "guéri" }] } }, /psg\.injuries\.1\.status/],
      [{ news: { world: [{ id: "demo-monde-sommet", sources: [] }] } }, /news\.world\.0\.sources/],
      [{ news: { paris: [article("demo-monde-sommet")] } }, /identifiant en double « demo-monde-sommet »/],
      [{ transport: { checkedAt: "tout à l'heure" } }, /transport\.checkedAt/],
      [{ greeting: `Mot de passe : ${"Tulipe"}-Verte-42` }, /secret \(mot de passe\)/],
    ];
    for (const [patch, pattern] of cases) {
      const result = await publishUpdate(DATE, patch, "test");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.status).toBe("invalid");
        expect(result.errors.join("\n")).toMatch(pattern);
      }
    }
    expect(updateFiles()).toEqual([]);
    const after = await loaded();
    expect(after.briefing).toEqual(before);
    expect(after.appliedUpdates).toEqual([]);
  });

  it("refuse un corps qui n'est pas un objet et une date mal formée", async () => {
    for (const body of [null, [], "texte", 3]) expect(await publishUpdate(DATE, body, "test")).toMatchObject({ ok: false, status: "invalid" });
    expect(await publishUpdate("21-12-2026", { greeting: "x" }, "test")).toEqual({ ok: false, status: "invalid", errors: ["Date invalide"] });
    expect(await publishUpdate(`..${path.sep}x`, { greeting: "x" }, "test")).toMatchObject({ ok: false, status: "invalid" });
  });

  it("renvoie not-found quand aucun briefing n'existe pour la date", async () => {
    expect(await publishUpdate("2026-12-22", { greeting: "x" }, "test")).toEqual({ ok: false, status: "not-found", errors: ["Aucun briefing publié pour le 2026-12-22"] });
    expect(existsSync(path.join(dir, "updates", "2026-12-22"))).toBe(false);
  });

  it("ignore les clés protégées d'un patch (date, schemaVersion, timezone, generatedAt)", async () => {
    const result = await publishUpdate(DATE, { date: "1999-01-01", schemaVersion: "9.9", timezone: "UTC", generatedAt: "1999-01-01T00:00:00Z", greeting: "Salut" }, "test");
    expect(result).toMatchObject({ ok: true, status: "created", date: DATE });
    const written = JSON.parse(readFileSync(path.join(dir, "updates", DATE, updateFiles()[0]), "utf8"));
    expect(written).toMatchObject({ schemaVersion: "1.0", date: DATE, patch: { greeting: "Salut" } });
    expect(Object.keys(written.patch)).toEqual(["greeting"]);
    const { briefing } = await loaded();
    expect(briefing).toMatchObject({ date: DATE, schemaVersion: "1.0", timezone: "Europe/Paris", generatedAt: "2026-12-21T08:00:00+01:00", greeting: "Salut" });
  });

  it("ignore une actualisation antérieure à une republication complète", async () => {
    const update = await publishUpdate(DATE, { greeting: "Actualisation du matin", psg: { injuries: [{ id: "demo-blessure-h", status: "available" }] } }, "test");
    expect(update).toMatchObject({ ok: true, status: "created" });
    expect((await loaded()).briefing.greeting).toBe("Actualisation du matin");

    tick(60_000);
    const republished = { ...loadExample(), greeting: "Édition de midi", updatedAt: "2026-12-21T12:00:00+01:00" };
    expect(await publishBriefing(republished, "test")).toMatchObject({ ok: true, status: "updated" });

    const { briefing, appliedUpdates, rejectedUpdates } = await loaded();
    expect(updateFiles()).toHaveLength(1); // le fichier reste en place, il n'est simplement plus appliqué
    expect(appliedUpdates).toEqual([]);
    expect(rejectedUpdates).toEqual([]);
    expect(briefing.greeting).toBe("Édition de midi");
    expect(briefing.updatedAt).toBe("2026-12-21T12:00:00+01:00");
    expect(briefing.psg.injuries.find((i) => i.id === "demo-blessure-h")?.status).toBe("doubtful");
  });

  it("une actualisation postérieure à la republication s'applique toujours", async () => {
    await publishBriefing({ ...loadExample(), updatedAt: "2026-12-21T12:00:00+01:00" }, "test");
    vi.setSystemTime(new Date("2026-12-21T12:30:00+01:00"));
    await publishUpdate(DATE, { greeting: "Après midi" }, "test");
    const { briefing, appliedUpdates } = await loaded();
    expect(appliedUpdates).toHaveLength(1);
    expect(briefing.greeting).toBe("Après midi");
  });

  // Non-régression : la déduplication se faisait d'abord sur le hachage du patch parmi tous les fichiers de
  // data/updates/<date>/, y compris ceux rendus inopérants par une republication complète ; le patch renvoyé
  // était alors déclaré « unchanged » sans être appliqué. Elle compare désormais l'état réellement servi.
  it("un patch déjà envoyé, renvoyé après une republication complète, est réappliqué", async () => {
    const patch = { greeting: "Patch à rejouer" };
    await publishUpdate(DATE, patch, "test");
    tick(60_000);
    await publishBriefing({ ...loadExample(), updatedAt: "2026-12-21T12:00:00+01:00" }, "test");
    vi.setSystemTime(new Date("2026-12-21T12:30:00+01:00"));
    const again = await publishUpdate(DATE, patch, "test");
    expect(again).toMatchObject({ ok: true, status: "created" });
    expect((await loaded()).briefing.greeting).toBe("Patch à rejouer");
  });

  it("signale sans bloquer un fichier d'actualisation déposé à la main et invalide", async () => {
    writeUpdateFile(dir, DATE, "100000-json-casse.json", "{ pas du json");
    writeUpdateFile(dir, DATE, "100001-mauvaise-date.json", { schemaVersion: "1.0", date: "2026-12-20", updatedAt: "2026-12-21T10:00:01+01:00", patch: { greeting: "x" } });
    writeUpdateFile(dir, DATE, "100002-rend-invalide.json", { schemaVersion: "1.0", date: DATE, updatedAt: "2026-12-21T10:00:02+01:00", patch: { shabbat: { date: "samedi" } } });
    writeUpdateFile(dir, DATE, "100003-valide.json", { schemaVersion: "1.0", date: DATE, updatedAt: "2026-12-21T10:00:03+01:00", patch: { greeting: "Seule actualisation valide" } });
    writeUpdateFile(dir, DATE, "nom invalide.json", { schemaVersion: "1.0", date: DATE, updatedAt: "2026-12-21T10:00:04+01:00", patch: { greeting: "Jamais lu" } });
    const { briefing, appliedUpdates, rejectedUpdates } = await loaded();
    expect(appliedUpdates.map((u) => u.name)).toEqual(["100003-valide.json"]);
    expect(rejectedUpdates.map((u) => u.name)).toEqual(["100000-json-casse.json", "100001-mauvaise-date.json", "100002-rend-invalide.json"]);
    expect(rejectedUpdates[0].errors[0]).toMatch(/^JSON invalide/);
    expect(rejectedUpdates[2].errors.join("\n")).toMatch(/shabbat\.date/);
    expect(briefing.greeting).toBe("Seule actualisation valide");
    expect(briefing.shabbat?.date).toBe("2026-12-26");
  });
});
