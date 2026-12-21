import { z } from "zod";

/**
 * Schéma versionné d'un briefing DAILY.
 * Source unique de vérité : le JSON Schema (docs/briefing.schema.json) est généré depuis ce fichier.
 */

export const SCHEMA_VERSION = "1.0";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date attendue au format AAAA-MM-JJ");
const isoDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Date-heure ISO 8601 attendue");
const id = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9][a-z0-9._-]*$/i, "Identifiant stable : lettres, chiffres, tirets, points");
const httpsUrl = z.string().refine((v) => /^https:\/\//i.test(v), "URL https:// attendue");
const text = z.string().max(20000);

/* ---------- Briques communes ---------- */

export const ConfirmationSchema = z
  .enum(["official", "press", "rumor", "unconfirmed"])
  .describe("official = communiqué officiel ; press = journaliste fiable ; rumor = rumeur ; unconfirmed = non confirmé");

export const SourceSchema = z.object({
  name: z.string().min(1).max(200),
  url: httpsUrl.optional(),
  kind: ConfirmationSchema.optional(),
  publishedAt: isoDateTime.optional(),
  checkedAt: isoDateTime.optional(),
});

export const ImageSchema = z.object({
  url: httpsUrl,
  alt: z.string().min(1).max(400).describe("Texte alternatif, obligatoire"),
  caption: z.string().max(600).optional(),
  credit: z.string().max(300).optional().describe("Auteur / crédit photo"),
  source: z.string().max(600).optional().describe("Page d'origine de l'image"),
  license: z.string().max(200).optional().describe("Licence ou conditions (ex. CC BY-SA 4.0)"),
  kind: z
    .enum(["photo", "illustration", "logo", "screenshot", "official"])
    .optional()
    .describe("photo = photo de l'événement ; illustration = montre le sujet, pas l'événement (affiché comme tel) ; logo ; screenshot = capture officielle ; official = visuel officiel d'un éditeur"),
});

/** Illustration à trouver automatiquement par le site (Wikipédia ou Commons), avec licence et auteur. */
export const IllustrationSchema = z
  .object({
    wikipedia: z.string().min(1).max(200).optional().describe("Article Wikipédia dont reprendre l'image principale : « fr:Eurostar », « en:Parc des Princes ». Sans préfixe = Wikipédia en français."),
    commons: z.string().min(1).max(250).optional().describe("Nom exact d'un fichier Wikimedia Commons : « File:Parc des Princes 2019.jpg »"),
  })
  .refine((v) => v.wikipedia || v.commons, "Indiquer wikipedia ou commons");

export const ChartTypeSchema = z.enum([
  "line",
  "area",
  "bar",
  "horizontal-bar",
  "stacked-bar",
  "comparison",
  "pie",
  "sparkline",
  "progress",
  "table",
  "stat-cards",
  "timeline",
]);

const scalar = z.union([z.string(), z.number(), z.null()]);

export const ChartSchema = z.object({
  id,
  type: ChartTypeSchema,
  title: z.string().min(1).max(200),
  description: z.string().max(600).optional(),
  unit: z.string().max(30).optional().describe("Unité affichée (%, °C, M€, buts…)"),
  xKey: z.string().max(60).optional().describe("Clé de l'axe des catégories dans data (défaut : 'label')"),
  series: z
    .array(
      z.object({
        key: z.string().min(1).max(60),
        label: z.string().min(1).max(120),
        color: z.string().max(30).optional(),
      }),
    )
    .max(12)
    .optional()
    .describe("Séries numériques à tracer. Défaut : une série 'value'."),
  data: z.array(z.record(z.string(), scalar)).max(500).describe("Lignes de données réelles et sourcées"),
  max: z.number().optional().describe("Valeur maximale pour les indicateurs de progression"),
  source: SourceSchema.describe("Source obligatoire : jamais de données inventées"),
  asOf: z.string().max(40).describe("Date de référence des données"),
});

/* ---------- Blocs éditoriaux ---------- */

export const BlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: text.describe("Paragraphes séparés par une ligne vide. **gras** et [lien](https://…) acceptés.") }),
  z.object({ type: z.literal("image"), image: ImageSchema }),
  z.object({ type: z.literal("gallery"), images: z.array(ImageSchema).min(1).max(24) }),
  z.object({ type: z.literal("chart"), chart: ChartSchema }),
  z.object({
    type: z.literal("table"),
    caption: z.string().max(300).optional(),
    columns: z.array(z.string().max(120)).min(1).max(12),
    rows: z.array(z.array(scalar).max(12)).max(200),
    source: SourceSchema.optional(),
  }),
  z.object({ type: z.literal("quote"), text: z.string().min(1).max(2000), author: z.string().max(200), role: z.string().max(200).optional(), source: SourceSchema.optional() }),
  z.object({ type: z.literal("stat"), label: z.string().max(200), value: z.string().max(60), unit: z.string().max(30).optional(), delta: z.string().max(60).optional(), source: SourceSchema.optional() }),
  z.object({ type: z.literal("video"), url: httpsUrl, title: z.string().max(300), provider: z.string().max(60).optional() }),
  z.object({ type: z.literal("alert"), level: z.enum(["info", "warning", "critical"]), title: z.string().max(200), text: z.string().max(2000).optional() }),
  z.object({
    type: z.literal("timeline"),
    title: z.string().max(200).optional(),
    events: z.array(z.object({ date: z.string().max(40), title: z.string().max(300), text: z.string().max(2000).optional() })).min(1).max(60),
  }),
  z.object({ type: z.literal("list"), ordered: z.boolean().optional(), items: z.array(z.string().max(1000)).min(1).max(60) }),
]);

