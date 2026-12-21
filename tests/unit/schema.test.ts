import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BriefingSchema, ChartTypeSchema, SCHEMA_VERSION, SECTION_KEYS, type Block, type Chart } from "@/lib/schema/briefing";
import { migrate } from "@/lib/schema/migrate";
import { findSecrets, parseJson, validateBriefing, validateUpdate } from "@/lib/schema/validate";
import { LINE8 } from "@/lib/line8";
import { weekdayOf } from "@/lib/time";
import { buildSchemas, serialize } from "../../scripts/build-schema";
import { article, loadExample, minimalBriefing } from "./_helpers";

function expectInvalid(input: unknown, pattern: RegExp) {
  const result = validateBriefing(input);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.errors.join("\n")).toMatch(pattern);
}

describe("examples/briefing.example.json", () => {
  const raw = loadExample();
  const result = validateBriefing(raw);
  if (!result.ok) throw new Error(`Exemple invalide :\n${result.errors.join("\n")}`);
  const b = result.data;
  const articles = [...b.news.world, ...b.news.france, ...b.news.paris, ...b.technology.articles, ...b.psg.news, ...b.gaming.articles, ...b.gameDevelopment.articles];
  const blocks: Block[] = articles.flatMap((a) => a.blocks);
  const charts: Chart[] = [...b.technology.charts, ...b.psg.statistics, ...b.gaming.charts, ...b.gameDevelopment.charts, ...blocks.flatMap((x) => (x.type === "chart" ? [x.chart] : []))];

  it("est valide, marqué démo, daté du lundi 21 décembre 2026", () => {
    expect(b.demo).toBe(true);
    expect(b.schemaVersion).toBe(SCHEMA_VERSION);
    expect(b.date).toBe("2026-12-21");
    expect(weekdayOf(b.date)).toBe(1);
    expect(raw.generatedAt).toBe("2026-12-21T08:00:00+01:00");
    expect(raw.updatedAt).toBe("2026-12-21T08:00:00+01:00");
    expect(b.status).toBe("published");
  });

  it("n'est pas modifié par la validation (aucune clé inconnue supprimée, aucun défaut manquant)", () => {
    expect(JSON.parse(JSON.stringify(b))).toEqual(raw);
  });

  it("couvre les onze types de blocs", () => {
    expect([...new Set(blocks.map((x) => x.type))].sort()).toEqual(["alert", "chart", "gallery", "image", "list", "quote", "stat", "table", "text", "timeline", "video"]);
  });

  it("couvre les douze types de graphiques", () => {
    expect([...new Set(charts.map((c) => c.type))].sort()).toEqual([...ChartTypeSchema.options].sort());
  });

  it("remplit toutes les rubriques", () => {
    expect(b.schedule.length).toBeGreaterThanOrEqual(3);
    expect(b.importantEmails.map((m) => m.state).sort()).toEqual(["action", "info", "resolved", "urgent", "waiting"]);
    expect(b.weather?.summary).toBeTruthy();
    for (const list of [b.news.world, b.news.france, b.news.paris]) expect(list.length).toBeGreaterThanOrEqual(2);
    expect(articles.filter((a) => a.importance === "lead")).toHaveLength(1);
    expect(articles.some((a) => a.id === b.headlineArticleId)).toBe(true);
    for (const list of [b.technology.articles, b.technology.modelComparisons, b.technology.charts, b.technology.securityAlerts, b.technology.repositories]) expect(list.length).toBeGreaterThan(0);
    expect(b.github?.repositories.length).toBeGreaterThan(0);
    expect(b.psg.matches.length).toBeGreaterThanOrEqual(5);
    expect(b.psg.matches.some((m) => m.status === "finished" && m.score && m.stats?.length)).toBe(true);
    expect(b.psg.matches.some((m) => m.status === "scheduled")).toBe(true);
    expect(b.psg.matches.find((m) => m.lineup)?.lineup?.players).toHaveLength(11);
    for (const list of [b.psg.news, b.psg.standings, b.psg.statistics, b.psg.players, b.psg.press]) expect(list.length).toBeGreaterThan(0);
    expect(b.shabbat).not.toBeNull();
    expect(weekdayOf(b.shabbat!.date)).toBe(6);
    expect(b.motivation?.text).toBeTruthy();
    expect(b.anecdote?.source.url).toMatch(/^https:\/\//);
    expect(b.joke?.id).toBeTruthy();
    expect(Object.keys(b.freshness).sort()).toEqual([...SECTION_KEYS].sort());
    expect(b.sources.length).toBeGreaterThan(0);
  });

  it("couvre les cinq états de blessure et distingue une mise au repos", () => {
    expect(b.psg.injuries).toHaveLength(5);
    expect(b.psg.injuries.map((i) => i.status).sort()).toEqual(["available", "doubtful", "out", "recovering", "unknown"]);
    expect(b.psg.injuries.filter((i) => i.kind === "rest")).toHaveLength(1);
  });

  it("place la perturbation sur des stations réelles de la ligne 8", () => {
    expect(b.transport?.line).toBe("8");
    expect(b.transport?.disruptions.length).toBeGreaterThan(0);
    for (const d of b.transport!.disruptions) {
      expect(LINE8 as readonly string[]).toContain(d.from);
      expect(LINE8 as readonly string[]).toContain(d.to);
    }
    expect(b.transport!.disruptions.some((d) => d.impactOnTrip !== "none")).toBe(true);
  });

  it("identifie clairement les données fictives", () => {
    for (const a of articles) {
      expect(a.title.startsWith("[DÉMO] ")).toBe(true);
      for (const s of a.sources) expect(s.name).toBe("Source de démonstration");
    }
    for (const alert of b.technology.securityAlerts) expect(alert.cve).toMatch(/^CVE-0000-/);
    const text = JSON.stringify(raw);
    expect(text).not.toMatch(/gaza/i);
    expect(text).not.toMatch(/Paris Saint-Germain|\bPSG\b/);
    expect(findSecrets(text)).toEqual([]);
  });

  it("n'utilise que des photographies Wikimedia Commons entièrement créditées", () => {
    const images: Array<Record<string, unknown>> = [];
    JSON.stringify(raw, (_key, value) => {
      if (value && typeof value === "object" && typeof value.alt === "string" && typeof value.url === "string") images.push(value);
      return value;
    });
    expect(images.length).toBeGreaterThanOrEqual(5);
    for (const image of images) {
      expect(image.url).toMatch(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//);
      expect(image.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      for (const key of ["alt", "caption", "credit", "license"]) expect(String(image[key] ?? "").length).toBeGreaterThan(3);
    }
  });
});

describe("validateBriefing : rejets", () => {
  it("accepte un briefing minimal et applique les valeurs par défaut", () => {
    const result = validateBriefing(minimalBriefing());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.timezone).toBe("Europe/Paris");
    expect(result.data.status).toBe("published");
    expect(result.data.schedule).toEqual([]);
    expect(result.data.news).toEqual({ world: [], france: [], paris: [] });
    expect(result.data.shabbat).toBeNull();
    expect(result.data.psg.injuries).toEqual([]);
  });

  it.each(["21/12/2026", "2026-12-21T08:00:00", "2026-1-5", "", 20261221])("refuse la date mal formée %j", (date) => {
    expectInvalid(minimalBriefing("2026-12-21", { date }), /^date : /m);
  });

  it("refuse une date-heure illisible", () => {
    expectInvalid(minimalBriefing("2026-12-21", { updatedAt: "hier matin" }), /updatedAt : Date-heure ISO 8601 attendue/);
  });

  it.each(["http://example.com/a.jpg", "javascript:alert(1)", "//example.com/a.jpg", "data:image/png;base64,AAAA", "ftp://example.com/a"])("refuse l'URL non https %s", (url) => {
    expectInvalid(minimalBriefing("2026-12-21", { news: { world: [article("a1", { cover: { url, alt: "Texte alternatif" } })] } }), /news\.world\.0\.cover\.url : URL https:\/\/ attendue/);
    expectInvalid(minimalBriefing("2026-12-21", { news: { world: [article("a1", { sources: [{ name: "Source", url }] })] } }), /sources\.0\.url : URL https:\/\/ attendue/);
  });

  it("refuse une image sans texte alternatif", () => {
    expectInvalid(minimalBriefing("2026-12-21", { news: { world: [article("a1", { cover: { url: "https://example.com/a.jpg" } })] } }), /news\.world\.0\.cover\.alt/);
  });

  it("refuse un identifiant d'article en double, même entre deux rubriques", () => {
    expectInvalid(minimalBriefing("2026-12-21", { news: { world: [article("doublon")], paris: [article("doublon")] } }), /articles : identifiant en double « doublon »/);
    expectInvalid(minimalBriefing("2026-12-21", { news: { world: [article("doublon")] }, psg: { news: [article("doublon")] } }), /identifiant en double « doublon »/);
  });

  it("refuse un identifiant en double dans le planning, les mails et les blessures", () => {
    const event = { id: "e1", title: "Événement", category: "work", status: "confirmed" };
    expectInvalid(minimalBriefing("2026-12-21", { schedule: [event, event] }), /schedule : identifiant en double « e1 »/);
    const mail = { id: "m1", from: "a@example.com", subject: "Sujet", date: "2026-12-21T07:00:00+01:00", summary: "", state: "info" };
    expectInvalid(minimalBriefing("2026-12-21", { importantEmails: [mail, mail] }), /importantEmails : identifiant en double « m1 »/);
    const injury = { id: "i1", player: "Joueur Exemple A", lastUpdate: "Test", status: "out", confirmation: "official", source: { name: "Source de démonstration" } };
    expectInvalid(minimalBriefing("2026-12-21", { psg: { injuries: [injury, injury] } }), /psg\.injuries : identifiant en double « i1 »/);
  });

  it("refuse un identifiant qui n'est pas stable", () => {
    expectInvalid(minimalBriefing("2026-12-21", { news: { world: [article("avec espace")] } }), /news\.world\.0\.id : Identifiant stable/);
  });

  it("refuse un article sans source", () => {
    expectInvalid(minimalBriefing("2026-12-21", { news: { france: [article("a1", { sources: [] })] } }), /news\.france\.0\.sources/);
    const noSources = article("a2");
    delete noSources.sources;
    expectInvalid(minimalBriefing("2026-12-21", { technology: { articles: [noSources] } }), /technology\.articles\.0\.sources/);
  });

  it("refuse un graphique sans source ni date de référence", () => {
    expectInvalid(minimalBriefing("2026-12-21", { technology: { charts: [{ id: "c1", type: "bar", title: "Graphique", data: [] }] } }), /technology\.charts\.0\.source[\s\S]*technology\.charts\.0\.asOf/);
  });

  it("refuse un type de bloc, un état de blessure ou un état de transport inconnu", () => {
    expectInvalid(minimalBriefing("2026-12-21", { news: { world: [article("a1", { blocks: [{ type: "script", text: "x" }] })] } }), /news\.world\.0\.blocks\.0/);
    expectInvalid(minimalBriefing("2026-12-21", { transport: { status: "parfait", checkedAt: "2026-12-21T07:00:00+01:00" } }), /transport\.status/);
    expectInvalid(minimalBriefing("2026-12-21", { transport: { status: "normal" } }), /transport\.checkedAt/);
  });

  it("refuse autre chose qu'un objet", () => {
    for (const input of [null, undefined, "texte", 42, []]) expect(validateBriefing(input).ok).toBe(false);
  });

  it("limite le nombre d'erreurs renvoyées à 40", () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ id: `e${i}` }));
    const result = validateBriefing(minimalBriefing("2026-12-21", { schedule: many }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toHaveLength(40);
  });
});

