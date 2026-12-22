import type { Match, MatchDetail, MatchEvent } from "@/lib/football/types";
import type { Briefing } from "@/lib/schema/briefing";
import { courseBlocks, type CourseBlock, type Session } from "@/lib/school/blocks";
import { isTechnicalText } from "@/lib/quality";
import { formatTime } from "@/lib/time";
import type { Draft } from "./types";

/** Le détail utile d'une alerte : ce qu'on veut savoir sans ouvrir DAILY. Fonctions pures, uniquement des données reçues. */

export const cut = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : t;
};
const list = (names: string[], max = 3) => `${names.slice(0, max).join(", ")}${names.length > max ? ` et ${names.length - max} autre${names.length > max + 1 ? "s" : ""}` : ""}`;
export { list as shortList };

/** Contenu de l'alerte du matin : mails à traiter, trajet touché, une du jour, PSG. */
export function briefingText(b: Briefing): { title: string; body: string } {
  const todo = b.importantEmails.filter((e) => e.state === "urgent" || e.state === "action");
  const urgent = todo.filter((e) => e.state === "urgent");
  const trip = b.transport?.disruptions.find((d) => d.impactOnTrip !== "none");
  const articles = [...b.news.world, ...b.news.france, ...b.news.paris, ...b.technology.articles, ...b.psg.news, ...b.gaming.articles];
  const lead = articles.find((a) => a.id === b.headlineArticleId) ?? articles.find((a) => a.importance === "lead") ?? articles[0];
  const alert = b.technology.securityAlerts.find((a) => a.severity === "critical");
  const parts = [
    lead ? cut(lead.title, 110) : null,
    todo.length ? `${todo.length} mail${todo.length > 1 ? "s" : ""} à traiter${urgent[0] ? `, urgent : ${cut(urgent[0].subject, 60)}` : ""}` : null,
    trip ? `Ligne ${b.transport!.line} : ${cut(trip.title, 70)}` : null,
    alert ? `Sécurité : ${cut(alert.title, 70)}` : null,
    b.weather?.alert ? `Météo : ${cut(b.weather.alert, 70)}` : null,
  ].filter(Boolean);
  const title = b.greeting && b.greeting.length <= 48 && !isTechnicalText(b.greeting) ? b.greeting : "Ton briefing est prêt";
  return { title, body: parts.length ? parts.join("\n") : "Ton briefing du jour est disponible." };
}

export function disruptionText(d: NonNullable<Briefing["transport"]>["disruptions"][number], alternatives: string[] | undefined): string {
  return [
    d.impactOnTrip === "blocking" ? "Ton trajet est bloqué" : "Ton trajet est en partie touché",
    d.from && d.to ? `entre ${d.from} et ${d.to}` : null,
    d.end ? `jusqu'à ${d.end}` : null,
  ].filter(Boolean).join(", ") + "." + (alternatives?.[0] ? ` Solution : ${cut(alternatives[0], 140)}` : d.description ? ` ${cut(d.description, 140)}` : "");
}

const minute = (e: MatchEvent) => (e.minute === undefined ? "" : ` (${e.minute}${e.extraMinute ? `+${e.extraMinute}` : ""}')`);
const GOALS = new Set(["goal", "penalty-goal", "own-goal"]);
export const goalsOf = (m: Match): MatchEvent[] => ((m as Partial<MatchDetail>).events ?? []).filter((e) => GOALS.has(e.kind) && e.player);
export const goalText = (e: MatchEvent) => `${e.player}${minute(e)}${e.kind === "own-goal" ? ", contre son camp" : e.kind === "penalty-goal" ? ", sur penalty" : ""}${e.related && e.kind === "goal" ? `, passe de ${e.related}` : ""}`;

export function lineupText(m: Match): string | null {
  const l = (m as Partial<MatchDetail>).lineups?.find((x) => /paris/i.test(x.team.name)) ?? (m as Partial<MatchDetail>).lineups?.[0];
  const names = l?.players.filter((p) => !p.substitute).slice(0, 11).map((p) => p.name) ?? [];
  return names.length ? `${l!.team.name}${l!.formation ? ` (${l!.formation})` : ""} : ${names.join(", ")}` : null;
}

/* ---------- Fin de cours ---------- */

const MIN = 60_000;
/** Un résumé se demande dans les 3 heures qui suivent ; ensuite il reste possible dans l'espace École. */
const ASK_WINDOW = 180 * MIN;

export function courseEnds(sessions: Session[], noted: ReadonlySet<string>, owner: string | null, now: Date): { drafts: Draft[]; next: Date | null } {
  const blocks = courseBlocks(sessions);
  const t = now.getTime();
  const drafts = blocks.filter((b) => Date.parse(b.endAt) <= t && Date.parse(b.endAt) > t - ASK_WINDOW && !b.ids.some((id) => noted.has(id))).map((b) => courseEndDraft(b, owner));
  const future = blocks.map((b) => Date.parse(b.endAt)).filter((x) => x > t);
  return { drafts, next: future.length ? new Date(Math.min(...future)) : null };
}

export function courseEndDraft(b: CourseBlock, owner: string | null): Draft {
  return {
    dedupeKey: `cours:${b.id}:${b.startAt.slice(0, 10)}`,
    category: "cours",
    title: `Petit résumé${owner ? ` ${owner}` : ""} ?`,
    body: `${cut(b.name, 90)}, ${formatTime(b.startAt)}–${formatTime(b.endAt)}${b.teacher ? ` avec ${b.teacher}` : ""}. Deux phrases, écrites ou dictées.`,
    href: `/ecole?vue=resumes&cours=${encodeURIComponent(b.id)}`,
    dueAt: b.endAt,
    expiresAt: new Date(Date.parse(b.endAt) + ASK_WINDOW).toISOString(),
  };
}
