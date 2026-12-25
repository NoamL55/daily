import "server-only";
import { createHash } from "node:crypto";
import { loadBriefing } from "@/lib/briefings";
import { databaseConfigured, db } from "@/lib/db/client";
import { boxActive, boxMoved, runBox, type BoxHint } from "@/lib/mailbox/box";
import { isPsg, matchDetail, psgOverview } from "@/lib/football";
import type { Match } from "@/lib/football/types";
import type { MygesFile, MygesGrade, MygesYearCourse } from "@/lib/myges/client";
import { listCourseNotes } from "@/lib/school/notes";
import { accountStatus, storedCourses, storedData, syncMyges, type CourseFilesPayload } from "@/lib/myges/sync";
import { listItems } from "@/lib/planner/repo";
import { publicationStatusFile } from "@/lib/publication";
import { logPublication } from "@/lib/publication-log";
import { publicOrigin } from "@/lib/public-origin";
import { checkVisible } from "@/lib/visibility";
import { getBaseStore, getLiveStore, getStore } from "@/lib/store";
import { sanitizeRunText } from "@/lib/service-runs";
import { buildContext } from "@/lib/context";
import { addDays, formatTime, parisParts, todayParis } from "@/lib/time";
import { loadPlan, loadTripSettings } from "@/lib/trips/load";
import { eveningText, morningChange } from "@/lib/trips/plan";
import { matchEvents, mygesEvents, repoEvents, type MatchState, type MygesCourse, type MygesState } from "./detect";
import { briefingText, courseEnds, disruptionText } from "./details";
import { deliver, nextRetryAt, route } from "./dispatch";
import { parisInstant, quietWindow, suppression } from "./policy";
import type { Sender } from "./push";
import { planBriefingReminders, planReminders } from "./reminders";
import { readShabbat, refreshShabbat } from "./shabbat";
import { emit, getPrefs, getState, purgeOld, setState } from "./store";
import type { Prefs } from "./types";

/**
 * Planificateur. Un passage (« tick ») traite tout ce qui est dû puis calcule le prochain réveil utile.
 * Entre deux réveils, rien ne tourne et la base dort : c'est ce qui garde le coût à 0 € (voir docs/DAILY-NOTIFICATIONS.md).
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const LATE = 24 * HOUR;

export type SchedulerState = { generation: number; runId: string | null; deployment: string; startedAt: string; lastTickAt: string | null; nextAt: string; lastError: string | null };
type Due = { myges?: string; psg?: string; github?: string; daily?: string };
type BriefingState = { announced: string | null; signature: string | null; invalid: { date: string; errors: number; at: string } | null };

/** Mémoire portée par la boucle durable : évite de réveiller la base pour rien. */
export type TickHint = { plannedAt: string; dbAt: string; signature: string | null; box?: BoxHint } | null;
export type TickResult = { stop: boolean; next: string; hint: TickHint };

const isDue = (at: string | undefined, now: Date) => !at || Date.parse(at) <= now.getTime();

/** Signature de l'édition du jour (fichier et actualisations). Avec le dépôt seul, elle se lit sans réveiller la base. */
async function briefingSignature(today: string, store = getStore()): Promise<string | null> {
  const index = await store.index();
  const files = (index.updates[today] ?? []).map((name) => `${name}:${index.revisions?.[`${today}/${name}`] ?? ""}`);
  return index.briefings.includes(today) ? [today, index.revisions?.[today], ...files].filter(Boolean).join(",") : null;
}