export const ArticleSchema = z.object({
  id,
  title: z.string().min(1).max(300),
  subtitle: z.string().max(500).optional(),
  category: z.string().max(60).optional().describe("Sous-catégorie libre (ex. 'Nouveaux modèles IA', 'Mercato')"),
  importance: z.enum(["lead", "major", "standard", "brief"]).default("standard"),
  urgent: z.boolean().optional(),
  confirmation: ConfirmationSchema.optional(),
  summary: z.string().min(1).max(1500),
  cover: ImageSchema.optional(),
  illustration: IllustrationSchema.optional().describe("Si aucune photo autorisée de l'événement : sujet à illustrer, résolu par le site avec licence et crédit"),
  blocks: z.array(BlockSchema).max(80).default([]),
  context: text.optional(),
  consequences: text.optional(),
  keyFigures: z.array(z.object({ label: z.string().max(200), value: z.string().max(60) })).max(12).optional(),
  tags: z.array(z.string().max(40)).max(12).optional(),
  related: z.array(id).max(8).optional().describe("Identifiants d'articles associés"),
  sources: z.array(SourceSchema).min(1).describe("Au moins une source consultable"),
  publishedAt: isoDateTime.optional(),
  checkedAt: isoDateTime.optional(),
});

/* ---------- Rubriques ---------- */

export const ScheduleEventSchema = z.object({
  id,
  start: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("HH:MM, heure de Paris. Absent si l'horaire n'est pas connu."),
  end: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  title: z.string().min(1).max(200),
  location: z.string().max(200).optional(),
  category: z.enum(["work", "school", "rest", "appointment", "personal", "other"]),
  priority: z.enum(["low", "normal", "high"]).optional(),
  description: z.string().max(1000).optional(),
  status: z
    .enum(["confirmed", "assumed", "tentative", "cancelled"])
    .describe("assumed = horaire habituel non vérifié : ne jamais le présenter comme confirmé"),
});

export const EmailSchema = z.object({
  id,
  from: z.string().min(1).max(200),
  subject: z.string().min(1).max(300),
  date: isoDateTime,
  summary: z.string().max(1500),
  priority: z.enum(["low", "normal", "high"]).optional(),
  action: z.string().max(500).optional(),
  deadline: z.string().max(60).optional(),
  state: z.enum(["urgent", "action", "waiting", "info", "resolved"]),
  gmailUrl: httpsUrl.optional(),
});

export const WeatherNoteSchema = z.object({
  summary: z.string().max(800).optional(),
  advice: z.string().max(800).optional().describe("Conseil vestimentaire"),
  alert: z.string().max(500).optional(),
  checkedAt: isoDateTime.optional(),
  sources: z.array(SourceSchema).optional(),
});

