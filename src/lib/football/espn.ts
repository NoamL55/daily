import "server-only";
import { after } from "next/server";
import { recordRun } from "@/lib/service-runs";
import { cached, configureLimiter, limitedFetch, peekCache, warmPersistentCache, type Cached } from "./cache";
import { CUPS, competitionByKey, leagueByKey, type Competition } from "./leagues";
import { PSG_TEAM_ID, psgSideOf, sameFixture } from "./season";
import type { Lineup, Match, MatchDetail, MatchEvent, MatchEventKind, MatchStat, MatchStatus, TeamRef } from "./types";

/**
 * Matchs de toutes les compétitions suivies, lus dans le flux public d'ESPN (gratuit, sans clé) : la saison entière
 * arrive en deux appels (un par année civile) et chaque match a ses buts, cartons, compositions et statistiques, alors que l'offre gratuite de TheSportsDB s'arrête à 15 matchs. Ce flux n'a pas de
 * documentation officielle : il peut changer ou s'arrêter. Une réponse illisible est une erreur, jamais une valeur devinée.
 */
const ID = "espn";
configureLimiter(ID, 40);
const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const ESPN_PSG = "160";

export const ESPN_SOURCE = { name: "ESPN", url: "https://www.espn.com/soccer/" } as const;
export const ESPN_MATCH_ID = /^espn-([a-z0-9-]{3,40})-(\d{1,12})$/;

type RawTeam = { id?: string; displayName?: string; abbreviation?: string; logo?: string; logos?: Array<{ href?: string }> };
type RawSide = { homeAway?: string; team?: RawTeam; score?: string; shootoutScore?: number };
type RawStatus = { displayClock?: string; type?: { name?: string; state?: string } };
type RawVenue = { fullName?: string; address?: { city?: string } };
type RawCompetition = { date?: string; timeValid?: boolean; status?: RawStatus; venue?: RawVenue; competitors?: RawSide[] };
type RawEvent = { id?: string; date?: string; season?: { year?: number; slug?: string }; competitions?: RawCompetition[] };
type RawPlayer = { starter?: boolean; jersey?: string; athlete?: { displayName?: string }; position?: { name?: string } };
type RawSummary = {
  header?: { id?: string; season?: { year?: number; name?: string }; competitions?: RawCompetition[] };
  gameInfo?: { venue?: RawVenue };
  keyEvents?: Array<{ id?: string; type?: { type?: string }; clock?: { displayValue?: string }; team?: { id?: string }; participants?: Array<{ athlete?: { displayName?: string } }>; shootout?: boolean }>;
  rosters?: Array<{ homeAway?: string; formation?: string; roster?: RawPlayer[] }>;
  boxscore?: { teams?: Array<{ homeAway?: string; statistics?: Array<{ name?: string; displayValue?: string }> }> };
};

const ROUNDS: Record<string, string> = {
  "qualifying-round": "Tour préliminaire",
  "league-phase": "Phase de ligue",
  playoff: "Barrage",
  "knockout-round-playoffs": "Barrages",
  "round-of-64": "32es de finale",
  "round-of-32": "16es de finale",
  "round-of-16": "Huitièmes de finale",
  quarterfinals: "Quarts de finale",
  semifinals: "Demi-finales",
  final: "Finale",
};
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];

/** « seventh-round » ou « Seventh Round » → « 7e tour » ; inconnu = absent. */
export function roundName(raw: string | undefined): string | undefined {
  const slug = raw?.trim().toLowerCase().replace(/\s+/g, "-") ?? "";
  if (ROUNDS[slug]) return ROUNDS[slug];
  if (/super-?cup|supercopa|trophee/.test(slug)) return "Finale";
  const n = ORDINALS.findIndex((o) => slug === `${o}-round`) + 1;
  return n ? `${n}${n === 1 ? "er" : "e"} tour` : undefined;
}

function statusOf(s: RawStatus | undefined): MatchStatus {
  const name = s?.type?.name ?? "";
  if (/POSTPONED|DELAYED/.test(name)) return "postponed";
  if (/CANCEL|ABANDON|FORFEIT/.test(name)) return "cancelled";
  if (/HALFTIME/.test(name)) return "halftime";
  if (s?.type?.state === "pre") return "scheduled";
  if (s?.type?.state === "in") return "live";
  if (s?.type?.state === "post") return "finished";
  return "unknown";
}

