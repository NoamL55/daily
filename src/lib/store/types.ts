export type FileIndex = {
  /** Dates (AAAA-MM-JJ) disposant d'un fichier de briefing, triées de la plus récente à la plus ancienne. */
  briefings: string[];
  /** Fichiers d'actualisation partielle par date, triés par nom (ordre d'application). */
  updates: Record<string, string[]>;
  /** Empreinte de chaque édition (« date ») et actualisation (« date/nom ») : change quand le fichier est corrigé sous le même nom. */
  revisions?: Record<string, string>;
};

export type VersionInfo = { version: string; date: string; message: string };

export interface BriefingStore {
  readonly kind: "fs" | "github";
  /** Force la prochaine lecture à vérifier le dépôt distant. */
  refresh?(): void;
  index(): Promise<FileIndex>;
  readBriefing(date: string): Promise<string | null>;
  readUpdate(date: string, name: string): Promise<string | null>;
  writeBriefing(date: string, json: string, message: string): Promise<void>;
  writeUpdate(date: string, name: string, json: string, message: string): Promise<void>;
  /** Base cumulative des innovations : un fichier par projet, data/innovations/<projet>.json. */
  readInnovations(project: string): Promise<string | null>;
  writeInnovations(project: string, json: string, message: string): Promise<void>;
  /** PROFIL.md du propriétaire (lecture seule). */
  readProfile(): Promise<string | null>;
  /** Fichier d'un enregistrement préproduit : data/audio/<date>/<nom> (manifest.json, mp3 ou m4a). */
  readAudio(date: string, name: string): Promise<Buffer | null>;
  /** Appareils du propriétaire (data/materiel.json), valeurs de départ tant que rien n'est enregistré dans DAILY. */
  readHardware(): Promise<string | null>;
  /** Mémoire personnelle de départ : data/profile/depart.json (lecture seule). */
  readMemoryStart(): Promise<string | null>;
  /** Copie de la mémoire pour ChatGPT, si le propriétaire l'a activée : data/profile/memoire.json. */
  writeMemory(json: string): Promise<void>;
  /** Contexte quotidien déposé pour ChatGPT : data/contexte.json, remplacé à chaque fois. */
  writeContext(json: string, message: string): Promise<void>;
  /** État réel de la publication, déposé pour ChatGPT : data/etat-publication.json, remplacé à chaque changement. */
  writePublicationStatus(json: string): Promise<void>;
  /** Branches (autres que celle du site) où l'édition d'une date a été enregistrée par erreur. */
  strayEditions(date: string): Promise<string[]>;
  history(date: string): Promise<VersionInfo[]>;
  readVersion(date: string, version: string): Promise<string | null>;
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const AUDIO_NAME_RE = /^(manifest\.json|[a-z0-9][a-z0-9-]{0,60}\.(mp3|m4a))$/;
export const PROJECT_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
export const UPDATE_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,80}\.json$/i;

export class StoreError extends Error {
  constructor(
    message: string,
    public readonly code: "unauthorized" | "unavailable" | "conflict" | "invalid",
  ) {
    super(message);
  }
}