export const TransportSchema = z.object({
  line: z.string().max(10).default("8"),
  status: z
    .enum(["normal", "disrupted", "interrupted", "works", "unknown"])
    .describe("unknown si aucune information récente ne confirme l'état"),
  summary: z.string().max(800).optional(),
  checkedAt: isoDateTime.describe("Heure de la dernière vérification réelle"),
  disruptions: z
    .array(
      z.object({
        id,
        title: z.string().max(300),
        description: z.string().max(2000).optional(),
        kind: z.enum(["incident", "works", "strike", "other"]).optional(),
        severity: z.enum(["info", "minor", "major", "blocking"]),
        from: z.string().max(120).optional().describe("Première station concernée (nom exact ligne 8)"),
        to: z.string().max(120).optional().describe("Dernière station concernée"),
        start: z.string().max(60).optional(),
        end: z.string().max(60).optional(),
        impactOnTrip: z.enum(["none", "partial", "blocking"]).describe("Impact sur le trajet habituel du propriétaire"),
      }),
    )
    .default([]),
  alternatives: z.array(z.string().max(500)).optional(),
  sources: z.array(SourceSchema).default([]),
});

const TeamSchema = z.object({ name: z.string().min(1).max(80), short: z.string().max(5).optional(), logo: ImageSchema.optional() });

export const MatchSchema = z.object({
  id,
  competition: z.string().max(120),
  round: z.string().max(120).optional(),
  kickoff: isoDateTime,
  venue: z.string().max(200).optional(),
  home: TeamSchema,
  away: TeamSchema,
  status: z.enum(["scheduled", "live", "finished", "postponed"]),
  score: z.object({ home: z.number().int().min(0), away: z.number().int().min(0) }).optional(),
  scorers: z.array(z.object({ team: z.enum(["home", "away"]), player: z.string().max(80), minute: z.string().max(10) })).optional(),
  stats: z.array(z.object({ label: z.string().max(60), home: z.number(), away: z.number(), unit: z.string().max(10).optional() })).optional(),
  lineup: z
    .object({
      formation: z.string().max(20).optional(),
      confirmed: z.boolean().describe("false = composition probable"),
      players: z.array(z.object({ name: z.string().max(60), number: z.number().int().optional(), x: z.number().min(0).max(100), y: z.number().min(0).max(100) })).max(11),
    })
    .optional(),
  broadcast: z.string().max(120).optional(),
  links: z.array(z.object({ label: z.string().max(120), url: httpsUrl })).optional(),
  source: SourceSchema,
});

export const StandingSchema = z.object({
  competition: z.string().max(120),
  checkedAt: isoDateTime,
  source: SourceSchema,
  rows: z.array(
    z.object({
      rank: z.number().int(),
      team: z.string().max(80),
      played: z.number().int(),
      won: z.number().int().optional(),
      drawn: z.number().int().optional(),
      lost: z.number().int().optional(),
      goalsFor: z.number().int().optional(),
      goalsAgainst: z.number().int().optional(),
      points: z.number().int(),
      form: z.array(z.enum(["W", "D", "L"])).max(6).optional(),
    }),
  ),
});

export const PlayerSchema = z.object({
  id,
  name: z.string().max(80),
  position: z.string().max(40).optional(),
  number: z.number().int().optional(),
  photo: ImageSchema.optional(),
  stats: z.array(z.object({ label: z.string().max(60), value: z.string().max(30) })).max(12).default([]),
  source: SourceSchema.optional(),
});

export const InjuryStatusSchema = z
  .enum(["out", "doubtful", "recovering", "available", "unknown"])
  .describe("out = indisponible (rouge) ; doubtful = incertain (orange) ; recovering = reprise progressive (bleu) ; available = disponible (vert) ; unknown = information insuffisante (gris)");

export const InjurySchema = z.object({
  id,
  player: z.string().max(80),
  position: z.string().max(40).optional(),
  photo: ImageSchema.optional(),
  kind: z.enum(["injury", "rest", "illness", "suspension", "other"]).default("injury").describe("Ne jamais confondre mise au repos et blessure"),
  injury: z.string().max(300).optional().describe("Nature de la blessure, si connue"),
  since: z.string().max(40).optional(),
  lastUpdate: z.string().max(1000),
  status: InjuryStatusSchema,
  expectedReturn: z.string().max(120).optional().describe("Uniquement si sourcé"),
  confirmation: ConfirmationSchema,
  source: SourceSchema,
  history: z
    .array(z.object({ date: z.string().max(40), status: InjuryStatusSchema, note: z.string().max(600), confirmation: ConfirmationSchema.optional(), source: SourceSchema.optional() }))
    .default([]),
});

