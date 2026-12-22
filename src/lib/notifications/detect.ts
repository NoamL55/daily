import type { Match } from "@/lib/football/types";
import { formatTime } from "@/lib/time";
import { cut, goalText, goalsOf, lineupText, shortList } from "./details";
import type { Draft, Prefs } from "./types";

/** Détection des nouveautés : fonctions pures « état précédent + données actuelles → alertes + nouvel état ». */

/* ---------- MyGES ---------- */

export type MygesCourse = { id: string; name: string; startAt: string; endAt?: string; room?: string | null; teacher?: string | null; status: string; firstSeenAt: string; changes: Array<{ field: string; from: string | null; to: string | null; at: string }> };
export type MygesState = { cursor: string; grades: string[] | null; files: string[] | null };
export type MygesInput = {
  courses: MygesCourse[];
  /** null : partie absente ou jamais synchronisée (on ne conclut rien). */
  grades: Array<{ course: string; grades: number[]; exam: number | null }> | null;
  files: Array<{ id: string; name: string; course: string }> | null;
};

const DAY = 86400_000;
const NOTIFIED_FIELDS = new Set(["horaire", "horaire de fin", "salle", "campus", "statut"]);
/** Au-delà, un seul message groupé. */
const GROUP_FROM = 4;
/** La synchro lit 60 jours : un cours qui entre dans cette fenêtre par le bout n'est pas une nouveauté à annoncer. */
const NEW_COURSE_DAYS = 45;

const when = (iso: string) => `${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }).format(new Date(iso))} à ${formatTime(iso)}`;

function gradeKeys(list: NonNullable<MygesInput["grades"]>): string[] {
  const out: string[] = [];
  for (const g of list) {
    const seen = new Map<number, number>();
    for (const v of g.grades) {
      seen.set(v, (seen.get(v) ?? 0) + 1);
      out.push(`${g.course}|cc|${v}|${seen.get(v)}`);
    }
    if (g.exam !== null) out.push(`${g.course}|exam|${g.exam}`);
  }
  return out;
}

const slot = (c: MygesCourse) => `${when(c.startAt)}${c.endAt ? `–${formatTime(c.endAt)}` : ""}`;
const place = (c: MygesCourse) => [c.room ? `salle ${c.room}` : null, c.teacher ? `avec ${c.teacher}` : null].filter(Boolean).join(", ");
/** Matières concernées, sans répétition. */
const subjects = (names: string[]) => shortList([...new Set(names)]);

const group = (list: Draft[], single: Omit<Draft, "category">): Draft[] => (list.length >= GROUP_FROM ? [{ category: "myges", ...single }] : list);

const gradeText = (key: string) => {
  const [course, kind, value] = key.split("|");
  return `${course} : ${Number(value).toLocaleString("fr-FR")}/20 (${kind === "exam" ? "examen" : "contrôle continu"})`;
};

