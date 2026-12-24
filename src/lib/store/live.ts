import { createHash } from "node:crypto";
import { after } from "next/server";
import { db } from "@/lib/db/client";
import { sanitizeRunText } from "@/lib/service-runs";
import { DATE_RE, StoreError, UPDATE_NAME_RE, type BriefingStore, type FileIndex, type VersionInfo } from "./types";

type Head = { id: string; date: string; name: string; sha: string; known: Set<string>; baseSha: string | null; updatedAt: number };

/** Une autre instance peut venir de publier : la liste n'est gardée que le temps d'un affichage. */
const HEADS_TTL_MS = 1500;
const CONTENT_MAX = 400;
/** Marque des copies dans le dépôt : elles ne comptent pas comme des versions à part. */
const COPY_MARK = "[copie]";

/** Empreinte git d'un fichier : la même que celle donnée par GitHub. */
export function gitSha(content: string): string {
  const body = Buffer.from(content, "utf8");
  return createHash("sha1").update(`blob ${body.length}\0`).update(body).digest("hex");
}

function updatedAtOf(content: string): number {
  try {
    const at = Date.parse((JSON.parse(content) as { updatedAt?: string }).updatedAt ?? "");
    return Number.isFinite(at) ? at : 0;
  } catch {
    return 0;
  }
}

const key = (date: string, name: string) => (name ? `${date}/${name}` : date);

/**
 * Éditions publiées en base, visibles aussitôt, réunies avec celles du dépôt privé.
 * Le dépôt reste un canal complet : un fichier qu'on y dépose est lu comme avant, et chaque publication y est copiée.
 *
 * Même fichier des deux côtés : la base l'emporte si le dépôt n'a que sa copie, ou la version qu'elle a remplacée.
 * Un fichier du dépôt que la base ne connaît pas l'emporte s'il est au moins aussi récent (`updatedAt`).
 */
export class LiveStore implements BriefingStore {
  private heads: { at: number; value: Promise<Map<string, Head>> } | null = null;
  private readonly contents = new Map<string, string>();

  constructor(private readonly base: BriefingStore) {}

  get kind() {
    return this.base.kind;
  }
  refresh() {
    this.heads = null;
    this.base.refresh?.();
  }

  private loadHeads(): Promise<Map<string, Head>> {
    if (this.heads && Date.now() - this.heads.at < HEADS_TTL_MS) return this.heads.value;
    const value = (async () => {
      const d = await db();
      const rows = await d.query(
        `SELECT DISTINCT ON (date, name) id, date, name, sha, base_sha, updated_at,
                (SELECT string_agg(DISTINCT o.sha, ',') FROM edition_files o WHERE o.date = e.date AND o.name = e.name) AS known
           FROM edition_files e ORDER BY date, name, id DESC`,
      );
      return new Map(rows.map((r) => {
        const head: Head = { id: String(r.id), date: String(r.date), name: String(r.name), sha: String(r.sha), known: new Set(String(r.known).split(",")), baseSha: (r.base_sha as string | null) ?? null, updatedAt: new Date(r.updated_at as string).getTime() };
        return [key(head.date, head.name), head];
      }));
    })();
    this.heads = { at: Date.now(), value };
    // Base muette : le dépôt suffit à afficher le journal. Rien n'est gardé, la lecture suivante réessaie.
    return value.catch(() => {
      this.heads = null;
      return new Map<string, Head>();
    });
  }

  private async content(id: string): Promise<string | null> {
    const known = this.contents.get(id);
    if (known !== undefined) return known;
    const rows = await (await db()).query(`SELECT content FROM edition_files WHERE id = $1`, [id]);
    if (!rows.length) return null;
    if (this.contents.size >= CONTENT_MAX) this.contents.delete(this.contents.keys().next().value as string);
    this.contents.set(id, String(rows[0].content));
    return String(rows[0].content);
  }

  private async baseIndex(heads: Map<string, Head>): Promise<FileIndex> {
    try {
      return await this.base.index();
    } catch (error) {
      // GitHub en panne : ce qui a été publié en base reste lisible.
      if (heads.size) return { briefings: [], updates: {} };
      throw error;
    }
  }

