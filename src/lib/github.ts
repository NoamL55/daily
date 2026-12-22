import "server-only";
import { z } from "zod";
import { databaseConfigured } from "./db/client";
import { getPrefs, getState, setState } from "./notifications/store";
import { chartWeeks, documentsOf, type RepoDocument, type WeekPoint } from "./github-view";

/** Lecture seule d'un dépôt GitHub (jamais d'écriture). Le nom du dépôt est un réglage privé, absent du code. */
export type RepoActivity = {
  repo: string;
  url: string;
  isPrivate: boolean;
  checkedAt: string;
  commits: Array<{ sha: string; message: string; at: string; url: string }>;
  weeks: WeekPoint[];
  /** Vrai si l'historique lu s'arrête avant le début du graphique. */
  partial: boolean;
  branches: string[];
  pulls: Array<{ number: number; title: string; url: string; draft: boolean }>;
  issues: Array<{ number: number; title: string; url: string }>;
  documents: RepoDocument[];
};
export type RepoLoad = { ok: true; data: RepoActivity } | { ok: false; repo: string; reason: "acces" | "limite" | "panne" };

const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
export const ProjectReposSchema = z.object({
  dars: z.string().regex(REPO, "Format attendu : propriétaire/dépôt").nullable().default(null),
  "le-dernier-soleil": z.string().regex(REPO, "Format attendu : propriétaire/dépôt").nullable().default(null),
});
export type ProjectRepos = z.infer<typeof ProjectReposSchema>;

export async function loadProjectRepos(): Promise<ProjectRepos> {
  const stored = databaseConfigured() ? await getState("project-repos").catch(() => null) : null;
  const parsed = ProjectReposSchema.safeParse(stored ?? {});
  return parsed.success ? parsed.data : { dars: null, "le-dernier-soleil": null };
}
export const saveProjectRepos = (r: ProjectRepos) => setState("project-repos", r);

/** Dépôts à montrer dans la page Projets : ceux des projets, puis ceux suivis par les notifications. */
export async function followedRepos(): Promise<string[]> {
  if (!databaseConfigured()) return [];
  const [p, prefs] = await Promise.all([loadProjectRepos(), getPrefs().catch(() => null)]);
  return [...new Set([p.dars, p["le-dernier-soleil"], ...(prefs?.repos ?? [])].filter((r): r is string => Boolean(r)))];
}

const WEEKS = 12;
const PAGES = 5;
const TTL = 10 * 60_000;
const cache = new Map<string, { at: number; value: RepoLoad }>();

class HttpError extends Error {
  constructor(readonly status: number, readonly limited: boolean) {
    super(`GitHub ${status}`);
  }
}

async function get<T>(path: string): Promise<T> {
  const call = (token?: string) => fetch(`https://api.github.com/repos/${path}`, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: { Accept: "application/vnd.github+json", "User-Agent": "daily-app", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  const token = process.env.DAILY_GITHUB_TOKEN;
  let res = await call(token);
  // Le jeton de DAILY peut être limité à un seul dépôt : un dépôt public se lit sans lui.
  if (token && [401, 403, 404].includes(res.status)) res = await call();
  if (!res.ok) throw new HttpError(res.status, res.headers.get("x-ratelimit-remaining") === "0");
  return (await res.json()) as T;
}

export async function repoActivity(repo: string, now = new Date()): Promise<RepoLoad> {
  if (process.env.DAILY_DISABLE_LIVE === "1" || !REPO.test(repo)) return { ok: false, repo, reason: "panne" };
  const hit = cache.get(repo);
  if (hit && now.getTime() - hit.at < TTL) return hit.value;
  let value: RepoLoad;
  try {
    value = { ok: true, data: await read(repo, now) };
  } catch (e) {
    value = { ok: false, repo, reason: e instanceof HttpError ? (e.limited ? "limite" : [401, 403, 404].includes(e.status) ? "acces" : "panne") : "panne" };
  }
  // Une panne est réessayée au bout d'une minute.
  cache.set(repo, { at: value.ok ? now.getTime() : now.getTime() - TTL + 60_000, value });
  return value;
}

type ApiCommit = { sha: string; html_url: string; commit: { message: string; committer: { date: string } } };

async function read(repo: string, now: Date): Promise<RepoActivity> {
  const info = await get<{ html_url: string; private: boolean; default_branch: string }>(repo);
  const since = new Date(now.getTime() - WEEKS * 7 * 86400_000).toISOString();
  const history = async () => {
    const all: ApiCommit[] = [];
    for (let page = 1; page <= PAGES; page++) {
      const list = await get<ApiCommit[]>(`${repo}/commits?since=${since}&per_page=100&page=${page}`);
      all.push(...list);
      if (list.length < 100) return { all, partial: false };
    }
    return { all, partial: true };
  };
  const [{ all, partial }, branches, pulls, issues, tree] = await Promise.all([
    history(),
    get<Array<{ name: string }>>(`${repo}/branches?per_page=100`).catch(() => []),
    get<Array<{ number: number; title: string; html_url: string; draft: boolean }>>(`${repo}/pulls?state=open&per_page=30`).catch(() => []),
    get<Array<{ number: number; title: string; html_url: string; pull_request?: unknown }>>(`${repo}/issues?state=open&per_page=50`).catch(() => []),
    get<{ tree: Array<{ path: string; type: string }> }>(`${repo}/git/trees/${encodeURIComponent(info.default_branch)}?recursive=1`).catch(() => ({ tree: [] })),
  ]);
  return {
    repo,
    url: info.html_url,
    isPrivate: info.private,
    checkedAt: now.toISOString(),
    commits: all.slice(0, 12).map((c) => ({ sha: c.sha, message: c.commit.message.split("\n")[0], at: c.commit.committer.date, url: c.html_url })),
    weeks: chartWeeks(all.map((c) => c.commit.committer.date), WEEKS, now),
    partial,
    branches: branches.map((b) => b.name),
    pulls: pulls.map((p) => ({ number: p.number, title: p.title, url: p.html_url, draft: p.draft })),
    issues: issues.filter((i) => !i.pull_request).map((i) => ({ number: i.number, title: i.title, url: i.html_url })),
    documents: documentsOf(tree.tree.filter((f) => f.type === "blob").map((f) => f.path), info.html_url, info.default_branch),
  };
}