describe("détection de secrets", () => {
  // Les faux secrets sont assemblés à l'exécution pour ne pas ressembler à de vrais secrets dans le dépôt.
  const githubToken = `ghp_${"aB3".repeat(12)}`;
  const withText = (text: string) => minimalBriefing("2026-12-21", { importantEmails: [{ id: "m1", from: "a@example.com", subject: "Sujet", date: "2026-12-21T07:00:00+01:00", summary: text, state: "info" }] });

  it("refuse un jeton GitHub", () => {
    expectInvalid(withText(`Le jeton est ${githubToken}`), /semble contenir un secret \(jeton GitHub\)/);
    expectInvalid(withText(`github_pat_${"x1_".repeat(12)}`), /jeton GitHub/);
  });

  it("refuse un code de vérification", () => {
    expectInvalid(withText("Votre code de vérification est 482913."), /semble contenir un secret \(code de vérification\)/);
    expectInvalid(withText("Your verification code: 48291"), /code de vérification/);
    expectInvalid(withText("Code de sécurité : 12345678"), /code de vérification/);
    expectInvalid(withText("OTP = 482913"), /code de vérification/);
  });

  it("refuse un mot de passe", () => {
    expectInvalid(withText("Mot de passe : Tulipe-Verte-42"), /semble contenir un secret \(mot de passe\)/);
    expectInvalid(withText("pwd=exemple1234"), /mot de passe/);
    expectInvalid(withText("password: exemple1234"), /mot de passe/);
  });

  it("refuse une clé d'API, un jeton JWT et un IBAN complet", () => {
    expect(findSecrets(`sk-${"k9".repeat(15)}`)).toEqual(["clé d'API"]);
    expect(findSecrets(`eyJ${"a".repeat(12)}.${"b".repeat(12)}.${"c".repeat(12)}`)).toEqual(["jeton JWT"]);
    expect(findSecrets(`FR76 ${"0000 ".repeat(5)}000`)).toContain("IBAN complet");
  });

  it("refuse un numéro de carte bancaire accompagné de son contexte", () => {
    expect(findSecrets(`${"0000 ".repeat(3)}0000`)).toEqual(["numéro de carte bancaire"]);
    expect(findSecrets(`${"0000-".repeat(3)}0000`)).toEqual(["numéro de carte bancaire"]);
    expect(findSecrets(`n° ${"0".repeat(16)} à noter`)).toEqual(["numéro de carte bancaire"]);
  });

  // Non-régression : une garde contre les montants décimaux laissait passer un numéro placé en fin de phrase.
  it("détecte un numéro à 16 chiffres contigus suivi d'un point final", () => {
    expect(findSecrets(`Numéro : ${"0".repeat(16)}.`)).toEqual(["numéro de carte bancaire"]);
  });

  it("ne signale pas un texte ordinaire qui parle de sécurité", () => {
    expect(findSecrets("Pensez à changer votre mot de passe régulièrement. Un code de vérification vous sera envoyé.")).toEqual([]);
    expect(findSecrets("Match le 2026-12-21 à 21:00, 48 000 spectateurs, CVE-0000-00001")).toEqual([]);
    expect(findSecrets("Le mot de passe est obligatoire. Password is required. Mot de passe : voir le coffre.".replace(" : voir le coffre", " oublié ?"))).toEqual([]);
    expect(findSecrets("Le code de vérification 2026 du concours ; code de confirmation envoyé en 2027 ; OTP : 1234.")).toEqual([]);
    expect(findSecrets("Identifiant 12345678901234567 ; budget de 123 456 789,50 € ; tél. 01 23 45 67 89 ; 2026-12-21T08:00:00")).toEqual([]);
    expect(validateBriefing(withText("Le mot de passe est obligatoire pour l'espace élève (rappel de l'année 2026).")).ok).toBe(true);
  });

  it("refuse aussi un secret dans une actualisation partielle", () => {
    const result = validateUpdate({ schemaVersion: "1.0", date: "2026-12-21", updatedAt: "2026-12-21T09:00:00+01:00", patch: { greeting: `Jeton ${githubToken}` } });
    expect(result).toEqual({ ok: false, errors: ["Contenu refusé : semble contenir un secret (jeton GitHub)"] });
  });
});