export const PsgSchema = z.object({
  news: z.array(ArticleSchema).default([]),
  matches: z.array(MatchSchema).default([]),
  standings: z.array(StandingSchema).default([]),
  statistics: z.array(ChartSchema).default([]),
  players: z.array(PlayerSchema).default([]),
  injuries: z.array(InjurySchema).default([]),
  press: z
    .array(z.object({ id, title: z.string().max(300), speaker: z.string().max(120).optional(), date: z.string().max(40).optional(), url: httpsUrl, kind: z.enum(["conference", "interview", "statement"]).optional() }))
    .default([]),
  transfers: z
    .array(
      z.object({
        id,
        player: z.string().min(1).max(80),
        direction: z.enum(["in", "out"]).describe("in = arrivée possible au PSG ; out = départ possible"),
        club: z.string().max(80).optional().describe("Club de provenance (in) ou de destination (out)"),
        position: z.string().max(40).optional(),
        age: z.number().int().min(14).max(50).optional(),
        kind: z.enum(["transfer", "loan", "extension", "free"]).optional(),
        fee: z.string().max(60).optional().describe("Montant annoncé, tel que rapporté par la source"),
        stage: z.enum(["rumor", "interest", "talks", "agreement", "medical", "official", "denied", "collapsed"]).describe("Avancement du dossier"),
        confirmation: ConfirmationSchema,
        summary: z.string().max(1000),
        photo: ImageSchema.optional(),
        updatedAt: isoDateTime,
        sources: z.array(SourceSchema).min(1),
        history: z.array(z.object({ date: z.string().max(40), stage: z.string().max(30), note: z.string().max(400), source: SourceSchema.optional() })).max(30).default([]),
      }),
    )
    .default([])
    .describe("Mercato : rumeurs et officialisations, toujours sourcées, avec leur niveau de confirmation"),
});

export const TechnologySchema = z.object({
  articles: z.array(ArticleSchema).default([]),
  modelComparisons: z
    .array(
      z.object({
        id,
        title: z.string().max(200),
        description: z.string().max(600).optional(),
        columns: z.array(z.string().max(80)).min(2).max(10),
        rows: z.array(z.array(scalar).max(10)).max(40),
        source: SourceSchema,
        asOf: z.string().max(40),
      }),
    )
    .default([]),
  charts: z.array(ChartSchema).default([]),
  securityAlerts: z
    .array(
      z.object({
        id,
        title: z.string().max(300),
        cve: z.string().max(40).optional(),
        cvss: z.number().min(0).max(10).optional(),
        severity: z.enum(["low", "medium", "high", "critical"]),
        summary: z.string().max(1500),
        affected: z.string().max(500).optional(),
        fix: z.string().max(500).optional(),
        source: SourceSchema,
      }),
    )
    .default([]),
  repositories: z
    .array(
      z.object({
        id,
        name: z.string().max(140),
        url: httpsUrl,
        description: z.string().max(600),
        language: z.string().max(40).optional(),
        stars: z.number().int().optional(),
        why: z.string().max(600).optional(),
        source: SourceSchema.optional(),
      }),
    )
    .default([]),
});

export const GithubSchema = z.object({
  checkedAt: isoDateTime.optional(),
  repositories: z
    .array(
      z.object({
        id,
        name: z.string().max(140),
        url: httpsUrl.optional(),
        lastActivity: z.string().max(300).optional(),
        commits: z.number().int().optional(),
        openPullRequests: z.number().int().optional(),
        openIssues: z.number().int().optional(),
        latestRelease: z.string().max(80).optional(),
        workflow: z.enum(["passing", "failing", "running", "unknown"]).optional(),
        progress: z.number().min(0).max(100).optional(),
        notes: z.string().max(800).optional(),
      }),
    )
    .default([]),
  alerts: z.array(z.string().max(500)).default([]),
});

export const ShabbatSchema = z.object({
  parasha: z.string().max(120),
  summary: z.string().max(3000).optional(),
  date: isoDate.describe("Date du samedi"),
  candleLighting: isoDateTime,
  havdalah: isoDateTime,
  convention: z.string().max(300).optional().describe("Convention de calcul (ex. allumage 18 min avant le coucher du soleil)"),
  sources: z.array(SourceSchema).default([]),
});

/* ---------- Jeux vidéo ---------- */

