import type { Match as ProviderMatch } from "@/lib/football/types";
import { STAGE_META } from "@/lib/football/transfers";
import { PROJECT_META } from "@/lib/innovation-meta";
import { anchorId, articleHref, deepLink } from "@/lib/links";
import type { Tone } from "@/lib/nav";
import type { Article, Briefing, Email, ScheduleEvent } from "@/lib/schema/briefing";
import type { InnovationProject } from "@/lib/schema/innovation";
import { formatDay, formatTime, parisParts } from "@/lib/time";

/**
 * Résumé du briefing : quelques éléments par rubrique, chacun relié à son détail.
 * Fonction pure : tout ce qui ne vient pas du briefing (fournisseur de football, agenda, météo,
 * fiches d'innovation, chabbat calculé) est passé par `extras`. Rien n'est inventé : une rubrique
 * sans donnée n'apparaît pas.
 */

export type DigestGroupId = "une" | "monde" | "france" | "paris" | "tech" | "securite" | "jeux" | "psg" | "mails" | "planning" | "meteo" | "transports" | "innovations" | "chabbat";

export type DigestItem = {
  key: string;
  title: string;
  /** Une ligne de contexte (source, état, lieu…). */
  context?: string;
  /** Le contexte est un résumé : masqué sur téléphone, où le titre suffit. */
  long?: boolean;
  /** Heure ou date courte affichée à droite. */
  meta?: string;
  badge?: { label: string; color?: string };
  href: string;
  /** Élément à traiter en priorité (urgent, critique, trajet touché). */
  alert?: boolean;
};

export type DigestGroup = { id: DigestGroupId; label: string; tone: Tone; href: string; items: DigestItem[] };

export type DigestInnovation = { project: InnovationProject; id: string; name?: string | null; note?: string; isNew?: boolean };

export type DigestExtras = {
  /** Édition archivée consultée (?d=), ou null pour l'édition du jour. */
  edition?: string | null;
  /** Instant de référence (filtre du planning, fraîcheur des transports). */
  now?: Date;
  psgNext?: ProviderMatch | null;
  psgLast?: ProviderMatch | null;
  /** Résultat du PSG pour le dernier match du fournisseur. */
  psgLastResult?: "W" | "D" | "L" | null;
  /** Planning du jour déjà choisi par la page (agenda, briefing ou habituel). */
  schedule?: { events: ScheduleEvent[]; source: "agenda" | "briefing" | "habituel"; date: string; isToday: boolean } | null;
  weather?: { location: string; temperature: number; label: string; min: number; max: number } | null;
  /** Fiches signalées aujourd'hui, avec leur nom quand la base a pu être lue. */
  innovations?: DigestInnovation[];
  isFriday?: boolean;
  /** Horaires de chabbat calculés en direct, quand le briefing n'en donne pas. */
  liveShabbat?: { parasha?: string | null; candleLighting?: string | null; havdalah?: string | null } | null;
};

/** Nombre maximal d'éléments par rubrique. */
export const DIGEST_LIMIT = 4;
const UNE_LIMIT = 3;

type ArticleSection = "monde" | "france" | "paris" | "tech" | "psg" | "jeux";

const GROUP_META: Record<DigestGroupId, { label: string; tone: Tone; href: string }> = {
  une: { label: "À la une", tone: "news", href: "/actus" },
  monde: { label: "Monde", tone: "news", href: "/actus?c=monde" },
  france: { label: "France", tone: "news", href: "/actus?c=france" },
  paris: { label: "Paris", tone: "news", href: "/actus?c=paris" },
  tech: { label: "Tech et IA", tone: "tech", href: "/tech" },
  securite: { label: "Cybersécurité", tone: "security", href: "/tech" },
  jeux: { label: "Jeux vidéo", tone: "gaming", href: "/jeux" },
  psg: { label: "PSG", tone: "psg", href: "/psg" },
  mails: { label: "Mails importants", tone: "mails", href: "/mails" },
  planning: { label: "Planning du jour", tone: "planning", href: "/agenda?vue=jour" },
  meteo: { label: "Météo", tone: "weather", href: "/meteo" },
  transports: { label: "Transports", tone: "transport", href: "/transports" },
  innovations: { label: "Innovations", tone: "innovation", href: "/innovations" },
  chabbat: { label: "Chabbat", tone: "shabbat", href: "/chabbat" },
};

