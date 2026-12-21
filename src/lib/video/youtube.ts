import "server-only";
import { recordRun } from "@/lib/service-runs";
import type { Match } from "@/lib/football/types";

/**
 * Vidéos des chaînes YouTube OFFICIELLES, lues par leurs flux RSS publics (aucune clé).
 * Le XML n'est jamais interprété : on n'en extrait que l'identifiant, le titre, la date et le lien,
 * avec des expressions régulières bornées. Rien n'est téléchargé ni mis en cache côté vidéo :
 * seules les métadonnées restent 30 minutes en mémoire.
 */

export const OFFICIAL_CHANNELS = [
  { key: "psg", id: "UCt9a_qP9CqHCNwilf-iULag", label: "PSG" },
  { key: "ligue1", id: "UCQsH5XtIc9hONE1BQjucM0g", label: "Ligue 1 McDonald's" },
  { key: "uefa", id: "UCyGa1YEx9ST66rYrJTGIKOw", label: "UEFA" },
  { key: "bein", id: "UCfj4kQ6_mYO5r4hzX5KloVw", label: "beIN SPORTS France" },
  { key: "canal", id: "UC8ggH3zU61XO0nMskSQwZdA", label: "CANAL+ Sport" },
] as const;

export type ChannelKey = (typeof OFFICIAL_CHANNELS)[number]["key"];

export type OfficialVideo = {
  id: string;
  title: string;
  /** Date de publication ISO. */
  published: string;
  channel: ChannelKey;
  channelLabel: string;
  thumbnail: string;
  url: string;
};

/** Vidéo rattachée à un match, avec la nature exacte du lien. */
export type MatchVideoItem = OfficialVideo & {
  /** `summary` = résumé de CE match ; `related` = vidéo officielle liée (avant-match, conférence…). */
  relation: "summary" | "related";
  score: number;
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const TTL = 30 * 60_000;
const MAX_BYTES = 2_000_000;
const cache = new Map<string, { at: number; videos: OfficialVideo[] }>();

export function isVideoId(id: string): boolean {
  return VIDEO_ID.test(id);
}

export function channelByKey(key: string | null | undefined) {
  return OFFICIAL_CHANNELS.find((c) => c.key === key) ?? null;
}

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h: string) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_, d: string) => safeChar(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function safeChar(code: number): string {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
}

function tag(xml: string, name: string): string | null {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]{0,2000}?)</${name}>`));
  return m ? decode(m[1]) : null;
}

function isShort(entry: string, title: string): boolean {
  return /#shorts?\b/i.test(title) || /href="https:\/\/(?:www\.)?youtube\.com\/shorts\//.test(entry);
}

/** Extraction minimale et sûre des entrées d'un flux Atom YouTube. */
export function parseFeed(xml: string, channel: (typeof OFFICIAL_CHANNELS)[number]): OfficialVideo[] {
  const out: OfficialVideo[] = [];
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  for (const entry of entries.slice(0, 50)) {
    const id = tag(entry, "yt:videoId");
    const title = tag(entry, "title");
    const published = tag(entry, "published");
    if (!id || !isVideoId(id) || !title || !published || Number.isNaN(Date.parse(published))) continue;
    if (isShort(entry, title)) continue;
    out.push({
      id,
      title: title.slice(0, 300),
      published: new Date(published).toISOString(),
      channel: channel.key,
      channelLabel: channel.label,
      // Vignette reconstruite depuis l'identifiant validé : aucune URL du flux n'est reprise telle quelle.
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${id}`,
    });
  }
  return out;
}

async function channelVideos(channel: (typeof OFFICIAL_CHANNELS)[number]): Promise<OfficialVideo[]> {
  const hit = cache.get(channel.id);
  if (hit && Date.now() - hit.at < TTL) return hit.videos;
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channel.id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { accept: "application/atom+xml, application/xml;q=0.9" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const videos = parseFeed(text.slice(0, MAX_BYTES), channel);
    cache.set(channel.id, { at: Date.now(), videos });
    void recordRun("youtube", true);
    return videos;
  } catch (error) {
    void recordRun("youtube", false, { error });
    // Flux indisponible : on garde l'ancienne liste si elle existe, sinon rien (jamais d'invention).
    return hit?.videos ?? [];
  }
}