/** Première synchronisation : on mémorise l'existant sans rien annoncer. */
export function mygesEvents(prev: MygesState | null, input: MygesInput, now: Date): { drafts: Draft[]; state: MygesState } {
  const grades = input.grades ? gradeKeys(input.grades) : null;
  const files = input.files ? input.files.map((f) => f.id) : null;
  const state: MygesState = { cursor: now.toISOString(), grades: grades ?? prev?.grades ?? null, files: files ?? prev?.files ?? null };
  if (!prev) return { drafts: [], state };

  const changes: Draft[] = [];
  const added: Draft[] = [];
  for (const c of input.courses) {
    if (Date.parse(c.startAt) <= now.getTime()) continue;
    if (c.firstSeenAt > prev.cursor) {
      if (c.status !== "cancelled" && Date.parse(c.startAt) - Date.parse(c.firstSeenAt) < NEW_COURSE_DAYS * DAY)
        added.push({ dedupeKey: `myges:nouveau:${c.id}`, category: "myges", title: "Nouveau cours", body: [`${c.name}, ${slot(c)}`, place(c)].filter(Boolean).join(" · "), href: "/ecole?vue=planning", expiresAt: c.startAt });
      continue;
    }
    const recent = c.changes.filter((x) => x.at > prev.cursor && NOTIFIED_FIELDS.has(x.field));
    if (!recent.length) continue;
    const last = recent[recent.length - 1];
    const cancelled = recent.some((x) => x.field === "statut" && x.to === "annulé") && c.status === "cancelled";
    const fields = new Set(recent.map((x) => x.field));
    const title = cancelled ? "Cours annulé" : fields.has("statut") ? "Cours rétabli" : fields.has("horaire") || fields.has("horaire de fin") ? "Horaire de cours modifié" : fields.has("salle") ? "Changement de salle" : "Changement de campus";
    const room = recent.filter((x) => x.field === "salle" || x.field === "campus").map((x) => `${x.field} : ${x.from ?? "non précisé"} → ${x.to ?? "non précisé"}`);
    const moved = recent.filter((x) => x.field === "horaire" && x.from).pop();
    const before = moved && !Number.isNaN(Date.parse(moved.from!)) ? [`avant : ${when(moved.from!)}`] : [];
    changes.push({ dedupeKey: `myges:modif:${c.id}:${last.at}`, category: "myges", title, body: [`${c.name}, ${slot(c)}`, ...(cancelled ? [] : [...before, ...room, ...(room.length ? [] : [place(c)])])].filter(Boolean).join(" · "), href: "/ecole?vue=planning", expiresAt: c.startAt });
  }

  const newGrades: Draft[] = [];
  if (grades && prev.grades) {
    const known = new Set(prev.grades);
    for (const k of grades) if (!known.has(k)) newGrades.push({ dedupeKey: `myges:note:${k}`, category: "myges", title: "Nouvelle note", body: gradeText(k), href: "/ecole?vue=notes" });
  }
  const newFiles: Draft[] = [];
  if (input.files && prev.files) {
    const known = new Set(prev.files);
    for (const f of input.files) if (!known.has(f.id)) newFiles.push({ dedupeKey: `myges:support:${f.id}`, category: "myges", title: "Nouveau support de cours", body: `${f.course} : ${f.name}`, href: "/ecole?vue=cours" });
  }

  const stamp = prev.cursor;
  return {
    drafts: [
      ...group(changes, { dedupeKey: `myges:modifs:${stamp}`, title: `${changes.length} cours modifiés`, body: `${subjects(changes.map((d) => d.body.split(", ")[0]))}. Horaires, salles ou annulations.`, href: "/ecole?vue=planning" }),
      ...group(added, { dedupeKey: `myges:nouveaux:${stamp}`, title: `${added.length} nouveaux cours`, body: subjects(added.map((d) => d.body.split(", ")[0])), href: "/ecole?vue=planning" }),
      ...group(newGrades, { dedupeKey: `myges:notes:${stamp}`, title: `${newGrades.length} nouvelles notes`, body: shortList(newGrades.map((d) => d.body), 4), href: "/ecole?vue=notes" }),
      ...group(newFiles, { dedupeKey: `myges:supports:${stamp}`, title: `${newFiles.length} nouveaux supports de cours`, body: shortList(newFiles.map((d) => d.body)), href: "/ecole?vue=cours" }),
    ],
    state,
  };
}

/* ---------- PSG ---------- */

export type MatchState = { id: string; kickoff: string; status: Match["status"]; score: { home: number; away: number } | null; seq: number; lineup: boolean };

const MIN = 60_000;

