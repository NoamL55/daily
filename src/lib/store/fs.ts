import { promises as fs } from "node:fs";
import path from "node:path";
import { AUDIO_NAME_RE, DATE_RE, PROJECT_RE, UPDATE_NAME_RE, StoreError, type BriefingStore, type FileIndex, type VersionInfo } from "./types";

/** Stockage local (développement, tests) : même arborescence que le dépôt GitHub. */
export class FsStore implements BriefingStore {
  readonly kind = "fs" as const;
  constructor(private readonly root: string) {}

  private briefingPath(date: string) {
    if (!DATE_RE.test(date)) throw new StoreError("Date invalide", "invalid");
    return path.join(this.root, "briefings", `${date}.json`);
  }
  private updatePath(date: string, name: string) {
    if (!DATE_RE.test(date) || !UPDATE_NAME_RE.test(name)) throw new StoreError("Nom de fichier invalide", "invalid");
    return path.join(this.root, "updates", date, name);
  }
  private historyDir(date: string) {
    return path.join(this.root, ".history", date);
  }

  async index(): Promise<FileIndex> {
    const briefings = (await fs.readdir(path.join(this.root, "briefings")).catch(() => [] as string[]))
      .filter((f) => f.endsWith(".json") && DATE_RE.test(f.slice(0, -5)))
      .map((f) => f.slice(0, -5))
      .sort()
      .reverse();
    const updates: Record<string, string[]> = {};
    const dirs = await fs.readdir(path.join(this.root, "updates")).catch(() => [] as string[]);
    for (const dir of dirs) {
      if (!DATE_RE.test(dir)) continue;
      const files = (await fs.readdir(path.join(this.root, "updates", dir)).catch(() => [] as string[])).filter((f) => UPDATE_NAME_RE.test(f)).sort();
      if (files.length) updates[dir] = files;
    }
    return { briefings, updates };
  }

  readBriefing(date: string) {
    return fs.readFile(this.briefingPath(date), "utf8").catch(() => null);
  }
  readUpdate(date: string, name: string) {
    return fs.readFile(this.updatePath(date, name), "utf8").catch(() => null);
  }

  async writeBriefing(date: string, json: string, message: string) {
    const file = this.briefingPath(date);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const previous = await fs.readFile(file, "utf8").catch(() => null);
    if (previous !== null && previous !== json) {
      const dir = this.historyDir(date);
      await fs.mkdir(dir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      await fs.writeFile(path.join(dir, `${stamp}.json`), previous, "utf8");
      await fs.writeFile(path.join(dir, `${stamp}.txt`), message, "utf8");
    }
    await fs.writeFile(file, json, "utf8");
  }

  async writeUpdate(date: string, name: string, json: string) {
    const file = this.updatePath(date, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, json, "utf8");
  }

  private innovationPath(project: string) {
    if (!PROJECT_RE.test(project)) throw new StoreError("Projet invalide", "invalid");
    return path.join(this.root, "innovations", `${project}.json`);
  }
  readInnovations(project: string) {
    return fs.readFile(this.innovationPath(project), "utf8").catch(() => null);
  }
  async writeInnovations(project: string, json: string) {
    const file = this.innovationPath(project);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, json, "utf8");
  }

  readAudio(date: string, name: string) {
    if (!DATE_RE.test(date) || !AUDIO_NAME_RE.test(name)) return Promise.resolve(null);
    return fs.readFile(path.join(this.root, "audio", date, name)).catch(() => null);
  }
  readHardware() {
    return fs.readFile(path.join(this.root, "materiel.json"), "utf8").catch(() => null);
  }
  readProfile() {
    return fs.readFile(path.join(this.root, "PROFIL.md"), "utf8").catch(() => null);
  }
  readMemoryStart() {
    return fs.readFile(path.join(this.root, "profile", "depart.json"), "utf8").catch(() => null);
  }
  async writeMemory(json: string) {
    await fs.mkdir(path.join(this.root, "profile"), { recursive: true });
    await fs.writeFile(path.join(this.root, "profile", "memoire.json"), json, "utf8");
  }
  async writeContext(json: string) {
    await fs.mkdir(this.root, { recursive: true });
    await fs.writeFile(path.join(this.root, "contexte.json"), json, "utf8");
  }

  async writePublicationStatus(json: string) {
    await fs.mkdir(this.root, { recursive: true });
    await fs.writeFile(path.join(this.root, "etat-publication.json"), json, "utf8");
  }
  async strayEditions(): Promise<string[]> {
    return [];
  }

  async history(date: string): Promise<VersionInfo[]> {
    if (!DATE_RE.test(date)) return [];
    const dir = this.historyDir(date);
    const files = (await fs.readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".json")).sort().reverse();
    return Promise.all(
      files.map(async (f) => {
        const version = f.slice(0, -5);
        const message = await fs.readFile(path.join(dir, `${version}.txt`), "utf8").catch(() => "Version précédente");
        const iso = version.replace(/^(\d{4}-\d{2}-\d{2}T\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, "$1:$2:$3.$4Z");
        return { version, date: iso, message };
      }),
    );
  }

  readVersion(date: string, version: string) {
    if (!DATE_RE.test(date) || !/^[\w-]+$/.test(version)) return Promise.resolve(null);
    return fs.readFile(path.join(this.historyDir(date), `${version}.json`), "utf8").catch(() => null);
  }
}