export function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Vidéos officielles récentes, dédupliquées, les plus récentes d'abord. */
export async function officialVideos({ channels, query, limit = 24 }: { channels?: ChannelKey[]; query?: string; limit?: number } = {}): Promise<OfficialVideo[]> {
  const list = OFFICIAL_CHANNELS.filter((c) => !channels?.length || channels.includes(c.key));
  const all = (await Promise.all(list.map(channelVideos))).flat();
  const seen = new Set<string>();
  const terms = query ? fold(query).split(/\s+/).filter(Boolean).slice(0, 8) : [];
  return all
    .filter((v) => (seen.has(v.id) ? false : (seen.add(v.id), true)))
    .filter((v) => terms.every((t) => fold(v.title).includes(t)))
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
    .slice(0, Math.max(0, limit));
}

const GENERIC = new Set(["football", "club", "olympique", "olympic", "saint", "germain", "stade", "sporting", "racing", "union", "united", "city", "real", "athletic", "association", "de", "du", "la", "le", "les", "fc", "ac", "as", "sc", "rc", "cf", "afc", "ogc", "losc", "lille", "paris"]);

/** Mots qui désignent une équipe dans un titre (« Marseille », « OM », « PSG »…). */
export function teamTerms(team: Match["home"]): string[] {
  const name = fold(team.name);
  const terms = new Set<string>();
  for (const w of name.split(/[^a-z0-9]+/)) if (w.length >= 4 && !GENERIC.has(w)) terms.add(w);
  if (team.short && team.short.length >= 2) terms.add(fold(team.short));
  if (/paris saint|paris sg|\bpsg\b/.test(name)) ["psg", "paris saint-germain", "paris sg"].forEach((t) => terms.add(t));
  if (/marseille/.test(name)) terms.add("om");
  if (/lyon/.test(name)) terms.add("ol");
  if (/lille/.test(name)) terms.add("lille").add("losc");
  if (terms.size === 0) terms.add(name);
  return [...terms];
}

function mentions(title: string, terms: string[]): boolean {
  return terms.some((t) => (t.length <= 3 ? new RegExp(`(^|[^a-z0-9])${t}([^a-z0-9]|$)`).test(title) : title.includes(t)));
}

const SUMMARY = /resume|highlights|temps forts|all goals|tous les buts|extended|le film du match|goals?\s*&/;

/**
 * Vidéos officielles liées à un match : publiées à ± 3 jours du coup d'envoi et citant les équipes.
 * Une vidéo n'est qualifiée de « résumé du match » que si elle nomme les deux équipes, se présente
 * comme un résumé et paraît après le coup d'envoi ; sinon elle reste « vidéo officielle liée ».
 */
export async function matchHighlights(match: Match, limit = 6): Promise<MatchVideoItem[]> {
  const kickoff = Date.parse(match.kickoff);
  if (Number.isNaN(kickoff)) return [];
  const window = 3 * 86_400_000;
  const home = teamTerms(match.home);
  const away = teamTerms(match.away);
  const videos = await officialVideos({ limit: 200 });
  const scored: MatchVideoItem[] = [];
  for (const v of videos) {
    const t = Date.parse(v.published);
    if (Math.abs(t - kickoff) > window) continue;
    const title = fold(v.title);
    const h = mentions(title, home);
    const a = mentions(title, away);
    if (!h && !a) continue;
    const isSummaryWord = SUMMARY.test(title);
    const after = t >= kickoff;
    let score = (h ? 2 : 0) + (a ? 2 : 0) + (isSummaryWord ? 2 : 0) + (after ? 1 : 0);
    score -= Math.min(2, Math.abs(t - kickoff) / 86_400_000) * 0.5;
    const summary = h && a && isSummaryWord && after && match.status === "finished";
    // Une seule équipe citée sans contexte de match : trop faible pour être affichée.
    if (!(h && a) && score < 3) continue;
    scored.push({ ...v, relation: summary ? "summary" : "related", score: Math.round(score * 10) / 10 });
  }
  return scored.sort((x, y) => (x.relation === y.relation ? y.score - x.score : x.relation === "summary" ? -1 : 1)).slice(0, limit);
}