const int = (v: unknown): number | undefined => {
  const n = typeof v === "string" && v.trim() ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isInteger(n) ? n : undefined;
};
const team = (t: RawTeam): TeamRef => ({
  // Le PSG garde son identifiant DAILY : mêmes pages, mêmes couleurs, même suivi.
  id: t.id === ESPN_PSG ? PSG_TEAM_ID : `espn-${t.id}`,
  name: t.displayName!,
  short: t.abbreviation,
  badge: [t.logo, t.logos?.[0]?.href].find((u) => u?.startsWith("https://")),
});

function toMatch(cup: Competition, id: string | undefined, c: RawCompetition | undefined, round: string | undefined, year: number | undefined, venue?: RawVenue): Match | null {
  const home = c?.competitors?.find((x) => x.homeAway === "home");
  const away = c?.competitors?.find((x) => x.homeAway === "away");
  if (!id || !c?.date || Number.isNaN(Date.parse(c.date)) || !home?.team?.displayName || !away?.team?.displayName) return null;
  const status = statusOf(c.status);
  const [h, a] = [int(home.score), int(away.score)];
  const played = ["live", "halftime", "finished"].includes(status);
  const [ph, pa] = [int(home.shootoutScore), int(away.shootoutScore)];
  const place = venue ?? c.venue;
  return {
    id: `espn-${cup.key}-${id}`,
    provider: "espn",
    competition: { id: cup.id, name: cup.name, round, season: year ? `${year}-${year + 1}` : undefined },
    kickoff: new Date(c.date).toISOString(),
    ...(c.timeValid === false ? { timeUnknown: true } : {}),
    venue: place?.fullName,
    city: place?.address?.city,
    home: team(home.team),
    away: team(away.team),
    status,
    minute: status === "live" ? int(c.status?.displayClock?.match(/^\d+/)?.[0]) : undefined,
    score: played && h !== undefined && a !== undefined ? { home: h, away: a } : undefined,
    penalties: played && ph !== undefined && pa !== undefined ? { home: ph, away: pa } : undefined,
  };
}

/** Matchs d'une saison ; `season` vaut « 2026-2027 ». */
export function parseSeason(json: unknown, cup: Competition, season: string): Match[] {
  const events = (json as { events?: RawEvent[] } | null)?.events;
  if (!Array.isArray(events)) throw new Error("Réponse ESPN illisible");
  const year = Number(season.slice(0, 4));
  return events
    .filter((e) => e.season?.year === year)
    .map((e) => toMatch(cup, e.id, e.competitions?.[0], roundName(e.season?.slug), year))
    .filter((m): m is Match => m !== null);
}

const KINDS: Array<[RegExp, MatchEventKind]> = [
  [/own-?goal/, "own-goal"],
  [/penalty.*(miss|saved)/, "penalty-missed"],
  [/penalty/, "penalty-goal"],
  [/goal/, "goal"],
  [/second-yellow|yellow-red/, "second-yellow"],
  [/yellow/, "yellow"],
  [/red-card/, "red"],
  [/substitution/, "substitution"],
  [/var/, "var"],
];
/** Statistiques gardées : les plus parlantes, avec le facteur vers un pourcentage quand il en faut un. */
const STATS: Array<[name: string, label: string, unit?: string, factor?: number]> = [
  ["possessionPct", "Possession", "%"],
  ["totalShots", "Total shots"],
  ["shotsOnTarget", "Shots on target"],
  ["wonCorners", "Corners"],
  ["foulsCommitted", "Fouls"],
  ["offsides", "Offsides"],
  ["yellowCards", "Yellow cards"],
  ["redCards", "Red cards"],
  ["saves", "Saves"],
  ["accuratePasses", "Accurate passes"],
  ["passPct", "Passes %", "%", 100],
];

