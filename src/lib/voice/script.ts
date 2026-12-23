import type { Match } from "../football/types";
import type { Article, Briefing, Email, ImageRef, ScheduleEvent } from "../schema/briefing";
import { formatTime, weekdayOf } from "../time";

/**
 * Texte lu par DAILY Vocal. Fonctions pures : seules les données déjà affichées par l'app sont dites,
 * et une rubrique sans donnée n'a pas de chapitre. Rien n'est inventé, rien n'est envoyé à un tiers.
 */
export type VoiceChapterId = "accueil" | "journee" | "mails" | "meteo" | "transports" | "actualites" | "football" | "tech" | "jeux" | "decouvertes" | "chabbat" | "conclusion" | "anecdote";
/** Visuel montré à partir de la phrase `at`, jusqu'au repère suivant. Absent d'un ancien enregistrement : le lecteur montre le titre du chapitre. */
export type VoiceCue = { at: number; title: string; image?: ImageRef; href?: string };
export type VoiceChapter = { id: VoiceChapterId; title: string; sentences: string[]; cues?: VoiceCue[] };
export type Discovery = { name: string; project: string; summary: string; image?: ImageRef; href: string };

export type VoiceInput = {
  date: string;
  /** Édition archivée : ni météo en direct, ni agenda actuel. */
  archive: boolean;
  /** L'édition affichée est-elle celle du jour ? Sinon c'est dit à voix haute. */
  isToday: boolean;
  greeting: string;
  briefing: Briefing | null;
  schedule: { events: ScheduleEvent[]; confirmed: boolean; nowMinutes: number | null } | null;
  weather: { location: string; temperature: number; label: string; min: number; max: number } | null;
  psg: { next: Match | null; last: Match | null };
  tomorrow: string | null;
  /** Fiches proposées aujourd'hui pour les projets. */
  discoveries?: Discovery[];
};

const LETTERS: Array<[RegExp, string]> = [
  [/(?<![\p{L}\p{N}])IA(?![\p{L}\p{N}])/gu, "I.A."],
  [/(?<![\p{L}\p{N}])vs\.?(?![\p{L}\p{N}])/giu, "contre"],
  [/(?<![\p{L}\p{N}])n°\s*/giu, "numéro "],
  [/(?<![\p{L}\p{N}])J-(\d+)/gu, "J moins $1"],
];

const hour = (h: string, m?: string) => {
  const n = Number(h);
  const min = Number(m ?? 0);
  return `${n === 0 ? "zéro" : n === 1 ? "une" : n === 21 ? "vingt et une" : n} heure${n > 1 ? "s" : ""}${min ? ` ${min}` : ""}`;
};

/** Écriture → parole : heures, scores, unités, abréviations. Adresses web et pictogrammes retirés. */
export function speakable(text: string): string {
  let s = text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "")
    .replace(/[«»“”"*_`#]/g, " ")
    .replace(/(?<![\d:])([01]?\d|2[0-3])\s?[hH:]\s?([0-5]\d)(?![\d:])/g, (_, h, m) => hour(h, m))
    .replace(/(?<![\d:])([01]?\d|2[0-3])\s?[hH](?![\p{L}\d])/gu, (_, h) => hour(h))
    .replace(/(?<![\d\-–.])(\d{1,2})\s?[-–]\s?(\d{1,2})(?![\d\-–%.])/g, "$1 à $2")
    .replace(/(\d)\s?°\s?C?(?![\p{L}])/gu, "$1 degrés")
    .replace(/(?<=\d)\s?%/g, " pour cent")
    .replace(/(\d)\s?€/g, "$1 euros")
    .replace(/(\d)\s?\$/g, "$1 dollars")
    .replace(/&/g, " et ")
    .replace(/\s[·|/→]\s/g, ", ")
    .replace(/…/g, ".");
  for (const [re, to] of LETTERS) s = s.replace(re, to);
  return s.replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim();
}

/** Découpe en phrases, sans couper « M. Dupont » ni « 3.5 ». */
export function sentencesOf(text: string, max = 2): string[] {
  const parts = text.replace(/\s+/g, " ").trim().split(/(?<=[\p{Ll}\p{N})»%]{2}[.!?])\s+(?=[\p{Lu}«\d])/u).filter(Boolean);
  return parts.slice(0, max);
}