async function checkBriefing(prefs: Prefs, now: Date): Promise<string | null> {
  const today = todayParis(now);
  const signature = await briefingSignature(today);
  const state = await getState<BriefingState>("briefing");
  if (!signature) {
    if (!state) await setState("briefing", { announced: null, signature: null, invalid: null } satisfies BriefingState);
    return null;
  }
  const loaded = await loadBriefing(today);
  if (!loaded) return null;
  if (!loaded.ok) {
    // Édition refusée : jamais d'annonce de réussite, l'erreur est visible dans la page Notifications.
    await setState("briefing", { announced: state?.announced ?? null, signature, invalid: { date: today, errors: loaded.errors.length, at: now.toISOString() } } satisfies BriefingState);
    // Pas encore valide : on continue de vérifier au rythme du matin, une correction garde le même nom de fichier.
    return null;
  }
  const b = loaded.value.briefing;
  if (b.status === "draft") return null;
  // Tout premier passage : l'édition déjà en ligne est mémorisée sans être annoncée.
  if (state && state.announced !== today)
    await emit({ dedupeKey: `briefing:${today}`, category: "briefing", ...briefingText(b), href: "/", expiresAt: new Date(now.getTime() + 14 * HOUR).toISOString() }, prefs, now);
  const tr = b.transport;
  if (state && tr?.sources.length && ["disrupted", "interrupted", "works"].includes(tr.status) && now.getTime() - Date.parse(tr.checkedAt) < 3 * HOUR)
    for (const x of tr.disruptions) if (x.impactOnTrip !== "none") await emit({ dedupeKey: `transport:${today}:${x.id}`, category: "transports", title: `Ligne ${tr.line} : ${x.title}`, body: disruptionText(x, tr.alternatives), href: "/transports", expiresAt: new Date(now.getTime() + 3 * HOUR).toISOString() }, prefs, now);
  await setState("briefing", { announced: today, signature, invalid: null } satisfies BriefingState);
  // La boucle compare ensuite le dépôt à lui-même : une publication en base la réveille directement.
  return briefingSignature(today, getBaseStore());
}

/**
 * Dépose l'état réel de la publication dans le dépôt privé, seulement quand il change : c'est ainsi que ChatGPT sait
 * si son édition est validée et en ligne. Lu et écrit par le serveur, avec le jeton que DAILY possède déjà.
 */
export async function reportPublication(now: Date): Promise<void> {
  const { key, json } = await publicationStatusFile(now);
  const hash = createHash("sha256").update(key).digest("hex");
  if ((await getState<{ hash: string }>("publication-status"))?.hash === hash) return;
  await getStore().writePublicationStatus(json);
  await setState("publication-status", { hash, at: now.toISOString() });
}

/** Dernière lecture du dépôt par la boucle ou par un signal de GitHub, pour l'administration. */
export type RepoSync = { at: string; by: "signal" | "boucle"; signature: string | null; foreign?: string | null };

/** Compare le dépôt à la dernière lecture. Une édition du jour nouvelle ou modifiée est contrôlée à l'écran puis notée. */
export async function noteRepoSync(now: Date, by: RepoSync["by"], origin: string): Promise<boolean> {
  const today = todayParis(now);
  const signature = await briefingSignature(today, getBaseStore());
  const before = await getState<RepoSync>("depot");
  // Les copies de ce que DAILY a lui-même publié changent aussi le dépôt : seuls les fichiers venus d'ailleurs comptent.
  const files = signature ? await getLiveStore()?.foreignFiles(today) : [];
  const foreign = files ? files.sort().join(",") || null : signature;
  await setState("depot", { at: now.toISOString(), by, signature, foreign } satisfies RepoSync);
  if (!foreign || before?.foreign === foreign) return false;
  const [loaded, seen] = [await loadBriefing(today), await checkVisible(today, origin, now)];
  await logPublication({ channel: "github", action: "dépôt lu", edition: today, ok: Boolean(loaded?.ok), visible: seen.visible, ms: null, errors: [...(loaded && !loaded.ok ? loaded.errors : []), ...(seen.reason ? [seen.reason] : [])] });
  return true;
}

/** Rappels dus, et heure du prochain. */
async function checkReminders(prefs: Prefs, now: Date): Promise<Date | null> {
  const init = (await getState<{ at: string }>("init")) ?? { at: now.toISOString() };
  await setState("init", init);
  const from = new Date(Math.max(now.getTime() - LATE, Date.parse(init.at)));
  const to = new Date(now.getTime() + 3 * 86400_000);
  const items = await listItems(from, new Date(to.getTime() + 31 * 86400_000), { includeUndated: false });
  const today = todayParis(now);
  const loaded = await loadBriefing(today).catch(() => null);
  const all = [...planReminders(items, prefs, from, to), ...(loaded?.ok ? planBriefingReminders(today, loaded.value.briefing.schedule, prefs, from, to) : [])];
  let next: number | null = null;
  for (const r of all) {
    const due = Date.parse(r.dueAt);
    if (due > now.getTime()) {
      next = next === null ? due : Math.min(next, due);
      continue;
    }
    if (Date.parse(r.expiresAt) > now.getTime()) await emit(r, prefs, now);
  }
  return next === null ? null : new Date(next);
}