export function parseMatch(json: unknown, cup: Competition): MatchDetail | null {
  const d = json as RawSummary | null;
  const c = d?.header?.competitions?.[0];
  const base = toMatch(cup, d?.header?.id, c, roundName(d?.header?.season?.name?.split(",")[1]), d?.header?.season?.year, d?.gameInfo?.venue);
  if (!d || !base) return null;
  const homeId = c!.competitors!.find((x) => x.homeAway === "home")!.team!.id;
  const events: MatchEvent[] = [];
  for (const k of d.keyEvents ?? []) {
    const type = k.type?.type ?? "";
    const kind = KINDS.find(([re]) => re.test(type))?.[1];
    // Les tirs de la séance ont leur propre score ; les coups d'envoi et de sifflet n'apprennent rien.
    if (!kind || !k.id || !k.team?.id || k.shootout) continue;
    const time = k.clock?.displayValue?.match(/^(\d+)'(?:\+(\d+))?/);
    const [first, second] = (k.participants ?? []).map((p) => p.athlete?.displayName);
    // Remplacement : ESPN donne l'entrant puis le sortant ; DAILY attend le sortant puis l'entrant.
    const [player, related] = kind === "substitution" ? [second, first] : [first, second];
    events.push({ id: k.id, kind, minute: int(time?.[1]), extraMinute: int(time?.[2]), side: k.team.id === homeId ? "home" : "away", player, related });
  }
  const lineups = (d.rosters ?? [])
    .filter((r) => r.roster?.length)
    .map((r): Lineup => {
      const side = r.homeAway === "home" ? "home" : "away";
      const players = r.roster!.filter((p) => p.athlete?.displayName).map((p) => ({ name: p.athlete!.displayName!, number: int(p.jersey), position: p.position?.name === "Substitute" ? undefined : p.position?.name, substitute: p.starter !== true }));
      return { side, team: base[side], formation: r.formation, players, confirmed: base.status !== "scheduled" };
    });
  const value = (side: string, name: string, factor = 1) => {
    const raw = d.boxscore?.teams?.find((t) => t.homeAway === side)?.statistics?.find((s) => s.name === name)?.displayValue;
    const n = raw === undefined || raw === "" ? NaN : Number(raw);
    return Number.isFinite(n) ? Math.round(n * factor * 10) / 10 : null;
  };
  const stats: MatchStat[] = STATS.map(([key, label, unit, factor]) => ({ key, label, unit, home: value("home", key, factor), away: value("away", key, factor) })).filter((s) => s.home !== null || s.away !== null);
  return { ...base, events, lineups, stats };
}

async function get(path: string): Promise<unknown> {
  try {
    const res = await limitedFetch(ID, `${BASE}/${path}`, { headers: { Accept: "application/json" } });
    const json = await res.json();
    void recordRun("espn", true);
    return json;
  } catch (error) {
    void recordRun("espn", false, { error });
    throw error;
  }
}

/** Durée de vie : une minute pendant un match, une heure en période de coupe, douze heures sinon. */
export function seasonTtl(matches: Match[], now = Date.now()): number {
  const near = (ms: number) => matches.some((m) => Math.abs(Date.parse(m.kickoff) - now) < ms);
  if (matches.some((m) => m.status === "live" || m.status === "halftime")) return MIN;
  if (matches.some((m) => m.status === "scheduled" && Math.abs(Date.parse(m.kickoff) - now) < 3 * 60 * MIN)) return 2 * MIN;
  return near(3 * DAY) ? 60 * MIN : 12 * 60 * MIN;
}

/**
 * Saison complète d'une compétition. La saison entière est relue une fois par jour ; entre-temps, seul le mois en
 * cours est rafraîchi (réponse six fois plus légère), ce qui suffit aux scores et aux changements d'horaire proches.
 */
export async function espnSeason(cup: Competition, season: string): Promise<Cached<Match[]>> {
  const year = Number(season.slice(0, 4));
  const path = (dates: string) => `${cup.code}/scoreboard?dates=${dates}&limit=1000`;
  const sorted = (list: Match[]) => [...new Map(list.map((m) => [m.id, m])).values()].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  const key = `espn:${cup.key}:${season}`;
  try {
    const full = await cached(key, DAY, async () => sorted((await Promise.all([year, year + 1].map((y) => get(path(String(y)))))).flatMap((json) => parseSeason(json, cup, season))));
    const ttl = seasonTtl(full.value);
    // Saison passée, liste fraîche ou fournisseur en panne : rien de plus à demander.
    if (full.stale || Date.now() - Date.parse(full.fetchedAt) < ttl || !full.value.some((m) => Date.parse(m.kickoff) > Date.now() - 7 * DAY)) return full;
    const month = new Date().toISOString().slice(0, 7).replace("-", "");
    const monthKey = `${key}:${month}`;
    const known = peekCache<Match[]>(monthKey)?.value ?? full.value;
    const recent = await cached(monthKey, seasonTtl(known), async () => parseSeason(await get(path(month)), cup, season)).catch(() => null);
    return recent ? { ...recent, value: sorted([...full.value, ...recent.value]) } : full;
  } catch (error) {
    return { value: [], fetchedAt: new Date().toISOString(), stale: true, error: error instanceof Error ? error.message : "Fournisseur indisponible" };
  }
}

export async function espnMatch(id: string): Promise<MatchDetail | null> {
  const [, key, event] = id.match(ESPN_MATCH_ID) ?? [];
  const cup = competitionByKey(key);
  return cup ? parseMatch(await get(`${cup.code}/summary?event=${event}`), cup) : null;
}

/** Compétitions que le PSG peut jouer. */
const PSG_COMPETITIONS = (): Competition[] => [leagueByKey("ligue-1"), leagueByKey("ligue-des-champions"), ...CUPS.filter((c) => c.psg)];

async function loadPsg(season: string): Promise<Match[]> {
  const lists = await Promise.all(PSG_COMPETITIONS().map((c) => espnSeason(c, season)));
  if (lists.every((l) => l.stale && !l.value.length)) throw new Error(lists[0].error ?? "Fournisseur indisponible");
  return lists.flatMap((l) => l.value).filter((m) => psgSideOf(m)).sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
}

/** Autour d'un match : seulement le mois en cours, réponse légère, posé sur la liste déjà gardée. */
async function loadPsgNow(season: string, known: Match[]): Promise<Match[]> {
  const month = new Date().toISOString().slice(0, 7).replace("-", "");
  const recent = await Promise.all(PSG_COMPETITIONS().map(async (c) => parseSeason(await get(`${c.code}/scoreboard?dates=${month}&limit=1000`), c, season)));
  const all = new Map([...known, ...recent.flat().filter((m) => psgSideOf(m))].map((m) => [m.id, m]));
  return [...all.values()].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
}

/** Attente maximale d'une page : au-delà, elle s'affiche avec ce qui est connu et la lecture se termine derrière. */
const PATIENCE_MS = 2500;

/**
 * Tous les matchs du PSG d'une saison, championnat et coupes. La liste (courte) est gardée en base : l'accueil l'affiche
 * tout de suite et la rafraîchit après l'envoi de la page, sauf autour d'un match, où elle est relue d'abord.
 */
export async function psgEspnMatches(season: string): Promise<Match[]> {
  const key = `psg-espn:${season}`;
  await warmPersistentCache();
  const hit = peekCache<Match[]>(key);
  const ttl = seasonTtl(hit?.value ?? []);
  const nearMatch = ttl <= 2 * MIN;
  const refresh = () => cached(key, ttl, () => (hit && nearMatch ? loadPsgNow(season, hit.value) : loadPsg(season))).then((r) => r.value, () => hit?.value ?? []);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  if (hit && !nearMatch && Date.now() - hit.at < 7 * DAY) {
    try {
      after(refresh);
      return hit.value;
    } catch {
      // Hors d'une requête (boucle des notifications) : lecture directe.
    }
  }
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<Match[]>((resolve) => (timer = setTimeout(() => resolve(hit?.value ?? []), PATIENCE_MS)));
  return Promise.race([refresh(), late]).finally(() => clearTimeout(timer));
}

/** Ajoute à une liste les matchs qu'elle ne contient pas déjà, dans l'ordre chronologique. */
export function addMissing(list: Match[], extra: Match[]): Match[] {
  const added = extra.filter((m) => !list.some((x) => sameFixture(x, m)));
  return added.length ? [...list, ...added].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff)) : list;
}
