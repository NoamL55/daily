import "server-only";
import { loadBriefing } from "../briefings";
import { MODELS, RULES } from "../connector/guide";
import { alone, claimWriter } from "../connector/lease";
import { databaseConfigured } from "../db/client";
import { profileForChatgpt } from "../memory-store";
import { getState, setState } from "../notifications/store";
import { KINDS } from "../oauth/server";
import { publicationState } from "../publication";
import { CHECK, logPublication } from "../publication-log";
import { onlyEmpty, publishBriefing, publishUpdate, stampedBriefing, type PublishResult } from "../publish";
import { getStore } from "../store";
import { addDays, formatDateTime, formatLongDate, parisParts, todayParis } from "../time";
import { checkVisible } from "../visibility";
import { BOX_TITLE, contextMessage, OUTGOING, readDeposits, receipt, type Deposit, type Outcome, type Shown } from "./format";

/**
 * Boîte de dépôt : une discussion du dépôt privé, pour un ChatGPT qui n'a pas les outils de DAILY.
 * Il y répond par le mail de GitHub ou par son application GitHub. DAILY lit, publie, puis répond au même endroit.
 */
const MIN = 60_000;
const DONE_MAX = 200;
const PER_PASS = 20;
/** Après un échange, la boîte est regardée toutes les 5 minutes pendant une heure, à toute heure. */
const ACTIVE_MS = 60 * MIN;

type State = { on: boolean; issue: number; since: string; done: number[]; contextDay: string | null; seen: string | null; activeUntil: string | null; lastAt: string | null; lastError: string | null };
export type BoxState = { on: boolean; url: string | null; lastAt: string | null; contextDay: string | null; error: string | null };
/** Ce que la boucle retient pour regarder la boîte sans réveiller la base. */
export type BoxHint = { issue: number; seen: string | null; activeUntil: string | null } | null;

export class BoxError extends Error {}
const KEY = "boite";
const read = () => getState<State>(KEY);
const config = () => {
  const { DAILY_GITHUB_REPO: repo, DAILY_GITHUB_TOKEN: token } = process.env;
  return repo && token ? { repo, token } : null;
};

async function github<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const c = config();
  if (!c) throw new BoxError("Le dépôt privé n'est pas relié à DAILY.");
  const res = await fetch(`https://api.github.com/repos/${c.repo}${path}`, {
    method: init.method ?? "GET", cache: "no-store", signal: AbortSignal.timeout(12_000),
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "daily-app", Authorization: `Bearer ${c.token}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  }).catch(() => null);
  if (!res) throw new BoxError("GitHub est injoignable.");
  if ([401, 403, 404, 410].includes(res.status)) throw new BoxError("Le jeton GitHub de DAILY n'a pas le droit « Issues » (lecture et écriture) sur le dépôt privé.");
  if (!res.ok) throw new BoxError(`GitHub a répondu ${res.status}.`);
  return (await res.json()) as T;
}

type Issue = { number: number; title: string; state: string; updated_at: string; user: { login: string } | null; pull_request?: unknown };
type Comment = { id: number; body: string | null; created_at: string; user: { login: string } | null };
const owner = () => config()?.repo.split("/")[0].toLowerCase();
/** Seul le propriétaire du dépôt dépose. Une réponse à son mail GitHub est publiée à son nom. */
const fromOwner = (u: { login: string } | null) => !!u && u.login.toLowerCase() === owner();

const post = (issue: number, body: string) => github(`/issues/${issue}/comments`, { method: "POST", body: { body } });

/** Met la boîte en service : la discussion est retrouvée, sinon créée. Refuse un dépôt public. */
export async function openBox(now = new Date()): Promise<void> {
  if (!databaseConfigured()) throw new BoxError("La boîte a besoin de la base de DAILY.");
  if (!(await github<{ private: boolean }>("")).private) throw new BoxError("Le dépôt est public : la boîte reste fermée.");
  const found = (await github<Issue[]>("/issues?state=open&per_page=100")).find((i) => i.title === BOX_TITLE && fromOwner(i.user) && !i.pull_request);
  const issue = found ?? (await github<Issue>("/issues", { method: "POST", body: { title: BOX_TITLE, body: `${OUTGOING}\nDiscussion privée entre ChatGPT et DAILY. DAILY y envoie le contexte du matin, ChatGPT y répond avec ses rubriques.\n\nNe pas fermer ni renommer.` } }));
  const old = await read();
  await setState(KEY, { ...(old?.issue === issue.number ? old : { done: [], since: now.toISOString(), contextDay: null, seen: null, lastAt: null }), on: true, issue: issue.number, activeUntil: new Date(now.getTime() + ACTIVE_MS).toISOString(), lastError: null } as State);
}

export async function closeBox(): Promise<void> {
  const s = await read();
  if (s) await setState(KEY, { ...s, on: false });
}

export async function boxState(): Promise<BoxState> {
  const s = await read();
  return { on: Boolean(s?.on), url: s && config() ? `https://github.com/${config()!.repo}/issues/${s.issue}` : null, lastAt: s?.lastAt ?? null, contextDay: s?.contextDay ?? null, error: s?.on ? s.lastError : null };
}

/** Envoie le contexte dans la discussion ; GitHub en fait un mail. */
export async function sendContext(now = new Date()): Promise<void> {
  const s = await read();
  if (!s?.on) throw new BoxError("La boîte n'est pas en service.");
  const day = todayParis(now);
  const [state, profile] = await Promise.all([publicationState(day, now), profileForChatgpt()]);
  const models = Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, { type: m.outil === "publier_edition" ? "edition" : "rubriques", contenu: m.exemple }]));
  await post(s.issue, contextMessage({ day: formatLongDate(day), state, profile, models, rules: RULES }));
  await setState(KEY, { ...s, contextDay: day, activeUntil: new Date(now.getTime() + ACTIVE_MS).toISOString() });
}