/** Fin de cours : invite à écrire ou dicter un résumé. Des séances consécutives de la même matière ne comptent qu'une fois. */
export async function checkCourseEnds(prefs: Prefs, now: Date): Promise<Date | null> {
  const from = new Date(now.getTime() - 24 * HOUR);
  const [sessions, notes] = await Promise.all([storedCourses(from, new Date(now.getTime() + 4 * 24 * HOUR)), listCourseNotes(from)]);
  const r = courseEnds(sessions, new Set(notes.flatMap((n) => n.courseIds)), process.env.DAILY_OWNER_NAME?.trim() || null, now);
  for (const x of r.drafts) await emit(x, prefs, now);
  return r.next;
}

type TripState = { evening: string | null; plan: { date: string; leaveAt: string | null } | null };

/**
 * Le soir : réveil et départ du lendemain, une seule fois. Le matin : nouveau calcul à l'approche du départ,
 * annoncé seulement s'il avance ou si le trajet est bloqué. Ne dépend pas de la publication du briefing.
 */
export async function checkTrips(prefs: Prefs, now: Date): Promise<Date | null> {
  if (!prefs.categories.trajet) return null;
  const s = await loadTripSettings();
  const today = todayParis(now);
  const tomorrow = addDays(today, 1);
  const state: TripState = (await getState<TripState>("trips-plan")) ?? { evening: null, plan: null };
  const next: number[] = [];
  const evening = parisInstant(today, s.evening.time);
  const wantsMorning = s.morning.enabled || s.leaveAlert.enabled;

  if (s.evening.enabled || wantsMorning || s.shareSnapshot) {
    next.push((now < evening ? evening : parisInstant(tomorrow, s.evening.time)).getTime());
    if (now >= evening && state.evening !== today) {
      const plan = await loadPlan(tomorrow, now, s);
      if (s.evening.enabled) await emit({ dedupeKey: `soir:${tomorrow}`, category: "trajet", title: "Demain", body: eveningText(plan), href: "/transports", expiresAt: parisInstant(tomorrow, "02:00").toISOString() }, prefs, now);
      state.evening = today;
      state.plan = { date: tomorrow, leaveAt: plan.leaveAt };
      await setState("trips-plan", state);
      if (s.shareSnapshot) await getStore().writeContext(JSON.stringify(await buildContext(now, { profile: false }), null, 2), `Contexte du ${today}`);
    }
  }

  if (wantsMorning && now < evening) {
    if (state.plan?.date !== today) {
      state.plan = { date: today, leaveAt: (await loadPlan(today, now, s)).leaveAt };
      await setState("trips-plan", state);
    }
    const planned = state.plan.leaveAt ? Date.parse(state.plan.leaveAt) : null;
    if (planned && now.getTime() < planned) {
      const checks = [90, 60, 30, 15, ...(s.leaveAlert.enabled ? [s.leaveAlert.before] : [])].map((m) => planned - m * MIN);
      next.push(...checks.filter((t) => t > now.getTime()));
      if (now.getTime() >= planned - 95 * MIN) {
        const plan = await loadPlan(today, now, s);
        const until = new Date(planned).toISOString();
        const earlier = morningChange(state.plan, plan, s.morning.threshold);
        if (s.morning.enabled && plan.impact.kind === "blocking") await emit({ dedupeKey: `matin:${today}:bloque`, category: "trajet", title: "Trajet bloqué", body: plan.message, href: "/transports", expiresAt: until }, prefs, now);
        else if (s.morning.enabled && earlier) {
          await emit({ dedupeKey: `matin:${today}:${plan.leaveAt}`, category: "trajet", title: `Pars à ${formatTime(plan.leaveAt)}`, body: `${earlier} min plus tôt que prévu hier soir${plan.impact.text ? ` : ${plan.impact.text}` : ""}.`, href: "/transports", expiresAt: until }, prefs, now);
          state.plan = { date: today, leaveAt: plan.leaveAt };
          await setState("trips-plan", state);
        }
        const leave = plan.leaveAt ? Date.parse(plan.leaveAt) : null;
        if (s.leaveAlert.enabled && leave && now.getTime() >= leave - s.leaveAlert.before * MIN && now.getTime() < leave) await emit({ dedupeKey: `depart:${today}`, category: "trajet", title: `Départ à ${formatTime(plan.leaveAt)}`, body: plan.trainAt ? `Métro au plus tard à ${formatTime(plan.trainAt)}.` : "C'est bientôt l'heure de partir.", href: "/transports", expiresAt: plan.leaveAt }, prefs, now);
      }
    }
  }
  const future = next.filter((t) => t > now.getTime());
  return future.length ? new Date(Math.min(...future)) : null;
}