describe("validateUpdate", () => {
  const base = { schemaVersion: "1.0", date: "2026-12-21", updatedAt: "2026-12-21T09:00:00+01:00", patch: { greeting: "Bonjour" } };
  it("accepte une actualisation bien formée, avec ou sans note", () => {
    expect(validateUpdate(base).ok).toBe(true);
    expect(validateUpdate({ ...base, note: "Correction" }).ok).toBe(true);
  });
  it("refuse une clé inconnue, un patch absent ou qui n'est pas un objet, une mauvaise version", () => {
    expect(validateUpdate({ ...base, greeting: "hors patch" }).ok).toBe(false);
    expect(validateUpdate({ ...base, patch: undefined }).ok).toBe(false);
    expect(validateUpdate({ ...base, patch: [] }).ok).toBe(false);
    expect(validateUpdate({ ...base, schemaVersion: "0.9" }).ok).toBe(false);
    expect(validateUpdate({ ...base, date: "21-12-2026" }).ok).toBe(false);
  });
});

describe("migration", () => {
  it("fait passer un briefing 0.9 (technology en tableau) au schéma 1.0", () => {
    const old = minimalBriefing("2026-12-21", { schemaVersion: "0.9", technology: [article("tech-1"), article("tech-2")] });
    const migrated = migrate(old) as Record<string, unknown>;
    expect(migrated.schemaVersion).toBe("1.0");
    expect(migrated.technology).toEqual({ articles: old.technology });
    expect(old.schemaVersion).toBe("0.9"); // l'entrée n'est pas modifiée
    const result = validateBriefing(old);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.schemaVersion).toBe("1.0");
    expect(result.data.technology.articles.map((a) => a.id)).toEqual(["tech-1", "tech-2"]);
    expect(result.data.technology.charts).toEqual([]);
  });

  it("conserve un objet technology déjà au bon format en 0.9", () => {
    const result = validateBriefing(minimalBriefing("2026-12-21", { schemaVersion: "0.9", technology: { articles: [article("tech-1")] } }));
    expect(result.ok && result.data.technology.articles).toHaveLength(1);
  });

  it("accepte la version « 1 » et refuse une version inconnue avec un message clair", () => {
    expect(validateBriefing(minimalBriefing("2026-12-21", { schemaVersion: "1" })).ok).toBe(true);
    expectInvalid(minimalBriefing("2026-12-21", { schemaVersion: "7.3" }), /^schemaVersion : /m);
    const noVersion = minimalBriefing();
    delete noVersion.schemaVersion;
    expectInvalid(noVersion, /^schemaVersion : /m);
  });

  it("laisse passer sans erreur ce qui n'est pas un objet", () => {
    expect(migrate(null)).toBeNull();
    expect(migrate("x")).toBe("x");
    const list = [1];
    expect(migrate(list)).toBe(list);
  });
});