export const GameInfoSchema = z.object({
  title: z.string().max(200).optional().describe("Nom du jeu"),
  platforms: z.array(z.string().max(40)).max(12).default([]),
  releaseDate: z.string().max(60).optional().describe("Date de sortie telle qu'annoncée (ex. « 2027-03-12 », « printemps 2027 »)"),
  releaseConfirmed: z.boolean().optional().describe("true si la date est officielle"),
  studio: z.string().max(120).optional(),
  publisher: z.string().max(120).optional(),
  engine: z.string().max(120).optional().describe("Moteur graphique. Ne jamais l'inventer."),
  engineConfirmation: z.enum(["official", "hypothesis"]).optional().describe("official = confirmé par le studio ; hypothesis = hypothèse technique, affichée comme telle"),
  genres: z.array(z.string().max(40)).max(8).optional(),
  trailer: z.object({ url: httpsUrl, title: z.string().max(300) }).optional().describe("Bande-annonce officielle (YouTube intégrable, sinon lien)"),
  technical: z.array(z.object({ label: z.string().max(120), value: z.string().max(200), confirmation: z.enum(["official", "hypothesis"]).optional() })).max(20).optional().describe("Informations techniques"),
});

export const GamingArticleSchema = ArticleSchema.extend({
  kind: z.enum(["news", "announcement", "release", "update", "expansion", "performance", "studio", "technology", "indie"]).optional(),
  game: GameInfoSchema.optional(),
});

export const GamingSchema = z.object({
  articles: z.array(GamingArticleSchema).default([]),
  releases: z
    .array(
      z.object({
        id,
        title: z.string().max(200),
        date: z.string().max(60).describe("Date de sortie annoncée"),
        confirmed: z.boolean().describe("false = fenêtre de sortie ou rumeur"),
        platforms: z.array(z.string().max(40)).max(12).default([]),
        studio: z.string().max(120).optional(),
        cover: ImageSchema.optional(),
        source: SourceSchema,
      }),
    )
    .default([]),
  charts: z.array(ChartSchema).default([]).describe("Graphiques de performances, uniquement sur données réelles"),
});

/** Veille quotidienne sur les techniques de développement de jeu utiles au projet personnel. */
export const GameDevelopmentSchema = z.object({
  articles: z.array(ArticleSchema).default([]),
  charts: z.array(ChartSchema).default([]),
});

/** Renvoi vers une fiche de la base cumulative (data/innovations/*.json), jamais une copie. */
export const InnovationRefSchema = z.object({
  id: id.describe("Identifiant de la fiche dans la base des innovations"),
  note: z.string().max(600).optional().describe("Pourquoi elle est signalée aujourd'hui"),
  isNew: z.boolean().default(true).describe("true = découverte du jour ; false = fiche actualisée"),
});

/* ---------- Football hors PSG (ce que les sources gratuites ne fournissent pas) ---------- */

export const TeamInjuriesSchema = z.object({
  team: z.string().min(1).max(80).describe("Nom de l'équipe tel qu'affiché par les classements (ex. « Arsenal », « Bayern Munich »)"),
  teamId: z.string().max(20).optional().describe("Identifiant TheSportsDB de l'équipe, si connu (lien direct vers sa fiche)"),
  competition: z.string().max(80).optional().describe("Championnat de l'équipe"),
  checkedAt: isoDateTime.describe("Heure de la dernière vérification"),
  injuries: z.array(InjurySchema).default([]).describe("Joueurs indisponibles ou incertains ; tableau vide = vérifié, aucun absent connu"),
});

export const FootballSchema = z.object({
  teamInjuries: z.array(TeamInjuriesSchema).max(60).default([]).describe("Infirmeries des autres équipes suivies (adversaires du PSG, grands clubs)"),
});

/* ---------- Résumés de cours (dictés par le propriétaire à ChatGPT après chaque cours) ---------- */

export const CourseSummarySchema = z.object({
  id,
  reservationId: z.string().max(40).optional().describe("Identifiant MyGES du cours (champ events[].id de /api/v1/schedule, sans le préfixe « myges: »), pour le rattacher exactement"),
  course: z.string().min(1).max(160).describe("Intitulé du cours tel qu'il apparaît dans le planning"),
  date: isoDate,
  start: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  summary: z.string().min(1).max(4000).describe("Ce qui a été vu, d'après ce que le propriétaire a raconté"),
  keyPoints: z.array(z.string().min(1).max(300)).max(20).default([]),
  homework: z.array(z.object({ title: z.string().min(1).max(200), due: z.string().max(60).optional() })).max(10).default([]),
  questions: z.array(z.string().min(1).max(300)).max(10).default([]).describe("Points à revoir ou questions en suspens"),
  writtenAt: isoDateTime,
});