  async index(): Promise<FileIndex> {
    const heads = await this.loadHeads();
    const index = await this.baseIndex(heads);
    if (!heads.size) return index;
    const briefings = new Set(index.briefings);
    const updates: Record<string, string[]> = Object.fromEntries(Object.entries(index.updates).map(([d, list]) => [d, [...list]]));
    const revisions = { ...index.revisions };
    for (const [k, h] of heads) {
      if (!h.name) briefings.add(h.date);
      else if (!(updates[h.date] ??= []).includes(h.name)) updates[h.date].push(h.name);
      revisions[k] = revisions[k] && revisions[k] !== h.sha ? `${revisions[k]}+${h.sha}` : h.sha;
    }
    for (const list of Object.values(updates)) list.sort();
    return { briefings: [...briefings].sort().reverse(), updates, revisions };
  }

  private readBase(date: string, name: string) {
    return name ? this.base.readUpdate(date, name) : this.base.readBriefing(date);
  }

  /** Version à afficher, et son origine. */
  private async resolve(date: string, name: string): Promise<{ from: "base" | "depot"; text: string } | null> {
    const head = (await this.loadHeads()).get(key(date, name));
    if (!head) {
      const text = await this.readBase(date, name);
      return text === null ? null : { from: "depot", text };
    }
    let remote: string | null = null;
    try {
      const sha = (await this.base.index()).revisions?.[key(date, name)];
      const ours = (s: string) => head.known.has(s) || s === head.baseSha;
      if (!sha || !ours(sha)) {
        remote = await this.readBase(date, name);
        if (remote !== null && (ours(gitSha(remote)) || updatedAtOf(remote) < head.updatedAt)) remote = null;
      }
    } catch {
      remote = null;
    }
    if (remote !== null) return { from: "depot", text: remote };
    const text = await this.content(head.id);
    return text === null ? null : { from: "base", text };
  }

  async readBriefing(date: string) {
    return DATE_RE.test(date) ? ((await this.resolve(date, ""))?.text ?? null) : null;
  }
  async readUpdate(date: string, name: string) {
    return DATE_RE.test(date) && UPDATE_NAME_RE.test(name) ? ((await this.resolve(date, name))?.text ?? null) : null;
  }

