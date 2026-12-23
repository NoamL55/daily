import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getEdition, loadBriefing } from "@/lib/briefings";
import { publicationReport, publicationStatusFile } from "@/lib/publication";
import { salvageBriefing } from "@/lib/schema/salvage";
import { NOW, article, minimalBriefing, useTempData, writeBriefingFile, writeUpdateFile } from "./_helpers";

let dir: string;
let cleanup: () => void;
const D = "2026-12-21";
beforeEach(() => {
  ({ dir, cleanup } = useTempData());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});
const at = (d: string, id: string, title: string, extra = {}) => article(id, { title, sources: [{ name: "Source", url: `https://example.com/${id}` }], ...extra });
const world = (...items: unknown[]) => ({ news: { world: items } });
const update = (date: string, patch: unknown, time = "10:00:00") => ({ schemaVersion: "1.0", date, updatedAt: `${date}T${time}+01:00`, patch });

describe("lecture tolérante d'une édition enregistrée", () => {
  it("un article sans source est écarté et signalé ; le reste est en ligne", async () => {
    writeBriefingFile(dir, D, minimalBriefing(D, world(at(D, "bon", "Un sujet correct"), article("mauvais", { sources: [] }))));
    const e = await getEdition();
    expect(e.isToday).toBe(true);
    expect(e.loaded!.briefing.news.world.map((a) => a.id)).toEqual(["bon"]);
    expect(e.loaded!.removed).toHaveLength(1);
    expect(e.loaded!.removed[0].reason).toMatch(/sources/);
  });
  it("une image mal remplie ne fait pas perdre l'article, une fiabilité inconnue si", () => {
    const r = salvageBriefing(minimalBriefing(D, world(at(D, "a", "Premier", { cover: { url: "pas une adresse" } }), at(D, "b", "Second", { reliability: "certain" }), at(D, "c", "Troisième"))));
    expect(r.ok && r.data.news.world.map((a) => [a.id, a.cover])).toEqual([["a", undefined], ["c", undefined]]);
  });
  it("un identifiant en double garde le premier", () => {
    const r = salvageBriefing(minimalBriefing(D, world(at(D, "a", "Premier"), at(D, "a", "Doublon"))));
    expect(r.ok && r.data.news.world.map((a) => a.title)).toEqual(["Premier"]);
  });
  it("refuse toujours un secret, un en-tête faux et une édition vidée", () => {
    expect(salvageBriefing(minimalBriefing(D, world(at(D, "a", "Titre", { summary: "mot de passe : azertyuiop" })))).ok).toBe(false);
    expect(salvageBriefing({ ...minimalBriefing(D, world(at(D, "a", "Titre"))), status: "publié" }).ok).toBe(false);
    expect(salvageBriefing(minimalBriefing(D, world(article("a", { sources: [] })))).ok).toBe(false);
  });
  it("accepte un fichier entouré d'un bloc de code et précédé d'un BOM", async () => {
    writeBriefingFile(dir, D, "\uFEFF```json\n" + JSON.stringify(minimalBriefing(D, { greeting: "Bonjour" })) + "\n```\n");
    expect((await loadBriefing(D))?.ok).toBe(true);
  });
  it("une actualisation mal remplie n'efface jamais un article déjà en ligne", async () => {
    writeBriefingFile(dir, D, minimalBriefing(D, world(at(D, "a", "En ligne"))));
    writeUpdateFile(dir, D, "a.json", update(D, world({ id: "a", sources: [] })));
    writeUpdateFile(dir, D, "b.json", update(D, world(at(D, "neuf", "Ajout correct"), article("casse", { sources: [] })), "11:00:00"));
    const r = await loadBriefing(D);
    expect(r?.ok && r.value.briefing.news.world.map((a) => a.id)).toEqual(["a", "neuf"]);
    expect(r?.ok && r.value.rejectedUpdates.map((u) => u.name)).toEqual(["a.json"]);
  });
  it("une rubrique enregistrée à la même heure que le fichier du jour est prise en compte", async () => {
    writeBriefingFile(dir, D, minimalBriefing(D, { greeting: "Bonjour" }));
    writeUpdateFile(dir, D, "psg.json", update(D, { psg: { news: [at(D, "p", "PSG")] } }, "08:00:00"));
    const r = await loadBriefing(D);
    expect(r?.ok && r.value.briefing.psg.news).toHaveLength(1);
  });
});