export function matchEvents(prev: MatchState | null, match: Match, hasLineup: boolean, sport: Prefs["sport"], now: Date): { drafts: Draft[]; state: MatchState } {
  const same = prev?.id === match.id ? prev : null;
  const score = match.score ?? same?.score ?? null;
  const state: MatchState = { id: match.id, kickoff: match.kickoff, status: match.status, score, seq: same?.seq ?? 0, lineup: hasLineup || Boolean(same?.lineup) };
  const drafts: Draft[] = [];
  const teams = `${match.home.name} – ${match.away.name}`;
  const line = score ? `${match.home.name} ${score.home} – ${score.away} ${match.away.name}` : teams;
  // Buteurs : seulement si le fournisseur en a publié autant que de buts au score.
  const goals = goalsOf(match);
  const scorer = match.score && goals.length === match.score.home + match.score.away && goals.length ? goalText(goals[goals.length - 1]) : null;
  const kick = Date.parse(match.kickoff);
  const t = now.getTime();
  const add = (key: string, title: string, body: string, minutes: number) => drafts.push({ dedupeKey: `psg:${match.id}:${key}`, category: "psg", title, body, href: `/psg/match/${match.id}`, expiresAt: new Date(t + minutes * MIN).toISOString() });
  const running = match.status === "live" || match.status === "halftime";

  if (same && match.status !== same.status && (match.status === "postponed" || match.status === "cancelled")) {
    add(`${match.status}:${same.kickoff}`, match.status === "postponed" ? "Match reporté" : "Match annulé", teams, 24 * 60);
    return { drafts, state };
  }
  if (same && match.status === "scheduled" && Math.abs(kick - Date.parse(same.kickoff)) >= 10 * MIN) add(`horaire:${match.kickoff}`, "Horaire du match modifié", `${teams}, ${when(match.kickoff)}`, 24 * 60);
  if (sport.lineup && hasLineup && !same?.lineup && t < kick) add("compo", "Composition disponible", lineupText(match) ?? teams, 120);
  if (sport.kickoff && t >= kick && t < kick + 15 * MIN && (running || match.status === "scheduled")) add(`debut:${match.kickoff}`, "Coup d'envoi", [teams, match.competition.name, match.venue].filter(Boolean).join(" · "), 20);

  if (same?.score || (same && running && match.score)) {
    const before = same.score ?? { home: 0, away: 0 };
    const now2 = match.score ?? before;
    const down = now2.home < before.home || now2.away < before.away;
    const up = now2.home > before.home || now2.away > before.away;
    if (up || down) {
      state.seq += 1;
      // Un but retiré (VAR ou correction du fournisseur) est annoncé comme tel ; le numéro d'ordre évite tout doublon.
      if (sport.goals && match.status !== "finished") add(`score:${state.seq}`, down ? "But annulé, score corrigé" : "But !", [line, down ? null : scorer].filter(Boolean).join(" · "), 15);
    }
  }
  if (sport.end && same && same.status !== "finished" && match.status === "finished") add("fin", "Match terminé", [line, match.competition.name, goals.length ? `Buts : ${shortList(goals.map((e) => goalText(e).split(", passe")[0]), 6)}` : null].filter(Boolean).join(" · "), 12 * 60);
  return { drafts, state };
}

/* ---------- GitHub ---------- */

export type RepoCommit = { sha: string; message: string; date: string };
export type RepoRelease = { tag: string; name: string | null; publishedAt: string };

/** Évolution importante : version publiée, fusion d'une demande, nouveauté, sécurité ou rupture. Le reste est ignoré. */
export const isImportantCommit = (message: string) => /^(feat|security)(\([^)]*\))?!?:/i.test(message) || /^\w+(\([^)]*\))?!:/.test(message) || /^Merge pull request #\d+/.test(message) || /BREAKING CHANGE/.test(message);

export function repoEvents(repo: string, cursor: string | null, commits: RepoCommit[], releases: RepoRelease[]): { drafts: Draft[]; cursor: string | null } {
  const dates = [...commits.map((c) => c.date), ...releases.map((r) => r.publishedAt)].sort();
  const latest = dates.length ? dates[dates.length - 1] : cursor;
  const next = cursor && latest && cursor > latest ? cursor : latest;
  if (!cursor) return { drafts: [], cursor: next };
  const name = repo.split("/")[1];
  const drafts: Draft[] = releases.filter((r) => r.publishedAt > cursor).map((r) => ({ dedupeKey: `github:${repo}:version:${r.tag}`, category: "github", title: `${name} : version ${r.tag}`, body: r.name && r.name !== r.tag ? r.name : "Nouvelle version publiée", href: "/projets" }));
  const important = commits.filter((c) => c.date > cursor && isImportantCommit(c.message));
  if (important.length) drafts.push({ dedupeKey: `github:${repo}:${important[0].sha}`, category: "github", title: important.length > 1 ? `${name} : ${important.length} évolutions` : `${name} : nouveauté`, body: shortList(important.map((c) => cut(c.message.split("\n")[0].replace(/^\w+(\([^)]*\))?!?:\s*/, ""), 90))), href: "/projets" });
  return { drafts, cursor: next };
}