async function checkMyges(prefs: Prefs, now: Date): Promise<string> {
  const { hour } = parisParts(now);
  const later = new Date(now.getTime() + (hour >= 21 || hour < 6 ? 8 : 2) * HOUR).toISOString();
  const account = await accountStatus();
  if (account.status === "disconnected") return later;
  if (account.status === "expired") {
    await emit({ dedupeKey: `myges:session:${account.tokenExpiresAt ?? "?"}`, category: "systeme", title: "MyGES à reconnecter", body: "La session a expiré : les changements de cours ne sont plus surveillés.", href: "/reglages/integrations/myges" }, prefs, now);
    return later;
  }
  if (!account.lastSyncAt || now.getTime() - Date.parse(account.lastSyncAt) > 100 * MIN) {
    // Synchronisation échouée : les données en base n'ont pas bougé, on ne conclut rien.
    if (!(await syncMyges()).ok) return new Date(now.getTime() + HOUR).toISOString();
  }
  await detectMyges(prefs, now);
  return later;
}

export async function detectMyges(prefs: Prefs, now: Date): Promise<void> {
  const d = await db();
  const rows = await d.query(`SELECT reservation_id, name, start_at, end_at, room, teacher, status, changes, first_seen_at FROM myges_events WHERE start_at > $1`, [now.toISOString()]);
  const iso = (v: unknown) => new Date(v as string).toISOString();
  const courses: MygesCourse[] = rows.map((r) => ({ id: String(r.reservation_id), name: String(r.name), startAt: iso(r.start_at), endAt: iso(r.end_at), room: r.room as string | null, teacher: r.teacher as string | null, status: String(r.status), firstSeenAt: iso(r.first_seen_at), changes: (typeof r.changes === "string" ? JSON.parse(r.changes) : (r.changes ?? [])) as MygesCourse["changes"] }));
  const [grades, files, years] = await Promise.all([storedData<MygesGrade[]>("grades"), storedData<CourseFilesPayload>("course-files"), storedData<MygesYearCourse[]>("courses")]);
  const names = new Map((years?.data ?? []).map((c) => [c.rcId, c.name]));
  const r = mygesEvents(await getState<MygesState>("myges"), {
    courses,
    grades: grades?.data ?? null,
    files: files ? Object.entries(files.data.byCourse).flatMap(([id, e]) => e.files.map((f: MygesFile) => ({ id: f.id, name: f.name, course: names.get(id) ?? "Cours" }))) : null,
  }, now);
  for (const x of r.drafts) await emit(x, prefs, now);
  await setState("myges", r.state);
}

async function checkPsg(prefs: Prefs, now: Date): Promise<string> {
  const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
  const state = await getState<MatchState>("psg");
  const tracked = state && !["finished", "cancelled", "postponed"].includes(state.status) && now.getTime() < Date.parse(state.kickoff) + 5 * HOUR ? state : null;
  let match: Match | null = null;
  let lineup = false;
  if (tracked && now.getTime() > Date.parse(tracked.kickoff) - 24 * HOUR) {
    const detail = (await matchDetail(tracked.id)).value;
    match = detail;
    lineup = Boolean(detail?.lineups.length);
  }
  if (!match) {
    const o = await psgOverview();
    match = [...o.next.value, ...o.last.value].filter((m) => (isPsg(m.home) || isPsg(m.away)) && now.getTime() < Date.parse(m.kickoff) + 4 * HOUR && m.status !== "finished").sort((a, b) => a.kickoff.localeCompare(b.kickoff))[0] ?? null;
  }
  if (!match) return at(6 * HOUR);
  const r = matchEvents(state, match, lineup, prefs.sport, now);
  for (const x of r.drafts) await emit(x, prefs, now);
  await setState("psg", r.state);
  if (["finished", "cancelled", "postponed"].includes(match.status)) return at(3 * HOUR);
  const until = Date.parse(match.kickoff) - now.getTime();
  // Compositions : à partir d'une heure avant ; pendant le match : toutes les 3 minutes (limite du fournisseur gratuit).
  if (until > 65 * MIN) return at(Math.min(until - 60 * MIN, 12 * HOUR));
  if (until > 0) return at(Math.min(15 * MIN, until));
  return at(3 * MIN);
}