/** Un dépôt vise aujourd'hui, ou hier si le mail arrive juste après minuit. Jamais une ancienne édition ni l'avenir. */
const dateAllowed = (date: string, now: Date) => [todayParis(now), addDays(todayParis(now), -1), addDays(todayParis(now), 1)].includes(date);

async function apply(d: Deposit, now: Date): Promise<{ outcome: Outcome; date: string | null }> {
  if (d.type === "essai") {
    await logPublication({ channel: "boite", action: "essai de transport", edition: null, ok: true, visible: null, ms: null, errors: [] });
    return { outcome: { label: "Essai", ok: true, errors: [], note: "reçu, journal inchangé" }, date: null };
  }
  const date = d.date ?? todayParis(now);
  const label = d.type === "edition" ? "Édition" : `Rubriques ${Object.keys(d.content).slice(0, 8).join(", ")}`;
  if (!dateAllowed(date, now)) return { outcome: { label, ok: false, errors: [`Date ${date} refusée : seules les éditions du jour, de la veille et du lendemain se modifient ici.`] }, date: null };
  const other = await claimWriter(date, KEY, "cloud", now);
  if (other) return { outcome: { label, ok: false, errors: [`Une autre rédaction est en cours (${KINDS[other.kind]}). Rien n'a été écrit.`] }, date: null };
  let result: PublishResult;
  let note: string | undefined;
  if (d.type === "edition") result = await publishBriefing(await stampedBriefing(d.content, date, now), "la boîte de dépôt");
  else {
    let patch = d.content;
    if (d.onlyEmpty) {
      getStore().refresh?.();
      const shown = await loadBriefing(date);
      const free = shown?.ok ? onlyEmpty(shown.value.briefing, patch) : { patch, skipped: [] };
      patch = free.patch;
      if (free.skipped.length) note = `déjà rempli, laissé intact : ${free.skipped.join(", ")}`;
      if (!Object.keys(patch).length) return { outcome: { label, ok: true, errors: [], note }, date };
    }
    result = await publishUpdate(date, patch, "la boîte de dépôt");
    if (!result.ok && result.status === "not-found") result = { ...result, errors: [`Aucune édition pour le ${date} : envoie d'abord un bloc de type « edition ».`] };
  }
  if (result.ok && result.status === "unchanged") note = "déjà en ligne à l'identique";
  await logPublication({ channel: "boite", action: d.type === "edition" ? "édition" : "rubrique", edition: date, ok: result.ok, visible: null, ms: null, errors: result.ok ? [] : result.errors });
  return { outcome: { label, ok: result.ok, errors: result.ok ? [] : result.errors, note }, date };
}