describe("parseJson", () => {
  it("renvoie les données ou une erreur lisible", () => {
    expect(parseJson('{"a":1}')).toEqual({ ok: true, data: { a: 1 } });
    const bad = parseJson("{a:1");
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toMatch(/^JSON invalide : /);
  });
});

describe("JSON Schema généré (docs/)", () => {
  const { briefing, update, innovations } = buildSchemas();
  it("est à jour par rapport au schéma zod (sinon : npm run schema:build)", () => {
    expect(readFileSync(path.join(process.cwd(), "docs", "briefing.schema.json"), "utf8")).toBe(serialize(briefing));
    expect(readFileSync(path.join(process.cwd(), "docs", "briefing-update.schema.json"), "utf8")).toBe(serialize(update));
    expect(readFileSync(path.join(process.cwd(), "docs", "innovations.schema.json"), "utf8")).toBe(serialize(innovations));
  });
  it("porte un $id, un titre, une description et les champs obligatoires", () => {
    expect(briefing.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(briefing.$id).toBe("urn:daily:schema:briefing:1.0");
    expect(update.$id).toBe("urn:daily:schema:briefing-update:1.0");
    expect(innovations.$id).toBe("urn:daily:schema:innovations:1.0");
    expect((innovations.required as string[]).sort()).toEqual(["project", "schemaVersion", "updatedAt"]);
    for (const key of ["gaming", "gameDevelopment", "darsInnovations", "lastSunInnovations"]) expect(briefing.properties).toHaveProperty(key);
    for (const s of [briefing, update, innovations]) {
      expect(typeof s.title).toBe("string");
      expect(typeof s.description).toBe("string");
      expect(s.type).toBe("object");
    }
    expect((briefing.required as string[]).sort()).toEqual(["date", "generatedAt", "schemaVersion", "updatedAt"]);
    expect(Object.keys(briefing.properties as object)).toEqual(Object.keys(BriefingSchema.shape));
    expect(update.additionalProperties).toBe(false);
    expect((update.required as string[]).sort()).toEqual(["date", "patch", "schemaVersion", "updatedAt"]);
  });
});