type RepoState = Record<string, { cursor: string | null; error: string | null; checkedAt: string }>;

async function github(path: string): Promise<{ status: number; body: unknown }> {
  const call = (token?: string) => fetch(`https://api.github.com/repos/${path}`, { cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { Accept: "application/vnd.github+json", "User-Agent": "daily-app", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  let res = await call(process.env.DAILY_GITHUB_TOKEN);
  // Le jeton de DAILY peut être limité à un seul dépôt : un dépôt public se lit sans lui.
  if ([401, 403, 404].includes(res.status)) res = await call();
  return { status: res.status, body: res.ok ? await res.json() : null };
}

async function checkGithub(prefs: Prefs, now: Date): Promise<string> {
  const old = (await getState<RepoState>("github")) ?? {};
  const next: RepoState = {};
  for (const repo of prefs.repos) {
    const cursor = old[repo]?.cursor ?? null;
    try {
      const [c, r] = await Promise.all([github(`${repo}/commits?per_page=50${cursor ? `&since=${encodeURIComponent(cursor)}` : ""}`), github(`${repo}/releases?per_page=5`)]);
      if (c.status !== 200) throw new Error(c.status === 404 ? "Dépôt introuvable ou non autorisé pour le jeton de DAILY" : `GitHub a répondu ${c.status}`);
      const commits = (c.body as Array<{ sha: string; commit: { message: string; committer: { date: string } } }>).map((x) => ({ sha: x.sha, message: x.commit.message, date: x.commit.committer.date }));
      const releases = ((r.body as Array<{ tag_name: string; name: string | null; published_at: string | null; draft: boolean }> | null) ?? []).filter((x) => !x.draft && x.published_at).map((x) => ({ tag: x.tag_name, name: x.name, publishedAt: x.published_at! }));
      const e = repoEvents(repo, cursor, commits, releases);
      for (const x of e.drafts) await emit(x, prefs, now);
      next[repo] = { cursor: e.cursor ?? now.toISOString(), error: null, checkedAt: now.toISOString() };
    } catch (error) {
      next[repo] = { cursor, error: sanitizeRunText(error), checkedAt: now.toISOString() };
    }
  }
  await setState("github", next);
  return new Date(now.getTime() + 3 * HOUR).toISOString();
}

/**
 * Prochaine lecture de GitHub pour le briefing : toutes les 5 min le matin tant qu'il manque, et jusqu'à 10 h dans tous les cas
 * (ChatGPT y dépose ses rubriques une à une et attend la réponse de DAILY), toutes les 30 min ensuite.
 */
export function nextBriefingPoll(signature: string | null, now: Date): Date {
  const { hour, minute } = parisParts(now);
  if (hour >= 7 && (hour < 10 || (hour < 12 && !signature))) return new Date(now.getTime() + 5 * MIN);
  if (hour >= 7 && hour < 22) return new Date(now.getTime() + 30 * MIN);
  const minutes = ((7 - hour + 24) % 24) * 60 - minute;
  return new Date(now.getTime() + Math.max(30, minutes) * MIN);
}

export type RunOptions = { send?: Sender; only?: Array<"briefing" | "reminders" | "myges" | "psg" | "github" | "daily" | "trips" | "courses"> };

/** Passage complet avec la base. Une source en panne n'empêche jamais les autres. */
export async function runAll(now = new Date(), options: RunOptions = {}): Promise<{ next: Date; signature: string | null; box: BoxHint; errors: string[] }> {
  const prefs = await getPrefs();
  const errors: string[] = [];
  const wants = (k: NonNullable<RunOptions["only"]>[number]) => !options.only || options.only.includes(k);
  const attempt = async <T,>(name: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      errors.push(`${name} : ${sanitizeRunText(e) ?? "erreur"}`);
      return fallback;
    }
  };
  const due = (await getState<Due>("due")) ?? {};
  const soon = new Date(now.getTime() + 15 * MIN).toISOString();
  if (wants("daily") && isDue(due.daily, now)) {
    await attempt("Chabbat", () => refreshShabbat(now), null);
    await attempt("nettoyage", () => purgeOld(now), undefined);
    due.daily = new Date(now.getTime() + 20 * HOUR).toISOString();
  }
  const shabbat = (await readShabbat()).windows;
  let signature: string | null = null;
  if (wants("briefing")) await attempt("copie dans le dépôt", async () => void (await getLiveStore()?.copyPending()), undefined);
  if (wants("briefing") && schedulerEnabled()) await attempt("lecture du dépôt", async () => void (await noteRepoSync(now, "boucle", publicOrigin())), undefined);
  // Avant l'état : ce que la boîte vient de publier y figure aussitôt.
  const box = wants("briefing") && schedulerEnabled() ? await attempt("boîte de dépôt", () => runBox(publicOrigin(), now), null) : null;
  if (wants("briefing")) await attempt("état de publication", () => reportPublication(now), undefined);
  let nextReminder: Date | null = null;
  let nextTrip: Date | null = null;
  let nextCourse: Date | null = null;
  if (prefs.enabled) {
    if (wants("briefing")) signature = await attempt("briefing", () => checkBriefing(prefs, now), null);
    if (wants("reminders")) nextReminder = await attempt("rappels", () => checkReminders(prefs, now), new Date(now.getTime() + 5 * MIN));
    if (wants("myges") && prefs.categories.myges && isDue(due.myges, now)) due.myges = await attempt("MyGES", () => checkMyges(prefs, now), soon);
    if (wants("courses") && prefs.categories.cours) nextCourse = await attempt("fin de cours", () => checkCourseEnds(prefs, now), new Date(now.getTime() + 15 * MIN));
    // Après MyGES : le plan du lendemain part ainsi des cours les plus récents.
    if (wants("trips")) nextTrip = await attempt("trajets", () => checkTrips(prefs, now), new Date(now.getTime() + 15 * MIN));
    if (wants("psg") && prefs.categories.psg && isDue(due.psg, now)) due.psg = await attempt("PSG", () => checkPsg(prefs, now), soon);
    if (wants("github") && prefs.categories.github && prefs.repos.length && isDue(due.github, now)) due.github = await attempt("GitHub", () => checkGithub(prefs, now), soon);
  }
  await setState("due", due);
  await attempt("file d'envoi", () => route(prefs, shabbat, now), undefined);
  await attempt("envois", () => deliver(prefs, shabbat, now, options.send), null);

  const candidates: number[] = [now.getTime() + 6 * HOUR];
  if (due.daily) candidates.push(Date.parse(due.daily));
  // Le contexte du matin part à 7 h 15 par la boîte.
  if (box) candidates.push(...[todayParis(now), addDays(todayParis(now), 1)].map((d) => parisInstant(d, "07:15").getTime()).filter((x) => x > now.getTime()));
  if (prefs.enabled) {
    if (nextCourse) candidates.push(nextCourse.getTime());
    if (nextTrip) candidates.push(nextTrip.getTime());
    if (nextReminder) candidates.push(nextReminder.getTime());
    if (prefs.categories.myges && due.myges) candidates.push(Date.parse(due.myges));
    if (prefs.categories.psg && due.psg) candidates.push(Date.parse(due.psg));
    if (prefs.categories.github && prefs.repos.length && due.github) candidates.push(Date.parse(due.github));
  }
  const retry = await attempt("nouvelles tentatives", nextRetryAt, null);
  if (retry) candidates.push(retry.getTime());
  // Fin du silence ou de Chabbat : réveil pour envoyer le résumé.
  const muted = suppression(prefs, shabbat, now) ?? null;
  if (muted) candidates.push(Date.parse(muted.until), Date.parse(quietWindow(prefs, now)?.end ?? muted.until));
  const next = new Date(Math.max(now.getTime() + 20_000, Math.min(...candidates.filter((x) => Number.isFinite(x) && x > now.getTime() - HOUR))));
  return { next, signature, box, errors };
}

/** Regard suivant : au rythme du dépôt, ou toutes les 5 minutes pendant un échange par la boîte. */
const nextPoll = (signature: string | null, box: BoxHint, now: Date) => Math.min(nextBriefingPoll(signature, now).getTime(), boxActive(box, now) ? now.getTime() + 5 * MIN : Infinity);

/** Un réveil de la boucle durable. Ne lève jamais d'erreur : en cas de panne, nouvel essai 5 minutes plus tard. */
export async function tick(generation: number, hint: TickHint): Promise<TickResult> {
  const now = new Date();
  try {
    // Réveil prévu, base non nécessaire : simple regard sur GitHub.
    if (hint && now.getTime() >= Date.parse(hint.plannedAt) - 2000 && now.getTime() < Date.parse(hint.dbAt) - 1000) {
      const signature = await briefingSignature(todayParis(now), getBaseStore());
      if ((signature === hint.signature || !signature) && !(await boxMoved(hint.box ?? null))) {
        const next = new Date(Math.min(Date.parse(hint.dbAt), nextPoll(signature, hint.box ?? null, now))).toISOString();
        return { stop: false, next, hint: { plannedAt: next, dbAt: hint.dbAt, signature, box: hint.box } };
      }
    }
    const state = await getState<SchedulerState>("scheduler");
    if (!state || state.generation !== generation) return { stop: true, next: now.toISOString(), hint: null };
    const r = await runAll(now);
    const dbAt = r.next.toISOString();
    await patchScheduler(generation, { lastTickAt: now.toISOString(), nextAt: dbAt, lastError: r.errors.length ? r.errors.join(" · ").slice(0, 400) : null });
    const next = new Date(Math.min(r.next.getTime(), nextPoll(r.signature, r.box, now))).toISOString();
    return { stop: false, next, hint: { plannedAt: next, dbAt, signature: r.signature, box: r.box } };
  } catch {
    const next = new Date(now.getTime() + 5 * MIN).toISOString();
    return { stop: false, next, hint: null };
  }
}

export async function patchScheduler(generation: number, patch: Partial<SchedulerState>): Promise<void> {
  await (await db()).query(`UPDATE notif_state SET value = value || $2::jsonb, updated_at=now() WHERE key='scheduler' AND (value->>'generation')::int = $1`, [generation, JSON.stringify(patch)]);
}

export const readScheduler = () => getState<SchedulerState>("scheduler");

export function schedulerEnabled(): boolean {
  // En production seulement : une préversion ou un poste local ne doit jamais envoyer de vraies alertes en double.
  return databaseConfigured() && (process.env.VERCEL_ENV === "production" || process.env.DAILY_LOCAL_SCHEDULER === "1");
}

/** Réserve la génération suivante de façon atomique : deux demandes simultanées ne lancent qu'une boucle. */
export async function claimGeneration(previous: SchedulerState | null, now = new Date()): Promise<number | null> {
  const generation = (previous?.generation ?? 0) + 1;
  const value: SchedulerState = { generation, runId: null, deployment: process.env.VERCEL_DEPLOYMENT_ID ?? "local", startedAt: now.toISOString(), lastTickAt: previous?.lastTickAt ?? null, nextAt: now.toISOString(), lastError: null };
  const d = await db();
  const rows = previous
    ? await d.query(`UPDATE notif_state SET value=$1, updated_at=now() WHERE key='scheduler' AND (value->>'generation')::int = $2 RETURNING key`, [JSON.stringify(value), previous.generation])
    : await d.query(`INSERT INTO notif_state (key, value) VALUES ('scheduler', $1) ON CONFLICT (key) DO NOTHING RETURNING key`, [JSON.stringify(value)]);
  return rows.length ? generation : null;
}

/** La boucle est à relancer si elle n'existe pas, si elle a raté son réveil ou si une nouvelle version est en ligne. */
export function needsRestart(state: SchedulerState | null, now = new Date(), deployment = process.env.VERCEL_DEPLOYMENT_ID ?? "local"): boolean {
  return !state || state.deployment !== deployment || now.getTime() > Date.parse(state.nextAt) + 10 * MIN;
}

