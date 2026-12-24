import "server-only";
import { createHash } from "node:crypto";

/**
 * Accès SQL minimal : une fonction `query(texte, paramètres)` qui renvoie des lignes.
 * - Production : Neon (pilote HTTP serverless), via DATABASE_URL posée par l'intégration Vercel.
 * - Tests : PGlite (Postgres en mémoire), injecté par setDatabase().
 * Toutes les requêtes sont paramétrées : aucune valeur n'est concaténée dans le SQL.
 */
export type Row = Record<string, unknown>;
export type Db = { query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]> };

let injected: Db | null = null;
let neonDb: Db | null = null;
let migrated: Promise<void> | null = null;

export function setDatabase(db: Db | null) {
  injected = db;
  migrated = null;
}

export function databaseConfigured(): boolean {
  return Boolean(injected || process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.DAILY_LOCAL_DB);
}

export class DatabaseUnavailable extends Error {
  constructor() {
    super("Base de données non configurée : ajouter Neon au projet Vercel (voir DEPLOYMENT.md)");
  }
}

async function base(): Promise<Db> {
  if (injected) return injected;
  if (neonDb) return neonDb;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url && process.env.DAILY_LOCAL_DB && process.env.NODE_ENV !== "production" || (!url && process.env.DAILY_LOCAL_DB && process.env.DAILY_E2E === "1")) {
    // Développement et tests de bout en bout : Postgres embarqué (PGlite) dans un dossier local.
    const mod = "@electric-sql/pglite";
    const { PGlite } = (await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ mod)) as typeof import("@electric-sql/pglite");
    // Une seule instance par processus, même si Next charge ce module dans plusieurs graphes.
    const g = globalThis as unknown as { __dailyPglite?: InstanceType<typeof PGlite> };
    g.__dailyPglite ??= new PGlite(process.env.DAILY_LOCAL_DB);
    const pg = g.__dailyPglite;
    neonDb = { query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never };
    return neonDb;
  }
  if (!url) throw new DatabaseUnavailable();
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  neonDb = { query: async (text, params = []) => (await sql.query(text, params)) as never };
  return neonDb;
}

export async function db(): Promise<Db> {
  const d = await base();
  if (!migrated) migrated = migrate(d).catch((e) => {
    migrated = null;
    throw e;
  });
  await migrated;
  return d;
}