async function pass(now: Date, origin: string): Promise<number> {
  const s = await read();
  if (!s?.on) return 0;
  // Relevé avant la lecture : un message arrivé entre-temps fera bouger la discussion, donc sera vu au prochain regard.
  const seenAt = (await github<Issue>(`/issues/${s.issue}`)).updated_at;
  const fresh = (await github<Comment[]>(`/issues/${s.issue}/comments?per_page=100&since=${encodeURIComponent(s.since)}`))
    .filter((c) => fromOwner(c.user) && !s.done.includes(c.id) && !(c.body ?? "").trimStart().startsWith(OUTGOING))
    .slice(0, PER_PASS);
  const outcomes: Outcome[] = [];
  let last: string | null = null;
  for (const c of fresh) {
    for (const p of readDeposits(c.body ?? "")) {
      if (!p.ok) {
        outcomes.push({ label: "Message", ok: false, errors: [p.error] });
        await logPublication({ channel: "boite", action: "message illisible", edition: null, ok: false, visible: null, ms: null, errors: [p.error] });
        continue;
      }
      const r = await apply(p.deposit, now);
      outcomes.push(r.outcome);
      last = r.date ?? last;
    }
    // Noté un par un : après une panne, seuls les messages non traités sont repris.
    s.done = [...s.done, c.id].slice(-DONE_MAX);
    s.lastAt = c.created_at;
    await setState(KEY, s);
  }
  if (outcomes.length) {
    let shown: Shown = null;
    if (last) {
      const seen = await checkVisible(last, origin);
      await logPublication({ channel: "boite", action: CHECK, edition: last, ok: seen.visible, visible: seen.visible, ms: null, errors: seen.reason ? [seen.reason] : [] });
      shown = { date: last, visible: seen.visible, reason: seen.reason, sections: (await publicationState(last, now)).edition.rubriques };
    }
    s.activeUntil = new Date(now.getTime() + ACTIVE_MS).toISOString();
    await post(s.issue, receipt(outcomes, shown, formatDateTime(now.toISOString())));
  }
  // Une journée de recul : un commentaire ancien n'est relu que pour être reconnu comme déjà traité.
  s.since = new Date(Math.max(Date.parse(s.since), now.getTime() - 24 * 60 * MIN)).toISOString();
  s.seen = seenAt;
  s.lastError = null;
  await setState(KEY, s);
  return outcomes.length;
}

/** Lit la boîte, un seul lecteur à la fois. Renvoie le nombre de dépôts traités. */
export async function readBox(origin: string, now = new Date()): Promise<number> {
  try {
    return (await alone(KEY, "cloud", () => pass(now, origin))) ?? 0;
  } catch (error) {
    const s = await read();
    if (s) await setState(KEY, { ...s, lastError: error instanceof BoxError ? error.message : "La lecture de la boîte a échoué." });
    throw error;
  }
}

/** Le contexte part à 7 h 15, avant la rédaction de 7 h 50 ; en cas de retard, jusqu'à midi. */
export const contextDue = (contextDay: string | null, now: Date) => {
  const { hour, minute } = parisParts(now);
  return contextDay !== todayParis(now) && hour < 12 && (hour > 7 || (hour === 7 && minute >= 15));
};

/** Passage de la boucle. */
export async function runBox(origin: string, now: Date): Promise<BoxHint> {
  const s = await read();
  if (!s?.on) return null;
  // GitHub muet : l'erreur est notée pour l'administration et la boîte est relue au prochain regard.
  let error: string | null = null;
  const guard = (e: unknown) => { error = e instanceof BoxError ? e.message : "La lecture de la boîte a échoué."; };
  await readBox(origin, now).catch(guard);
  if (contextDue(s.contextDay, now)) await sendContext(now).catch(guard);
  const after = await read();
  if (after && error) await setState(KEY, { ...after, lastError: error });
  return after?.on ? { issue: after.issue, seen: after.seen, activeUntil: after.activeUntil } : null;
}

/** Simple regard, sans la base : la discussion a-t-elle bougé ? */
export async function boxMoved(hint: BoxHint): Promise<boolean> {
  if (!hint) return false;
  const issue = await github<Issue>(`/issues/${hint.issue}`).catch(() => null);
  return issue !== null && issue.updated_at !== hint.seen;
}
export const boxActive = (hint: BoxHint, now: Date) => !!hint?.activeUntil && Date.parse(hint.activeUntil) > now.getTime();