const end = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const say = (list: Array<string | null | undefined | false>) =>
  list.filter((x): x is string => Boolean(x && x.trim())).map((x) => end(speakable(x))).filter((x) => /[\p{L}\p{N}]/u.test(x));

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export function spokenDate(date: string): string {
  const day = Number(date.slice(8, 10));
  return `${DAYS[weekdayOf(date)]} ${day === 1 ? "premier" : day} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}

const minutes = (t?: string) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
const plural = (n: number, one: string, many = `${one}s`) => `${n === 1 ? (/^(?:perturbation|chose)/.test(one) ? "une" : "un") : n} ${n > 1 ? many : one}`;

function journee(i: VoiceInput): string[] {
  const s = i.schedule;
  if (!s) return i.tomorrow ? say([i.tomorrow]) : [];
  const events = s.events
    .filter((e) => e.status !== "cancelled" && e.category !== "rest")
    .filter((e) => s.nowMinutes === null || (minutes(e.end) ?? minutes(e.start) ?? 1440) > s.nowMinutes)
    .sort((a, b) => (minutes(a.start) ?? -1) - (minutes(b.start) ?? -1));
  const lines = events.slice(0, 6).map((e) => {
    const when = e.start && e.end ? `De ${e.start} à ${e.end}` : e.start ? `À ${e.start}` : "Sans horaire précis";
    return `${when}, ${e.title}${e.location ? `, ${e.location}` : ""}${e.status === "assumed" || e.status === "tentative" ? ", à confirmer" : ""}`;
  });
  const cancelled = s.events.filter((e) => e.status === "cancelled");
  return say([
    events.length ? (s.confirmed ? null : "Voici ta journée habituelle, elle n'est pas confirmée") : "Plus rien n'est prévu aujourd'hui",
    ...lines,
    events.length > 6 ? `Et ${events.length - 6} autre${events.length > 7 ? "s" : ""} élément${events.length > 7 ? "s" : ""} dans ton agenda` : null,
    ...cancelled.slice(0, 2).map((e) => `Annulé : ${e.title}`),
    i.tomorrow ? `Demain : ${i.tomorrow}` : null,
  ]);
}

function mails(list: Email[]): string[] {
  const open = list.filter((e) => e.state === "urgent" || e.state === "action");
  if (!open.length) return [];
  return say([
    `Tu as ${plural(open.length, "mail")} à traiter`,
    ...open.slice(0, 3).map((e) => `${e.state === "urgent" ? "Urgent. " : ""}${e.from}, ${e.subject}${e.action ? `. ${e.action}` : ""}${e.deadline ? `. Échéance, ${e.deadline}` : ""}`),
  ]);
}

function matchLine(m: Match, kind: "last" | "next"): string {
  const competition = m.competition.name ? `, en ${m.competition.name}` : "";
  if (kind === "last" && m.score) return `Dernier match${competition} : ${m.home.name} ${m.score.home}, ${m.away.name} ${m.score.away}`;
  const d = new Date(m.kickoff);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
  return `Prochain match${competition} : ${m.home.name} contre ${m.away.name}, ${spokenDate(day)} à ${formatTime(d)}`;
}

export function buildVoiceScript(i: VoiceInput): VoiceChapter[] {
  const b = i.briefing;
  const out: VoiceChapter[] = [];
  const add = (id: VoiceChapterId, title: string, sentences: string[], cues?: VoiceCue[]) => {
    if (sentences.length) out.push({ id, title, sentences, ...(cues?.length ? { cues } : {}) });
  };
  /** Un sujet = ses phrases + le visuel qui les accompagne, calés sur la même phrase. */
  type Topic = { lines: Array<string | null | undefined | false>; cue?: Omit<VoiceCue, "at"> };
  const addTopics = (id: VoiceChapterId, title: string, topics: Topic[]) => {
    const sentences: string[] = [];
    const cues: VoiceCue[] = [];
    for (const t of topics) {
      const lines = say(t.lines);
      if (lines.length && (t.cue || cues.length)) cues.push({ at: sentences.length, ...(t.cue ?? { title }) });
      sentences.push(...lines);
    }
    add(id, title, sentences, cues);
  };
  const story = (a: Article): Topic => ({ lines: [a.title, a.followUp ? `Ce qui a changé : ${a.followUp.change}` : null, ...sentencesOf(a.summary, 1)], cue: { title: a.title, image: a.cover, href: b ? `/article/${b.date}/${encodeURIComponent(a.id)}` : undefined } });
  const summary = (text: string) => sentencesOf(text, 2);

  add("accueil", "Bonjour", say([
    i.greeting,
    i.archive ? `Voici l'édition du ${spokenDate(i.date)}` : `Nous sommes ${spokenDate(i.date)}`,
    !i.archive && b && !i.isToday ? `Le briefing du jour n'est pas encore publié. Les actualités datent du ${spokenDate(b.date)}` : null,
    !b ? "Aucun briefing n'est publié pour le moment" : null,
  ]));
  add("journee", "Ma journée", journee(i));
  // Mails, trafic et conseils d'une édition plus ancienne ne sont pas lus comme s'ils étaient d'actualité.
  const current = b && (i.isToday || i.archive) ? b : null;
  add("mails", "Mails importants", current ? mails(current.importantEmails) : []);
  add("meteo", "Météo", say([
    i.weather ? `À ${i.weather.location}, il fait ${i.weather.temperature} degrés, ${i.weather.label.toLowerCase()}` : null,
    i.weather ? `Minimum ${i.weather.min}, maximum ${i.weather.max}` : null,
    !i.weather ? current?.weather?.summary : null,
    current?.weather?.alert,
    ...(current?.weather?.advice ? summary(current.weather.advice) : []),
  ]));
  const t = current?.transport;
  const touched = t?.disruptions.filter((d) => d.impactOnTrip !== "none") ?? [];
  add("transports", "Transports", t ? say([
    `Métro ligne ${t.line}, relevé de ${formatTime(t.checkedAt)}`,
    t.summary ?? (t.status === "normal" ? "Trafic normal" : null),
    ...touched.slice(0, 2).map((d) => d.title),
  ]) : []);

  if (b) {
    const news = [...b.news.world, ...b.news.france, ...b.news.paris];
    const rank = { lead: 0, major: 1, standard: 2, brief: 3 } as const;
    const top = [...news].sort((x, y) => Number(y.id === b.headlineArticleId) - Number(x.id === b.headlineArticleId) || rank[x.importance ?? "standard"] - rank[y.importance ?? "standard"]).slice(0, 4);
    addTopics("actualites", "À la une", top.map(story));
  }
  const psgNews = b?.psg.news[0];
  addTopics("football", "Paris Saint-Germain", [
    { lines: [i.psg.last ? matchLine(i.psg.last, "last") : null, i.psg.next ? matchLine(i.psg.next, "next") : null], cue: { title: "Paris Saint-Germain", href: "/psg" } },
    ...(psgNews ? [story(psgNews)] : []),
  ]);
  if (b) {
    const alerts = b.technology.securityAlerts.filter((a) => a.severity === "critical" || a.severity === "high").slice(0, 1);
    addTopics("tech", "Tech et IA", [...alerts.map((a) => ({ lines: [`Alerte de sécurité : ${a.title}`], cue: { title: a.title, href: "/tech" } })), ...b.technology.articles.slice(0, 2).map(story)]);
    addTopics("jeux", "Jeux vidéo", b.gaming.articles.slice(0, 2).map(story));
  }
  addTopics("decouvertes", "Découvertes pour tes projets", (i.discoveries ?? []).slice(0, 3).map((d) => ({ lines: [`Pour ${d.project}, ${d.name}`, ...sentencesOf(d.summary, 1)], cue: { title: d.name, image: d.image, href: d.href } })));
  const sh = current?.shabbat;
  add("chabbat", "Chabbat", weekdayOf(i.date) === 5 && sh ? say([
    sh.candleLighting ? `Allumage des bougies à ${formatTime(sh.candleLighting)}` : null,
    sh.havdalah ? `Sortie de chabbat demain à ${formatTime(sh.havdalah)}` : null,
    sh.parasha ? `La paracha est ${sh.parasha}` : null,
  ]) : []);
  if (current?.motivation) add("conclusion", "Pour bien démarrer", say([...sentencesOf(current.motivation.text, 3), current.motivation.tip ?? null]));
  if (current?.anecdote) addTopics("anecdote", "L'anecdote", [{ lines: [current.anecdote.title, ...sentencesOf(current.anecdote.text, 3)], cue: { title: current.anecdote.title } }]);
  return out;
}