/** Schéma idempotent, appliqué au premier accès. */
export const MIGRATIONS: string[] = [
  `CREATE TABLE IF NOT EXISTS provider_cache (key TEXT PRIMARY KEY, value JSONB NOT NULL, fetched_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS planner_items (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL DEFAULT 'personal',
    subject TEXT,
    start_at TIMESTAMPTZ,
    end_at TIMESTAMPTZ,
    all_day BOOLEAN NOT NULL DEFAULT FALSE,
    due_at TIMESTAMPTZ,
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'todo',
    estimate_minutes INTEGER,
    location TEXT,
    recurrence TEXT,
    subtasks JSONB NOT NULL DEFAULT '[]'::jsonb,
    links JSONB NOT NULL DEFAULT '[]'::jsonb,
    reminders JSONB NOT NULL DEFAULT '[]'::jsonb,
    position DOUBLE PRECISION NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'manual',
    external_id TEXT,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS planner_items_time ON planner_items (start_at, due_at) WHERE deleted = FALSE`,
  `CREATE TABLE IF NOT EXISTS myges_account (
    id TEXT PRIMARY KEY DEFAULT 'owner',
    username_enc TEXT,
    token_enc TEXT,
    token_expires_at TIMESTAMPTZ,
    key_version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'disconnected',
    last_sync_at TIMESTAMPTZ,
    last_error TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS myges_events (
    reservation_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT,
    modality TEXT,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    teacher TEXT,
    room TEXT,
    campus TEXT,
    color TEXT,
    status TEXT NOT NULL DEFAULT 'scheduled',
    changes JSONB NOT NULL DEFAULT '[]'::jsonb,
    raw_hash TEXT,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS myges_data (
    kind TEXT PRIMARY KEY,
    payload JSONB NOT NULL,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS myges_runs (
    id BIGSERIAL PRIMARY KEY,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ok BOOLEAN NOT NULL,
    summary TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS user_places (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    address TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'other',
    prep_minutes INTEGER NOT NULL DEFAULT 0
  )`,
  // Carnet de notes propre à DAILY (jamais écrasé par MyGES : voir docs/ECOLE.md).
  `CREATE TABLE IF NOT EXISTS grade_blocks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    trimester INTEGER,
    position DOUBLE PRECISION NOT NULL DEFAULT 0,
    ects_target DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS grade_subjects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    myges_course TEXT UNIQUE,
    block_id TEXT REFERENCES grade_blocks(id) ON DELETE SET NULL,
    trimester INTEGER,
    coef DOUBLE PRECISION,
    ects DOUBLE PRECISION,
    myges_coef DOUBLE PRECISION,
    myges_ects DOUBLE PRECISION,
    myges_average DOUBLE PRECISION,
    teacher TEXT,
    weighting JSONB,
    hidden BOOLEAN NOT NULL DEFAULT FALSE,
    position DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS grade_entries (
    id TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL REFERENCES grade_subjects(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'cc',
    value DOUBLE PRECISION NOT NULL,
    out_of DOUBLE PRECISION NOT NULL DEFAULT 20,
    weight DOUBLE PRECISION,
    date TEXT,
    source TEXT NOT NULL DEFAULT 'manual',
    myges_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS grade_entries_subject ON grade_entries (subject_id)`,
  `CREATE TABLE IF NOT EXISTS grade_settings (
    id TEXT PRIMARY KEY DEFAULT 'owner',
    weighting JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Décisions du propriétaire sur les propositions d'innovations (gardée ou archivée).
  `CREATE TABLE IF NOT EXISTS innovation_decisions (
    project TEXT NOT NULL,
    item_id TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('kept', 'dismissed', 'rejected')),
    decided_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    edition_date TEXT NOT NULL,
    PRIMARY KEY (project, item_id)
  )`,
  // Une seule instruction : deux serveurs qui démarrent ensemble passent l'un après l'autre.
  `ALTER TABLE innovation_decisions
    DROP CONSTRAINT IF EXISTS innovation_decisions_decision_check,
    ADD CONSTRAINT innovation_decisions_decision_check CHECK (decision IN ('kept', 'dismissed', 'rejected'))`,
  // Données personnelles communes à tous les appareils : favoris, suivi des fiches, matériel, options (src/lib/records.ts).
  `CREATE TABLE IF NOT EXISTS user_records (
    scope TEXT NOT NULL,
    key TEXT NOT NULL,
    value JSONB,
    at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (scope, key)
  )`,
  // Toutes les valeurs successives, y compris celles qu'un changement plus récent a remplacées : rien n'est perdu.
  `CREATE TABLE IF NOT EXISTS user_record_log (
    id BIGSERIAL PRIMARY KEY,
    scope TEXT NOT NULL,
    key TEXT NOT NULL,
    value JSONB,
    at TIMESTAMPTZ NOT NULL,
    kept BOOLEAN NOT NULL DEFAULT TRUE
  )`,
  `CREATE INDEX IF NOT EXISTS user_record_log_key ON user_record_log (scope, key, id DESC)`,
  // Tentatives auprès des services externes (Réglages › Intégrations). Aucun secret ni donnée personnelle.
  `CREATE TABLE IF NOT EXISTS service_runs (
    id BIGSERIAL PRIMARY KEY,
    service TEXT NOT NULL,
    ok BOOLEAN NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    error TEXT,
    detail TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS service_runs_service_at ON service_runs (service, at DESC)`,
  // Moteur d'images (docs/DAILY-IMAGE-ENGINE.md) : résolutions réussies, partagées entre instances.
  `CREATE TABLE IF NOT EXISTS media_cache (key TEXT PRIMARY KEY, value JSONB NOT NULL, fetched_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  // Image choisie pour chaque article d'une édition : stabilité et anti-répétition sur 30 jours.
  `CREATE TABLE IF NOT EXISTS media_usage (
    edition TEXT NOT NULL,
    section TEXT NOT NULL,
    article_id TEXT NOT NULL,
    media_key TEXT NOT NULL,
    url TEXT NOT NULL,
    signature TEXT NOT NULL,
    tier TEXT NOT NULL,
    image JSONB NOT NULL,
    chosen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (edition, section, article_id)
  )`,
  `CREATE INDEX IF NOT EXISTS media_usage_edition_key ON media_usage (edition, media_key)`,
  // Notifications (docs/DAILY-NOTIFICATIONS.md). `dedupe_key` unique : un événement n'est annoncé qu'une fois.
  `CREATE TABLE IF NOT EXISTS notif_state (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS app_secrets (name TEXT PRIMARY KEY, value_enc TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS push_devices (
    id TEXT PRIMARY KEY,
    endpoint_hash TEXT NOT NULL UNIQUE,
    subscription_enc TEXT NOT NULL,
    service TEXT NOT NULL,
    label TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_sent_at TIMESTAMPTZ,
    last_received_at TIMESTAMPTZ,
    last_error TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    dedupe_key TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    href TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    due_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at TIMESTAMPTZ,
    deleted BOOLEAN NOT NULL DEFAULT FALSE
  )`,
  `CREATE INDEX IF NOT EXISTS notifications_recent ON notifications (created_at DESC) WHERE deleted = FALSE`,
  `CREATE TABLE IF NOT EXISTS push_deliveries (
    id BIGSERIAL PRIMARY KEY,
    notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL REFERENCES push_devices(id) ON DELETE CASCADE,
    state TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    claimed_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    received_at TIMESTAMPTZ,
    last_error TEXT,
    UNIQUE (notification_id, device_id)
  )`,
  `CREATE INDEX IF NOT EXISTS push_deliveries_due ON push_deliveries (next_attempt_at) WHERE state IN ('pending', 'sending')`,
  // Résumés de cours écrits ou dictés (src/lib/school/notes.ts).
  `CREATE TABLE IF NOT EXISTS course_notes (
    id TEXT PRIMARY KEY,
    course_ids JSONB NOT NULL,
    course TEXT NOT NULL,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // DAILY Vocal : texte puis MP3 (base64) de chaque chapitre, gardés trois jours (src/lib/voice/store.ts).
  `CREATE TABLE IF NOT EXISTS voice_audio (
    key TEXT PRIMARY KEY,
    sentences JSONB NOT NULL,
    audio TEXT,
    marks JSONB,
    seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Éditions publiées directement dans DAILY (src/lib/store/live.ts). Une ligne par version, jamais modifiée ni effacée.
  // `name` vide : fichier du jour ; sinon, nom de l'actualisation. `sha` : empreinte git, pour reconnaître la copie du dépôt.
  `CREATE TABLE IF NOT EXISTS edition_files (
    id BIGSERIAL PRIMARY KEY,
    date TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    sha TEXT NOT NULL,
    base_sha TEXT,
    updated_at TIMESTAMPTZ NOT NULL,
    message TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    copied_at TIMESTAMPTZ,
    copy_error TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS edition_files_key ON edition_files (date, name, id DESC)`,
  `CREATE INDEX IF NOT EXISTS edition_files_pending ON edition_files (id) WHERE copied_at IS NULL`,
  // Journal des publications et de leurs contrôles (administration). Aucun contenu d'édition.
  `CREATE TABLE IF NOT EXISTS publication_events (
    id BIGSERIAL PRIMARY KEY,
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    channel TEXT NOT NULL,
    action TEXT NOT NULL,
    edition TEXT,
    ok BOOLEAN NOT NULL,
    visible BOOLEAN,
    ms INTEGER,
    errors JSONB NOT NULL DEFAULT '[]'::jsonb
  )`,
  `CREATE INDEX IF NOT EXISTS publication_events_at ON publication_events (at DESC)`,
  // Accès accordés au connecteur (src/lib/oauth). Codes et jetons : empreinte SHA-256 seulement.
  `CREATE TABLE IF NOT EXISTS oauth_grants (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    scope TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS oauth_codes (
    hash TEXT PRIMARY KEY,
    grant_id TEXT NOT NULL REFERENCES oauth_grants(id) ON DELETE CASCADE,
    redirect_uri TEXT NOT NULL,
    challenge TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS oauth_tokens (
    hash TEXT PRIMARY KEY,
    grant_id TEXT NOT NULL REFERENCES oauth_grants(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    parent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    retired_at TIMESTAMPTZ
  )`,
  `CREATE INDEX IF NOT EXISTS oauth_tokens_grant ON oauth_tokens (grant_id)`,
  // D'où vient l'accès : l'application de l'ordinateur, ou ChatGPT dans le cloud. Avant cette colonne, seule l'application était connectée.
  `ALTER TABLE oauth_grants ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'bureau'`,
  // Une seule rédaction à la fois (src/lib/connector/lease.ts).
  `CREATE TABLE IF NOT EXISTS writer_leases (key TEXT PRIMARY KEY, holder TEXT NOT NULL, kind TEXT NOT NULL, until TIMESTAMPTZ NOT NULL)`,
];

/** Empreinte du schéma : une base déjà à jour se reconnaît en une seule requête, au lieu de rejouer chaque instruction. */
const SCHEMA_HASH = createHash("sha256").update(MIGRATIONS.join("\n")).digest("hex");

async function migrate(d: Db) {
  const known = await d.query(`SELECT 1 FROM schema_versions WHERE hash=$1`, [SCHEMA_HASH]).catch((e: { code?: string }) => {
    if (e.code === "42P01") return []; // table absente : première utilisation
    throw e;
  });
  if (known.length) return;
  for (const statement of MIGRATIONS) {
    await d.query(statement).catch(async (e: { code?: string }) => {
      // Objet créé au même instant par un autre serveur : chaque instruction peut être rejouée sans effet.
      if (!e.code || !["23505", "42710", "42P07"].includes(e.code)) throw e;
      await d.query(statement);
    });
  }
  await d.query(`CREATE TABLE IF NOT EXISTS schema_versions (hash TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await d.query(`INSERT INTO schema_versions (hash) VALUES ($1) ON CONFLICT DO NOTHING`, [SCHEMA_HASH]);
}
