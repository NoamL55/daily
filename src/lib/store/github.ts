import { recordRun } from "@/lib/service-runs";
import { AUDIO_NAME_RE, DATE_RE, PROJECT_RE, UPDATE_NAME_RE, StoreError, type BriefingStore, type FileIndex, type VersionInfo } from "./types";

type TreeEntry = { path: string; sha: string; type: string };
type Tree = { entries: Map<string, string>; etag: string | null; fetchedAt: number };

const TREE_TTL_MS = 20_000;
const BLOB_CACHE_MAX = 400;

/**
 * Stockage GitHub : les briefings vivent dans `data/` d'un dépôt privé et sont lus
 * côté serveur uniquement, via l'API, avec un jeton à permissions minimales.
 * Rien n'est embarqué dans le build : une publication est visible sans redéploiement.
 */
export class GithubStore implements BriefingStore {
  readonly kind = "github" as const;
  private tree: Tree | null = null;
  private readonly blobs = new Map<string, string>();
  private readonly sounds = new Map<string, Buffer>();

  constructor(
    private readonly repo: string,
    private readonly branch: string,
    private readonly token: string,
    private readonly dataDir = "data",
  ) {}

  private async api(pathname: string, init: RequestInit & { raw?: boolean } = {}) {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${this.token}`);
    headers.set("X-GitHub-Api-Version", "2022-11-28");
    headers.set("Accept", init.raw ? "application/vnd.github.raw+json" : "application/vnd.github+json");
    headers.set("User-Agent", "daily-app");
    let res: Response;
    try {
      res = await fetch(`https://api.github.com/repos/${this.repo}${pathname}`, { ...init, headers, cache: "no-store", signal: AbortSignal.timeout(12_000) });
    } catch {
      void recordRun("github", false, { error: "GitHub est injoignable" });
      throw new StoreError("GitHub est injoignable", "unavailable");
    }
    // Journal des intégrations : statut et quota restant de l'API (jamais le jeton ni le chemin lu).
    const quota = res.headers.get("x-ratelimit-remaining");
    const healthy = res.ok || res.status === 304 || res.status === 404 || res.status === 409;
    void recordRun("github", healthy, { error: healthy ? undefined : `GitHub a répondu ${res.status}`, detail: quota !== null && /^\d+$/.test(quota) ? `Quota API restant : ${quota}` : undefined });
    if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
      throw new StoreError("Quota de l'API GitHub atteint, réessayer dans quelques minutes", "unavailable");
    }
    if (res.status === 401 || res.status === 403) {
      throw new StoreError("Autorisation GitHub refusée ou expirée (jeton à renouveler)", "unauthorized");
    }
    return res;
  }

  private async loadTree(force = false): Promise<Tree> {
    const now = Date.now();
    if (!force && this.tree && now - this.tree.fetchedAt < TREE_TTL_MS) return this.tree;
    const headers: Record<string, string> = {};
    if (this.tree?.etag) headers["If-None-Match"] = this.tree.etag;
    let res: Response;
    try {
      res = await this.api(`/git/trees/${encodeURIComponent(this.branch)}?recursive=1`, { headers });
    } catch (error) {
      // Réseau indisponible : on sert la dernière vue connue plutôt que rien.
      if (this.tree && error instanceof StoreError && error.code === "unavailable") return this.tree;
      throw error;
    }
    if (res.status === 304 && this.tree) {
      this.tree.fetchedAt = now;
      return this.tree;
    }
    if (res.status === 404 || res.status === 409) {
      this.tree = { entries: new Map(), etag: null, fetchedAt: now };
      return this.tree;
    }
    if (!res.ok) {
      if (this.tree) return this.tree;
      throw new StoreError(`GitHub a répondu ${res.status}`, "unavailable");
    }
    const body = (await res.json()) as { tree: TreeEntry[] };
    const entries = new Map<string, string>();
    for (const entry of body.tree) {
      if (entry.type === "blob" && (entry.path === "PROFIL.md" || entry.path.startsWith(`${this.dataDir}/`))) entries.set(entry.path, entry.sha);
    }
    this.tree = { entries, etag: res.headers.get("etag"), fetchedAt: now };
    return this.tree;
  }

  /** Oublie la dernière vue du dépôt : la lecture suivante demande à GitHub ce qui a changé. */
  refresh() {
    if (this.tree) this.tree.fetchedAt = 0;
  }

  /** Heure de la dernière lecture réussie du dépôt par ce serveur. */
  get lastReadAt(): string | null {
    return this.tree?.fetchedAt ? new Date(this.tree.fetchedAt).toISOString() : null;
  }

  private async readPath(filePath: string): Promise<string | null> {
    const tree = await this.loadTree();
    const sha = tree.entries.get(filePath);
    if (!sha) return null;
    const cached = this.blobs.get(sha);
    if (cached !== undefined) return cached;
    const res = await this.api(`/git/blobs/${sha}`, { raw: true });
    if (!res.ok) throw new StoreError(`Lecture impossible (${res.status})`, "unavailable");
    const text = await res.text();
    if (this.blobs.size >= BLOB_CACHE_MAX) this.blobs.delete(this.blobs.keys().next().value as string);
    this.blobs.set(sha, text);
    return text;
  }

  private async writePath(filePath: string, content: string, message: string) {
    const tree = await this.loadTree(true);
    const sha = tree.entries.get(filePath);
    const res = await this.api(`/contents/${filePath.split("/").map(encodeURIComponent).join("/")}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, content: Buffer.from(content, "utf8").toString("base64"), branch: this.branch, ...(sha ? { sha } : {}) }),
    });
    if (res.status === 409 || res.status === 422) throw new StoreError("Conflit d'écriture : une autre publication est en cours, réessayer", "conflict");
    if (!res.ok) throw new StoreError(`Écriture refusée par GitHub (${res.status})`, "unavailable");
    this.tree = null;
  }

  async index(): Promise<FileIndex> {
    const tree = await this.loadTree();
    const briefings: string[] = [];
    const updates: Record<string, string[]> = {};
    const revisions: Record<string, string> = {};
    for (const [filePath, sha] of tree.entries) {
      const rel = filePath.slice(this.dataDir.length + 1);
      const b = /^briefings\/(\d{4}-\d{2}-\d{2})\.json$/.exec(rel);
      if (b) {
        briefings.push(b[1]);
        revisions[b[1]] = sha;
        continue;
      }
      const u = /^updates\/(\d{4}-\d{2}-\d{2})\/([^/]+)$/.exec(rel);
      if (u && UPDATE_NAME_RE.test(u[2])) {
        (updates[u[1]] ??= []).push(u[2]);
        revisions[`${u[1]}/${u[2]}`] = sha;
      }
    }
    briefings.sort().reverse();
    for (const list of Object.values(updates)) list.sort();
    return { briefings, updates, revisions };
  }

  readBriefing(date: string) {
    if (!DATE_RE.test(date)) return Promise.resolve(null);
    return this.readPath(`${this.dataDir}/briefings/${date}.json`);
  }
  readUpdate(date: string, name: string) {
    if (!DATE_RE.test(date) || !UPDATE_NAME_RE.test(name)) return Promise.resolve(null);
    return this.readPath(`${this.dataDir}/updates/${date}/${name}`);
  }
  writeBriefing(date: string, json: string, message: string) {
    if (!DATE_RE.test(date)) throw new StoreError("Date invalide", "invalid");
    return this.writePath(`${this.dataDir}/briefings/${date}.json`, json, message);
  }
  writeUpdate(date: string, name: string, json: string, message: string) {
    if (!DATE_RE.test(date) || !UPDATE_NAME_RE.test(name)) throw new StoreError("Nom de fichier invalide", "invalid");
    return this.writePath(`${this.dataDir}/updates/${date}/${name}`, json, message);
  }

  readInnovations(project: string) {
    if (!PROJECT_RE.test(project)) return Promise.resolve(null);
    return this.readPath(`${this.dataDir}/innovations/${project}.json`);
  }
  writeInnovations(project: string, json: string, message: string) {
    if (!PROJECT_RE.test(project)) throw new StoreError("Projet invalide", "invalid");
    return this.writePath(`${this.dataDir}/innovations/${project}.json`, json, message);
  }

  readProfile() {
    return this.readPath("PROFIL.md");
  }
  async readAudio(date: string, name: string) {
    if (!DATE_RE.test(date) || !AUDIO_NAME_RE.test(name)) return null;
    const sha = (await this.loadTree()).entries.get(`${this.dataDir}/audio/${date}/${name}`);
    if (!sha) return null;
    const known = this.sounds.get(sha);
    if (known) return known;
    const res = await this.api(`/git/blobs/${sha}`, { raw: true });
    if (!res.ok) throw new StoreError(`Lecture impossible (${res.status})`, "unavailable");
    const data = Buffer.from(await res.arrayBuffer());
    // Safari demande un même fichier en plusieurs morceaux : les derniers restent en mémoire.
    if (this.sounds.size >= 4) this.sounds.delete(this.sounds.keys().next().value as string);
    this.sounds.set(sha, data);
    return data;
  }
  readHardware() {
    return this.readPath(`${this.dataDir}/materiel.json`);
  }
  readMemoryStart() {
    return this.readPath(`${this.dataDir}/profile/depart.json`);
  }
  writeMemory(json: string) {
    return this.writePath(`${this.dataDir}/profile/memoire.json`, json, "Mémoire personnelle pour ChatGPT");
  }
  writeContext(json: string, message: string) {
    return this.writePath(`${this.dataDir}/contexte.json`, json, message);
  }

  writePublicationStatus(json: string) {
    return this.writePath(`${this.dataDir}/etat-publication.json`, json, "État de la publication");
  }

  async strayEditions(date: string): Promise<string[]> {
    if (!DATE_RE.test(date)) return [];
    const res = await this.api("/branches?per_page=20");
    if (!res.ok) return [];
    const names = ((await res.json()) as Array<{ name: string }>).map((b) => b.name).filter((n) => n !== this.branch).slice(0, 10);
    const found = await Promise.all(names.map(async (name) => ((await this.api(`/contents/${this.dataDir}/briefings/${date}.json?ref=${encodeURIComponent(name)}`)).ok ? name : null)));
    return found.filter((n): n is string => n !== null);
  }

  async history(date: string): Promise<VersionInfo[]> {
    if (!DATE_RE.test(date)) return [];
    const res = await this.api(`/commits?sha=${encodeURIComponent(this.branch)}&path=${encodeURIComponent(`${this.dataDir}/briefings/${date}.json`)}&per_page=30`);
    if (!res.ok) return [];
    const commits = (await res.json()) as Array<{ sha: string; commit: { message: string; committer: { date: string } } }>;
    return commits.map((c) => ({ version: c.sha, date: c.commit.committer.date, message: c.commit.message.split("\n")[0].slice(0, 200) }));
  }

  async readVersion(date: string, version: string) {
    if (!DATE_RE.test(date) || !/^[0-9a-f]{7,40}$/.test(version)) return null;
    const res = await this.api(`/contents/${this.dataDir}/briefings/${date}.json?ref=${version}`, { raw: true });
    return res.ok ? res.text() : null;
  }
}