describe("modèles donnés à ChatGPT (docs/modele)", () => {
  it("l'édition minimale puis chaque rubrique s'affichent, sans rien écarter ni refuser", async () => {
    const day = "2027-01-08";
    vi.setSystemTime(new Date(`${day}T09:00:00+01:00`));
    const model = (name: string) => readFileSync(path.join(process.cwd(), "docs", "modele", `${name}.json`), "utf8");
    writeBriefingFile(dir, day, model("edition"));
    expect((await publicationReport(day)).online).toBe(true);
    for (const [i, name] of ["actualites", "psg", "tech", "jeux", "innovations", "fin"].entries()) writeUpdateFile(dir, day, `07${i}000-${name}.json`, model(name));
    const r = await publicationReport(day);
    expect(r).toMatchObject({ valid: true, online: true, errors: [], removed: [], repeats: [] });
    expect([r.updates.applied.length, r.updates.rejected, r.updates.ignored]).toEqual([6, [], []]);
    expect(Object.fromEntries(r.sections.map((s) => [s.key, s.count]))).toMatchObject({ news: 2, psg: 1, technology: 1, gaming: 1, darsInnovations: 2, motivation: 1, anecdote: 1 });
  });
});

describe("trois journées fictives consécutives", () => {
  it("chaque édition apparaît seule, les anciennes restent, les sujets ne se répètent pas", async () => {
    writeBriefingFile(dir, "2026-12-21", minimalBriefing("2026-12-21", world(at(D, "j1", "La sonde Orion quitte son orbite lunaire"))));
    expect((await getEdition()).loaded!.briefing.news.world.map((a) => a.id)).toEqual(["j1"]);

    vi.setSystemTime(new Date("2026-12-22T09:00:00+01:00"));
    expect(await getEdition()).toMatchObject({ isToday: false, today: "2026-12-22" });
    writeBriefingFile(dir, "2026-12-22", minimalBriefing("2026-12-22", world(at(D, "autre-id", "La sonde Orion quitte son orbite lunaire"), at(D, "j2", "Un pont rouvre après travaux"))));
    const two = await getEdition();
    expect(two.isToday).toBe(true);
    expect(two.loaded!.briefing.news.world.map((a) => a.id)).toEqual(["j2"]);
    expect(two.repeats).toMatchObject([{ id: "autre-id", why: "titre", previous: { date: "2026-12-21" } }]);

    vi.setSystemTime(new Date("2026-12-23T09:00:00+01:00"));
    writeBriefingFile(dir, "2026-12-23", minimalBriefing("2026-12-23", world(at(D, "j1", "La sonde Orion quitte son orbite lunaire", { followUp: { change: "La sonde est revenue sur Terre.", since: "2026-12-21" } }))));
    const three = await getEdition();
    expect(three.loaded!.briefing.news.world.map((a) => a.id)).toEqual(["j1"]);
    expect(three.editions).toEqual(["2026-12-23", "2026-12-22", "2026-12-21"]);
    expect((await getEdition("2026-12-21")).loaded!.briefing.news.world.map((a) => a.id)).toEqual(["j1"]);
    // Le fichier publié garde tout : seul l'affichage du jour écarte la répétition.
    expect(JSON.parse(readFileSync(path.join(dir, "briefings", "2026-12-22.json"), "utf8")).news.world).toHaveLength(2);
  });
});

describe("état de publication", () => {
  it("distingue enregistrée, valide et en ligne", async () => {
    expect(await publicationReport()).toMatchObject({ recorded: false, valid: false, online: false });
    writeBriefingFile(dir, D, "{ cassé");
    expect(await publicationReport()).toMatchObject({ recorded: true, valid: false, online: false });
    writeBriefingFile(dir, D, minimalBriefing(D, { status: "draft", greeting: "Bonjour" }));
    expect(await publicationReport()).toMatchObject({ recorded: true, valid: true, online: false, draft: true });
    writeBriefingFile(dir, D, minimalBriefing(D, { greeting: "Bonjour" }));
    expect(await publicationReport()).toMatchObject({ recorded: true, valid: true, online: true });
  });
  it("des actualisations sans fichier du jour sont expliquées", async () => {
    writeUpdateFile(dir, D, "psg.json", update(D, { greeting: "x" }));
    expect((await publicationReport()).errors[0]).toMatch(/briefings\/2026-12-21\.json manque/);
  });
  it("le fichier pour ChatGPT contient la mémoire des sujets, sans agenda ni mail, et ne change pas sans raison", async () => {
    writeBriefingFile(dir, D, minimalBriefing(D, { ...world(at(D, "a", "Sujet du jour")), importantEmails: [{ id: "m", from: "Expéditeur secret", subject: "Objet privé", summary: "x", priority: "high" }] }));
    const a = await publicationStatusFile();
    const file = JSON.parse(a.json);
    expect(file.edition).toMatchObject({ enregistree: true, valide: true, enLigne: true });
    expect(file.memoire.sujets).toMatchObject([{ id: "a", titre: "Sujet du jour" }]);
    expect(a.json).not.toMatch(/Expéditeur secret|Objet privé/);
    vi.setSystemTime(new Date(NOW.getTime() + 60_000));
    expect((await publicationStatusFile()).key).toBe(a.key);
  });
});