  private async write(date: string, name: string, json: string, message: string): Promise<void> {
    if (!DATE_RE.test(date)) throw new StoreError("Date invalide", "invalid");
    if (name && !UPDATE_NAME_RE.test(name)) throw new StoreError("Nom de fichier invalide", "invalid");
    // Un dépôt lent ne retarde pas la publication : sans réponse, la comparaison se fera sur les heures.
    const current = await Promise.race([this.readBase(date, name).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
    let saved = false;
    try {
      const d = await db();
      await d.query(`INSERT INTO edition_files (date, name, content, sha, base_sha, updated_at, message) VALUES ($1, $2, $3, $4, $5, $6, $7)`, [
        date, name, json, gitSha(json), current === null ? null : gitSha(current), new Date(updatedAtOf(json) || Date.now()).toISOString(), message.slice(0, 300),
      ]);
      saved = true;
    } catch {
      // Base indisponible : le dépôt prend le relais, sinon l'erreur remonte telle quelle.
      await (name ? this.base.writeUpdate(date, name, json, message) : this.base.writeBriefing(date, json, message));
    }
    this.heads = null;
    if (saved) await this.copySoon();
  }

  /** La copie part après la réponse : la publication ne l'attend jamais. */
  private async copySoon() {
    try {
      after(() => this.copyPending());
    } catch {
      await this.copyPending(); // hors d'une requête (tests, scripts)
    }
  }

  /** Copie dans le dépôt tout ce qui ne l'est pas encore. Un échec est noté et retenté au prochain passage. */
  async copyPending(): Promise<{ copied: number; failed: number }> {
    const result = { copied: 0, failed: 0 };
    const d = await db().catch(() => null);
    if (!d) return result;
    const rows = await d.query(`SELECT DISTINCT ON (date, name) id, date, name, message FROM edition_files WHERE copied_at IS NULL ORDER BY date, name, id DESC`).catch(() => []);
    // Le fichier du jour passe avant ses actualisations : sans lui, elles ne s'affichent pas.
    for (const r of rows.sort((a, b) => key(String(a.date), String(a.name)).localeCompare(key(String(b.date), String(b.name))))) {
      const [date, name] = [String(r.date), String(r.name)];
      try {
        const shown = await this.resolve(date, name);
        const text = await this.content(String(r.id));
        // Le dépôt a reçu entre-temps une version plus récente : on ne l'écrase pas.
        if (text !== null && shown?.from !== "depot") {
          const message = `${String(r.message)} ${COPY_MARK}`;
          await (name ? this.base.writeUpdate(date, name, text, message) : this.base.writeBriefing(date, text, message));
        }
        await d.query(`UPDATE edition_files SET copied_at = now(), copy_error = NULL WHERE date = $1 AND name = $2 AND id <= $3 AND copied_at IS NULL`, [date, name, r.id]);
        result.copied++;
      } catch (error) {
        result.failed++;
        await d.query(`UPDATE edition_files SET copy_error = $2 WHERE id = $1`, [r.id, sanitizeRunText(error) ?? "erreur"]).catch(() => {});
      }
    }
    return result;
  }

  /** Fichiers de cette date déposés dans le dépôt par quelqu'un d'autre que DAILY (« nom:empreinte »). */
  async foreignFiles(date: string): Promise<string[]> {
    const [heads, index] = [await this.loadHeads(), await this.base.index()];
    const names = [...(index.briefings.includes(date) ? [""] : []), ...(index.updates[date] ?? [])];
    const found = await Promise.all(names.map(async (name) => {
      const sha = index.revisions?.[key(date, name)] ?? gitSha((await this.readBase(date, name)) ?? "");
      return heads.get(key(date, name))?.known.has(sha) ? null : `${name}:${sha}`;
    }));
    return found.filter((x) => x !== null);
  }

  async copyState(): Promise<{ pending: number; error: string | null; lastCopyAt: string | null }> {
    const [r] = await (await db()).query(`SELECT count(*) FILTER (WHERE copied_at IS NULL)::int AS pending, max(copied_at) AS last,
      (SELECT copy_error FROM edition_files WHERE copied_at IS NULL AND copy_error IS NOT NULL ORDER BY id DESC LIMIT 1) AS error FROM edition_files`);
    return { pending: Number(r.pending), error: (r.error as string | null) ?? null, lastCopyAt: r.last ? new Date(r.last as string).toISOString() : null };
  }

  writeBriefing(date: string, json: string, message: string) {
    return this.write(date, "", json, message);
  }
  writeUpdate(date: string, name: string, json: string, message: string) {
    return this.write(date, name, json, message);
  }

  async history(date: string): Promise<VersionInfo[]> {
    if (!DATE_RE.test(date)) return [];
    const [own, base] = await Promise.all([
      db().then((d) => d.query(`SELECT id, at, message FROM edition_files WHERE date = $1 AND name = '' ORDER BY id DESC LIMIT 60`, [date])).catch(() => []),
      this.base.history(date).catch(() => [] as VersionInfo[]),
    ]);
    return [
      ...own.map((r) => ({ version: `base-${r.id}`, date: new Date(r.at as string).toISOString(), message: String(r.message) })),
      ...base.filter((v) => this.kind === "fs" || !v.message.endsWith(COPY_MARK)),
    ].sort((a, b) => b.date.localeCompare(a.date));
  }

  async readVersion(date: string, version: string) {
    const own = /^base-(\d{1,18})$/.exec(version);
    if (!own) return this.base.readVersion(date, version);
    const rows = await (await db()).query(`SELECT content FROM edition_files WHERE id = $1 AND date = $2 AND name = ''`, [own[1], date]);
    return rows.length ? String(rows[0].content) : null;
  }

  readInnovations(project: string) { return this.base.readInnovations(project); }
  writeInnovations(project: string, json: string, message: string) { return this.base.writeInnovations(project, json, message); }
  readProfile() { return this.base.readProfile(); }
  readAudio(date: string, name: string) { return this.base.readAudio(date, name); }
  readHardware() { return this.base.readHardware(); }
  readMemoryStart() { return this.base.readMemoryStart(); }
  writeMemory(json: string) { return this.base.writeMemory(json); }
  writeContext(json: string, message: string) { return this.base.writeContext(json, message); }
  writePublicationStatus(json: string) { return this.base.writePublicationStatus(json); }
  strayEditions(date: string) { return this.base.strayEditions(date); }
}