/** Ordre d'affichage des rubriques du résumé. */
export const DIGEST_ORDER: DigestGroupId[] = ["planning", "transports", "meteo", "mails", "une", "monde", "france", "paris", "psg", "tech", "securite", "jeux", "innovations", "chabbat"];

const EMAIL_STATE: Record<Email["state"], { label: string; color: string; rank: number }> = {
  urgent: { label: "Urgent", color: "var(--bad)", rank: 0 },
  action: { label: "Action nécessaire", color: "var(--warn)", rank: 1 },
  waiting: { label: "En attente", color: "var(--info)", rank: 2 },
  info: { label: "Information", color: "var(--fg-3)", rank: 3 },
  resolved: { label: "Résolu", color: "var(--ok)", rank: 4 },
};

const SEVERITY: Record<Briefing["technology"]["securityAlerts"][number]["severity"], { label: string; color: string; rank: number }> = {
  critical: { label: "Critique", color: "var(--bad)", rank: 0 },
  high: { label: "Élevée", color: "#ff7a3d", rank: 1 },
  medium: { label: "Moyenne", color: "var(--warn)", rank: 2 },
  low: { label: "Faible", color: "var(--info)", rank: 3 },
};

const TRANSPORT: Record<NonNullable<Briefing["transport"]>["status"] | "stale", { label: string; color: string }> = {
  normal: { label: "Trafic normal", color: "var(--ok)" },
  disrupted: { label: "Trafic perturbé", color: "var(--warn)" },
  interrupted: { label: "Trafic interrompu", color: "var(--bad)" },
  works: { label: "Travaux", color: "#ff7a3d" },
  unknown: { label: "État non confirmé", color: "var(--fg-3)" },
  stale: { label: "État non confirmé", color: "var(--fg-3)" },
};

const INJURY: Record<Briefing["psg"]["injuries"][number]["status"], { label: string; color: string }> = {
  out: { label: "Indisponible", color: "var(--bad)" },
  doubtful: { label: "Incertain", color: "#f08a24" },
  recovering: { label: "Reprise progressive", color: "var(--info)" },
  available: { label: "Disponible", color: "var(--ok)" },
  unknown: { label: "Information insuffisante", color: "var(--fg-3)" },
};

const CONFIRMATION = { official: "Officiel", press: "Presse", rumor: "Rumeur", unconfirmed: "Non confirmé" } as const;
const RESULT = { W: { label: "Victoire", color: "var(--ok)" }, D: { label: "Nul", color: "var(--warn)" }, L: { label: "Défaite", color: "var(--bad)" } } as const;
const IMPORTANCE = { lead: 0, major: 1, standard: 2, brief: 3 } as const;