export const SECTION_KEYS = ["schedule", "importantEmails", "weather", "transport", "news", "technology", "github", "psg", "shabbat", "motivation", "gaming", "gameDevelopment", "darsInnovations", "lastSunInnovations"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export const BriefingSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  date: isoDate,
  timezone: z.literal("Europe/Paris").default("Europe/Paris"),
  generatedAt: isoDateTime,
  publishedAt: isoDateTime.optional(),
  updatedAt: isoDateTime,
  status: z.enum(["draft", "published"]).default("published"),
  demo: z.boolean().optional().describe("true uniquement pour des données de démonstration fictives"),
  greeting: z.string().max(300).optional(),
  headlineArticleId: id.optional().describe("Article mis à la une ; défaut : premier article 'lead'"),
  schedule: z.array(ScheduleEventSchema).default([]),
  importantEmails: z.array(EmailSchema).default([]),
  weather: WeatherNoteSchema.optional(),
  transport: TransportSchema.optional(),
  news: z
    .object({ world: z.array(ArticleSchema).default([]), france: z.array(ArticleSchema).default([]), paris: z.array(ArticleSchema).default([]) })
    .default({ world: [], france: [], paris: [] }),
  technology: TechnologySchema.default({ articles: [], modelComparisons: [], charts: [], securityAlerts: [], repositories: [] }),
  github: GithubSchema.optional(),
  psg: PsgSchema.default({ news: [], matches: [], standings: [], statistics: [], players: [], injuries: [], press: [], transfers: [] }),
  football: FootballSchema.default({ teamInjuries: [] }),
  courseSummaries: z.array(CourseSummarySchema).max(30).default([]).describe("Résumés des cours de la journée, dictés par le propriétaire ; jamais inventés"),
  gaming: GamingSchema.default({ articles: [], releases: [], charts: [] }),
  gameDevelopment: GameDevelopmentSchema.default({ articles: [], charts: [] }),
  darsInnovations: z.array(InnovationRefSchema).default([]).describe("Fiches DARS découvertes ou actualisées ce jour. Vide s'il n'y a rien de pertinent : ne jamais remplir artificiellement."),
  lastSunInnovations: z.array(InnovationRefSchema).default([]).describe("Fiches Le Dernier Soleil découvertes ou actualisées ce jour. Vide s'il n'y a rien de pertinent."),
  shabbat: ShabbatSchema.nullable().default(null),
  motivation: z.object({ text: z.string().max(1000), tip: z.string().max(600).optional() }).optional(),
  anecdote: z.object({ id, title: z.string().max(200), text: z.string().max(2000), year: z.string().max(20).optional(), source: SourceSchema }).optional(),
  joke: z.object({ id, text: z.string().max(600) }).optional(),
  freshness: z.partialRecord(z.enum(SECTION_KEYS), isoDateTime).default({}).describe("Dernière vérification réelle, par rubrique"),
  sources: z.array(SourceSchema).default([]),
});

export type Briefing = z.infer<typeof BriefingSchema>;
export type Article = z.infer<typeof ArticleSchema>;
export type Block = z.infer<typeof BlockSchema>;
export type Chart = z.infer<typeof ChartSchema>;
export type ImageRef = z.infer<typeof ImageSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type ScheduleEvent = z.infer<typeof ScheduleEventSchema>;
export type Email = z.infer<typeof EmailSchema>;
export type Transport = z.infer<typeof TransportSchema>;
export type Match = z.infer<typeof MatchSchema>;
export type Standing = z.infer<typeof StandingSchema>;
export type Injury = z.infer<typeof InjurySchema>;
export type Player = z.infer<typeof PlayerSchema>;
export type Transfer = z.infer<typeof PsgSchema>["transfers"][number];
export type CourseSummary = z.infer<typeof CourseSummarySchema>;
export type TeamInjuries = z.infer<typeof TeamInjuriesSchema>;
export type Shabbat = z.infer<typeof ShabbatSchema>;
export type GamingArticle = z.infer<typeof GamingArticleSchema>;
export type GameInfo = z.infer<typeof GameInfoSchema>;
export type Gaming = z.infer<typeof GamingSchema>;
export type InnovationRef = z.infer<typeof InnovationRefSchema>;
export type Confirmation = z.infer<typeof ConfirmationSchema>;

/** Une mise à jour partielle : mêmes rubriques, toutes facultatives. */
export const BriefingUpdateSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    date: isoDate,
    updatedAt: isoDateTime,
    note: z.string().max(300).optional().describe("Pourquoi cette actualisation"),
    patch: z.record(z.string(), z.unknown()).describe("Fragment de briefing : seules les rubriques présentes sont modifiées"),
  })
  .strict();
export type BriefingUpdate = z.infer<typeof BriefingUpdateSchema>;