function clip(text: string | undefined | null, max = 140): string | undefined {
  const value = text?.replace(/\s+/g, " ").trim();
  if (!value) return undefined;
  if (value.length <= max) return value;
  // Phrases entières seulement : jamais de texte interrompu par des points de suspension.
  const sentences = value.split(/(?<=[.!?…])\s+(?=[A-ZÀ-Ý«"0-9])/);
  let out = sentences[0];
  for (const next of sentences.slice(1)) {
    if (out.length + 1 + next.length > max) break;
    out += ` ${next}`;
  }
  return out;
}

function articleItem(article: Article, date: string): DigestItem {
  const source = article.sources[0]?.name;
  const badge = article.urgent
    ? { label: "À savoir", color: "var(--bad)" }
    : article.confirmation && article.confirmation !== "official"
      ? { label: CONFIRMATION[article.confirmation], color: "var(--warn)" }
      : article.category
        ? { label: article.category }
        : undefined;
  return {
    key: `article-${article.id}`,
    title: article.title,
    context: clip(article.subtitle ?? article.summary) ?? source,
    long: Boolean(article.subtitle ?? article.summary),
    meta: article.publishedAt ? formatTime(article.publishedAt) || undefined : undefined,
    badge,
    href: articleHref(date, article.id),
    alert: Boolean(article.urgent),
  };
}

/** Les articles les plus importants d'abord, l'ordre du briefing départageant les autres. */
function byImportance<T extends { article: Article }>(list: T[]): T[] {
  return list
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => Number(Boolean(b.entry.article.urgent)) - Number(Boolean(a.entry.article.urgent)) || IMPORTANCE[a.entry.article.importance] - IMPORTANCE[b.entry.article.importance] || a.index - b.index)
    .map((x) => x.entry);
}

function matchTitle(home: string, away: string, score?: { home: number; away: number }): string {
  return score ? `${home} ${score.home} – ${score.away} ${away}` : `${home} – ${away}`;
}

/** Répartit les places restantes à tour de rôle entre plusieurs listes. */
function interleave<T>(lists: T[][], room: number): T[] {
  const out: T[] = [];
  for (let i = 0; out.length < room && lists.some((l) => i < l.length); i++) {
    for (const list of lists) if (i < list.length && out.length < room) out.push(list[i]);
  }
  return out;
}

export function buildDigest(briefing: Briefing | null, extras: DigestExtras = {}): DigestGroup[] {
  const edition = extras.edition ?? null;
  const now = extras.now ?? new Date();
  const groups = new Map<DigestGroupId, DigestItem[]>();
  const put = (id: DigestGroupId, items: DigestItem[], limit = DIGEST_LIMIT) => {
    if (items.length) groups.set(id, items.slice(0, limit));
  };

  if (briefing) {
    const date = briefing.date;
    const articles: Array<{ article: Article; section: ArticleSection }> = [
      ...briefing.news.world.map((article) => ({ article, section: "monde" as const })),
      ...briefing.news.france.map((article) => ({ article, section: "france" as const })),
      ...briefing.news.paris.map((article) => ({ article, section: "paris" as const })),
      ...briefing.technology.articles.map((article) => ({ article, section: "tech" as const })),
      ...briefing.psg.news.map((article) => ({ article, section: "psg" as const })),
      ...briefing.gaming.articles.map((article) => ({ article, section: "jeux" as const })),
    ];

    /* À la une : l'article choisi par le briefing, puis les autres articles urgents ou majeurs d'actualité générale. */
    const headline =
      articles.find((a) => a.article.id === briefing.headlineArticleId) ??
      articles.find((a) => a.article.importance === "lead") ??
      articles.find((a) => a.section !== "tech" && a.section !== "psg") ??
      articles[0];
    const une = headline
      ? [headline, ...byImportance(articles.filter((a) => a !== headline && (a.article.urgent || a.article.importance === "lead")))].slice(0, UNE_LIMIT)
      : [];
    const shown = new Set(une.map((a) => a.article.id));
    put("une", une.map((a) => articleItem(a.article, date)), UNE_LIMIT);

    for (const section of ["monde", "france", "paris", "tech", "jeux"] as const) {
      put(section, byImportance(articles.filter((a) => a.section === section && !shown.has(a.article.id))).map((a) => articleItem(a.article, date)));
    }

    /* Tech : s'il reste de la place, les dépôts à suivre complètent les articles. */
    const techItems = groups.get("tech") ?? [];
    const repos = briefing.technology.repositories.slice(0, DIGEST_LIMIT - techItems.length).map<DigestItem>((repo) => ({
      key: `depot-${repo.id}`,
      title: repo.name,
      context: clip(repo.why ?? repo.description),
      badge: { label: "Dépôt" },
      href: deepLink("/tech", { edition, hash: anchorId.repo(repo.id) }),
    }));
    put("tech", [...techItems, ...repos]);

    /* Cybersécurité : les alertes les plus graves d'abord. */
    const alerts = [...briefing.technology.securityAlerts].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank || (b.cvss ?? -1) - (a.cvss ?? -1));
    put(
      "securite",
      alerts.map((a) => ({
        key: `alerte-${a.id}`,
        title: a.title,
        context: clip([a.cve, a.affected].filter(Boolean).join(" · ") || a.summary),
        badge: { label: SEVERITY[a.severity].label, color: SEVERITY[a.severity].color },
        meta: a.cvss !== undefined ? `CVSS ${a.cvss.toFixed(1).replace(".", ",")}` : undefined,
        href: deepLink("/tech", { edition, hash: anchorId.alert(a.id) }),
        alert: a.severity === "critical" || a.severity === "high",
      })),
    );

    /* PSG : matchs (fournisseur, sinon briefing), puis actualités, mercato et infirmerie à tour de rôle. */
    const matches: DigestItem[] = [];
    if (extras.psgNext) {
      const m = extras.psgNext;
      const live = m.status === "live" || m.status === "halftime";
      matches.push({
        key: `match-${m.id}`,
        title: matchTitle(m.home.name, m.away.name, live ? m.score : undefined),
        context: `${live ? "En direct" : "Prochain match"} · ${m.competition.name}`,
        meta: live ? undefined : `${formatDay(m.kickoff)} ${formatTime(m.kickoff)}`.trim(),
        badge: live ? { label: "En direct", color: "var(--bad)" } : undefined,
        href: `/psg/match/${encodeURIComponent(m.id)}`,
        alert: live,
      });
    }
    if (extras.psgLast) {
      const m = extras.psgLast;
      const r = extras.psgLastResult ? RESULT[extras.psgLastResult] : null;
      matches.push({
        key: `match-${m.id}`,
        title: matchTitle(m.home.name, m.away.name, m.score),
        context: `Dernier résultat · ${m.competition.name}`,
        meta: formatDay(m.kickoff) || undefined,
        badge: r ? { label: r.label, color: r.color } : undefined,
        href: `/psg/match/${encodeURIComponent(m.id)}`,
      });
    }
    if (!matches.length) {
      const sorted = [...briefing.psg.matches].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
      const next = sorted.find((m) => m.status === "scheduled" || m.status === "live");
      const last = [...sorted].reverse().find((m) => m.status === "finished");
      if (next) matches.push({ key: `match-${next.id}`, title: matchTitle(next.home.name, next.away.name, next.status === "live" ? next.score : undefined), context: `${next.status === "live" ? "En direct" : "Prochain match"} · ${next.competition}`, meta: `${formatDay(next.kickoff)} ${formatTime(next.kickoff)}`.trim(), href: deepLink("/psg", { params: { vue: "calendrier" }, edition }) });
      if (last) matches.push({ key: `match-${last.id}`, title: matchTitle(last.home.name, last.away.name, last.score), context: `Dernier résultat · ${last.competition}`, meta: formatDay(last.kickoff) || undefined, href: deepLink("/psg", { params: { vue: "resultats" }, edition }) });
    }
    const psgNews = byImportance(briefing.psg.news.map((article) => ({ article }))).filter((a) => !shown.has(a.article.id)).map((a) => articleItem(a.article, date));
    const transfers = [...briefing.psg.transfers]
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map<DigestItem>((t) => ({
        key: `transfert-${t.id}`,
        title: `${t.player}${t.club ? (t.direction === "in" ? `, de ${t.club}` : `, vers ${t.club}`) : ""}`,
        context: `Mercato · ${t.direction === "in" ? "arrivée" : "départ"} · ${CONFIRMATION[t.confirmation].toLowerCase()}`,
        badge: { label: STAGE_META[t.stage].label, color: STAGE_META[t.stage].color },
        href: deepLink("/psg", { params: { vue: "mercato" }, edition, hash: anchorId.transfer(t.id) }),
      }));
    const injuries = briefing.psg.injuries
      .filter((i) => i.status === "out" || i.status === "doubtful")
      .map<DigestItem>((i) => ({
        key: `blessure-${i.id}`,
        title: i.player,
        context: clip(`Infirmerie · ${i.injury?.trim() || i.lastUpdate}`),
        badge: { label: INJURY[i.status].label, color: INJURY[i.status].color },
        href: deepLink("/psg", { params: { vue: "infirmerie" }, edition, hash: anchorId.injury(i.id) }),
      }));
    put("psg", [...matches, ...interleave([psgNews, transfers, injuries], DIGEST_LIMIT - matches.length)]);

    /* Mails : urgents et actions d'abord, les messages résolus en dernier. */
    const emails = [...briefing.importantEmails].sort((a, b) => EMAIL_STATE[a.state].rank - EMAIL_STATE[b.state].rank || Date.parse(b.date) - Date.parse(a.date));
    put(
      "mails",
      emails.map((e) => ({
        key: `mail-${e.id}`,
        title: e.subject,
        context: clip(`${e.from}${e.state !== "resolved" && e.action ? ` · ${e.action}` : ""}${e.state !== "resolved" && e.deadline ? ` · échéance ${e.deadline}` : ""}`),
        meta: formatTime(e.date) || undefined,
        badge: { label: EMAIL_STATE[e.state].label, color: EMAIL_STATE[e.state].color },
        href: deepLink("/mails", { params: { id: e.id }, edition, hash: anchorId.mail(e.id) }),
        alert: e.state === "urgent",
      })),
    );
  }

  /* Planning : événements du jour non annulés, en écartant ceux déjà terminés aujourd'hui. */
  const schedule = extras.schedule;
  if (schedule?.events.length) {
    const nowMinutes = schedule.isToday ? parisParts(now).minutes : null;
    const toMin = (hhmm?: string) => (hhmm ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) : null);
    const events = [...schedule.events]
      .filter((e) => e.status !== "cancelled")
      .sort((a, b) => (toMin(a.start) ?? -1) - (toMin(b.start) ?? -1));
    const pending = nowMinutes === null ? events : events.filter((e) => (toMin(e.end) ?? toMin(e.start) ?? 24 * 60) > nowMinutes);
    const href = schedule.isToday ? "/agenda?vue=jour" : deepLink("/agenda", { params: { vue: "jour", date: schedule.date } });
    put(
      "planning",
      pending.map((e) => ({
        key: `planning-${e.id}`,
        title: e.title,
        context: [e.start ? `${e.start}${e.end ? `–${e.end}` : ""}` : "Horaire non communiqué", e.location].filter(Boolean).join(" · "),
        meta: e.start,
        badge: e.status === "assumed" || schedule.source === "habituel" ? { label: "Non confirmé", color: "var(--warn)" } : e.status === "tentative" ? { label: "À confirmer", color: "var(--warn)" } : undefined,
        href,
        alert: e.priority === "high",
      })),
    );
  }

  /* Météo : relevé en direct, puis alerte et conseil du briefing. */
  const weatherItems: DigestItem[] = [];
  const meteoHref = "/meteo";
  if (extras.weather) {
    const w = extras.weather;
    weatherItems.push({ key: "meteo-actuelle", title: `${w.temperature}° · ${w.label}`, context: `${w.location} · max ${w.max}°, min ${w.min}°`, href: meteoHref });
  }
  if (briefing?.weather?.alert) weatherItems.push({ key: "meteo-alerte", title: clip(briefing.weather.alert, 90) ?? "Alerte météo", context: "Alerte météo", badge: { label: "Alerte", color: "var(--bad)" }, href: meteoHref, alert: true });
  if (briefing?.weather?.advice) weatherItems.push({ key: "meteo-conseil", title: clip(briefing.weather.advice, 90) ?? "", context: "Conseil du jour", href: meteoHref });
  else if (!extras.weather && briefing?.weather?.summary) weatherItems.push({ key: "meteo-resume", title: clip(briefing.weather.summary, 90) ?? "", context: "Résumé du briefing", href: meteoHref });
  put("meteo", weatherItems);

  /* Transports : état de la ligne, puis les perturbations qui touchent le trajet. */
  const transport = briefing?.transport;
  if (transport) {
    const age = (now.getTime() - Date.parse(transport.checkedAt)) / 60000;
    const status = TRANSPORT[!edition && (Number.isNaN(age) || age > 240) ? "stale" : transport.status];
    const href = deepLink("/transports", { edition });
    const severity = { blocking: 0, major: 1, minor: 2, info: 3 } as const;
    const disruptions = [...transport.disruptions].sort((a, b) => Number(a.impactOnTrip === "none") - Number(b.impactOnTrip === "none") || severity[a.severity] - severity[b.severity]);
    put("transports", [
      { key: "transport-etat", title: `Ligne ${transport.line} · ${status.label}`, context: clip(transport.summary) ?? (disruptions.length ? `${disruptions.length} perturbation${disruptions.length > 1 ? "s" : ""} signalée${disruptions.length > 1 ? "s" : ""}` : "Rien à signaler"), meta: formatTime(transport.checkedAt) || undefined, badge: { label: status.label, color: status.color }, href, alert: transport.status === "interrupted" },
      ...disruptions.map<DigestItem>((d) => ({
        key: `transport-${d.id}`,
        title: d.title,
        context: [d.from && d.to ? `${d.from} – ${d.to}` : null, d.impactOnTrip === "none" ? "trajet non touché" : d.impactOnTrip === "blocking" ? "trajet bloqué" : "trajet perturbé"].filter(Boolean).join(" · "),
        badge: d.impactOnTrip !== "none" ? { label: "Trajet touché", color: "var(--warn)" } : undefined,
        href,
        alert: d.impactOnTrip === "blocking",
      })),
    ]);
  }

  /* Innovations signalées dans le briefing : renvoi vers la fiche ouverte dans sa bibliothèque. */
  if (extras.innovations?.length) {
    put(
      "innovations",
      extras.innovations.map((ref) => ({
        key: `innovation-${ref.project}-${ref.id}`,
        title: ref.name ?? ref.id,
        context: clip(ref.note) ?? (ref.name ? undefined : "Fiche introuvable dans la base"),
        badge: { label: PROJECT_META[ref.project].short },
        meta: ref.isNew === false ? "Actualisée" : "Nouvelle",
        href: deepLink(PROJECT_META[ref.project].href, { params: { fiche: ref.id } }),
      })),
    );
  }

  /* Chabbat, le vendredi : horaires du briefing, sinon calcul en direct. */
  if (extras.isFriday) {
    const s = briefing?.shabbat ?? null;
    const live = extras.liveShabbat ?? null;
    const parasha = s?.parasha ?? live?.parasha ?? null;
    const candles = s?.candleLighting ?? live?.candleLighting ?? null;
    const havdalah = s?.havdalah ?? live?.havdalah ?? null;
    if (parasha || candles) {
      const href = deepLink("/chabbat", { edition });
      put("chabbat", [
        ...(candles ? [{ key: "chabbat-allumage", title: `Allumage des bougies à ${formatTime(candles)}`, context: havdalah ? `Havdala demain à ${formatTime(havdalah)}` : undefined, href }] : []),
        ...(parasha ? [{ key: "chabbat-paracha", title: `Paracha ${parasha}`, context: clip(s?.summary), href }] : []),
      ]);
    }
  }

  return DIGEST_ORDER.filter((id) => groups.has(id)).map((id) => {
    const meta = GROUP_META[id];
    const href = id === "planning" || id === "meteo" || id === "innovations" ? meta.href : deepLink(meta.href, { edition });
    return { id, label: meta.label, tone: meta.tone, href, items: groups.get(id)! };
  });
}
