import "server-only";
import { createHash } from "node:crypto";
import { decrypt, encrypt } from "../crypto";
import { db } from "../db/client";
import { importMygesGrades } from "../grades/repo";
import { MygesError, apiGet, login, normalizeAbsences, normalizeAgenda, normalizeCourseFiles, normalizeCourses, normalizeGrades, normalizeNews, normalizeProjectSteps, normalizeProjects, type MygesAnnualProject, type MygesCourseEvent, type MygesFile, type MygesGrade, type MygesToken, type MygesYearCourse, displayFile } from "./client";

export type AccountStatus = {
  status: "disconnected" | "connected" | "expired" | "error";
  username: string | null;
  tokenExpiresAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  /** Vrai si le jeton expire dans moins de 24 h : l'utilisateur est prévenu. */
  expiresSoon: boolean;
};

export async function accountStatus(): Promise<AccountStatus> {
  const d = await db();
  const rows = await d.query(`SELECT * FROM myges_account WHERE id='owner'`);
  const r = rows[0];
  if (!r) return { status: "disconnected", username: null, tokenExpiresAt: null, lastSyncAt: null, lastError: null, expiresSoon: false };
  const exp = r.token_expires_at ? new Date(r.token_expires_at as string).toISOString() : null;
  const expired = exp ? Date.parse(exp) <= Date.now() : false;
  let username: string | null = null;
  try {
    username = r.username_enc ? decrypt(String(r.username_enc)) : null;
  } catch {
    username = null;
  }
  return {
    status: !r.token_enc ? "disconnected" : expired ? "expired" : (r.status as AccountStatus["status"]),
    username,
    tokenExpiresAt: exp,
    lastSyncAt: r.last_sync_at ? new Date(r.last_sync_at as string).toISOString() : null,
    lastError: (r.last_error as string | null) ?? null,
    expiresSoon: !!exp && !expired && Date.parse(exp) - Date.now() < 24 * 3600_000,
  };
}

/** Connexion : le mot de passe sert à obtenir le jeton puis est oublié. Seuls l'identifiant et le jeton sont stockés, chiffrés. */
export async function connect(username: string, password: string, fetchImpl?: typeof fetch): Promise<AccountStatus> {
  const token = await login(username.trim(), password, fetchImpl);
  const d = await db();
  await d.query(
    `INSERT INTO myges_account (id, username_enc, token_enc, token_expires_at, status, last_error, updated_at)
     VALUES ('owner', $1, $2, $3, 'connected', NULL, now())
     ON CONFLICT (id) DO UPDATE SET username_enc=EXCLUDED.username_enc, token_enc=EXCLUDED.token_enc, token_expires_at=EXCLUDED.token_expires_at, status='connected', last_error=NULL, updated_at=now()`,
    [encrypt(username.trim()), encrypt(JSON.stringify(token)), token.expiresAt],
  );
  return accountStatus();
}

/** Déconnexion et révocation locale : jeton et identifiant effacés ; les données déjà synchronisées peuvent l'être aussi. */
export async function disconnect(options: { purge?: boolean } = {}) {
  const d = await db();
  await d.query(`UPDATE myges_account SET token_enc=NULL, username_enc=NULL, token_expires_at=NULL, status='disconnected', updated_at=now() WHERE id='owner'`);
  if (options.purge) {
    await d.query(`DELETE FROM myges_events`);
    await d.query(`DELETE FROM myges_data`);
  }
}

export async function currentToken(): Promise<MygesToken> {
  const d = await db();
  const rows = await d.query(`SELECT token_enc, token_expires_at FROM myges_account WHERE id='owner'`);
  const r = rows[0];
  if (!r?.token_enc) throw new MygesError("expired", "MyGES n'est pas connecté");
  if (r.token_expires_at && Date.parse(new Date(r.token_expires_at as string).toISOString()) <= Date.now()) throw new MygesError("expired", "Session MyGES expirée : reconnexion nécessaire");
  return JSON.parse(decrypt(String(r.token_enc))) as MygesToken;
}

function hashEvent(e: MygesCourseEvent) {
  return createHash("sha256").update(JSON.stringify([e.name, e.startAt, e.endAt, e.room, e.campus, e.teacher, e.modality])).digest("hex").slice(0, 16);
}

export type SyncSummary = { ok: boolean; added: number; changed: number; cancelled: number; unchanged: number; partial: string[]; error?: string };

const FIELDS: Array<[keyof MygesCourseEvent, string, string]> = [
  ["startAt", "start_at", "horaire"],
  ["endAt", "end_at", "horaire de fin"],
  ["room", "room", "salle"],
  ["campus", "campus", "campus"],
  ["teacher", "teacher", "intervenant"],
  ["modality", "modality", "modalité"],
];

/**
 * Synchronisation de l'agenda sur une fenêtre [from, to] :
 * - clé stable = reservation_id (aucun doublon) ;
 * - changement de salle, d'horaire, de campus ou d'intervenant → journalisé dans `changes` ;
 * - un cours futur de la fenêtre qui disparaît → marqué « annulé » (MyGES n'a pas de champ annulation) ;
 * - les tâches et notes manuelles vivent dans une autre table : jamais écrasées.
 */
export async function applyAgenda(events: MygesCourseEvent[], from: Date, to: Date, now = new Date()): Promise<Omit<SyncSummary, "ok" | "partial">> {
  const d = await db();
  const existing = await d.query(`SELECT * FROM myges_events WHERE start_at >= $1 AND start_at < $2`, [from.toISOString(), to.toISOString()]);
  const byId = new Map(existing.map((r) => [String(r.reservation_id), r]));
  let added = 0;
  let changed = 0;
  let unchanged = 0;
  for (const e of events) {
    const prev = byId.get(e.reservationId) ?? (await d.query(`SELECT * FROM myges_events WHERE reservation_id=$1`, [e.reservationId]))[0];
    const hash = hashEvent(e);
    if (!prev) {
      await d.query(
        `INSERT INTO myges_events (reservation_id, name, type, modality, start_at, end_at, teacher, room, campus, color, status, raw_hash, last_seen_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'scheduled',$11,$12)`,
        [e.reservationId, e.name, e.type ?? null, e.modality ?? null, e.startAt, e.endAt, e.teacher ?? null, e.room ?? null, e.campus ?? null, e.color ?? null, hash, now.toISOString()],
      );
      added++;
      continue;
    }
    byId.delete(e.reservationId);
    if (prev.raw_hash === hash && prev.status !== "cancelled") {
      await d.query(`UPDATE myges_events SET last_seen_at=$2 WHERE reservation_id=$1`, [e.reservationId, now.toISOString()]);
      unchanged++;
      continue;
    }
    const diffs: Array<{ field: string; from: string | null; to: string | null; at: string }> = [];
    for (const [key, column, label] of FIELDS) {
      const before = prev[column] instanceof Date ? (prev[column] as Date).toISOString() : prev[column] === null || prev[column] === undefined ? null : column.endsWith("_at") ? new Date(String(prev[column])).toISOString() : String(prev[column]);
      const after = (e[key] as string | undefined) ?? null;
      if (before !== after) diffs.push({ field: label, from: before, to: after, at: now.toISOString() });
    }
    if (prev.status === "cancelled") diffs.push({ field: "statut", from: "annulé", to: "rétabli", at: now.toISOString() });
    const history = [...(Array.isArray(prev.changes) ? (prev.changes as unknown[]) : JSON.parse(String(prev.changes ?? "[]"))), ...diffs].slice(-30);
    await d.query(
      `UPDATE myges_events SET name=$2, type=$3, modality=$4, start_at=$5, end_at=$6, teacher=$7, room=$8, campus=$9, color=$10, status=$11, changes=$12, raw_hash=$13, last_seen_at=$14 WHERE reservation_id=$1`,
      [e.reservationId, e.name, e.type ?? null, e.modality ?? null, e.startAt, e.endAt, e.teacher ?? null, e.room ?? null, e.campus ?? null, e.color ?? null, diffs.length ? "changed" : "scheduled", JSON.stringify(history), hash, now.toISOString()],
    );
    if (diffs.length) changed++;
    else unchanged++;
  }
  // Disparus : seulement les cours futurs (un cours passé qui sort de la fenêtre n'est pas « annulé »).
  let cancelled = 0;
  for (const [id, prev] of byId) {
    const start = Date.parse(new Date(prev.start_at as string).toISOString());
    if (start > now.getTime() && prev.status !== "cancelled") {
      const history = [...(Array.isArray(prev.changes) ? (prev.changes as unknown[]) : JSON.parse(String(prev.changes ?? "[]"))), { field: "statut", from: "prévu", to: "annulé", at: now.toISOString() }];
      await d.query(`UPDATE myges_events SET status='cancelled', changes=$2 WHERE reservation_id=$1`, [id, JSON.stringify(history)]);
      cancelled++;
    }
  }
  return { added, changed, cancelled, unchanged };
}

async function saveData(kind: string, payload: unknown) {
  const d = await db();
  await d.query(`INSERT INTO myges_data (kind, payload, fetched_at) VALUES ($1, $2, now()) ON CONFLICT (kind) DO UPDATE SET payload=EXCLUDED.payload, fetched_at=now()`, [kind, JSON.stringify(payload)]);
}

/* ---------- Cours de l'année, supports et projets annuels ---------- */

export const MAX_COURSES_PER_SYNC = 40;
export const FILES_TTL_MS = 24 * 3600_000;

export type CourseFilesEntry = { fetchedAt: string; files: MygesFile[]; error?: string };
export type CourseFilesPayload = { byCourse: Record<string, CourseFilesEntry> };

/**
 * Liste des cours de l'année, supports (métadonnées seulement) et projets annuels.
 * - au plus MAX_COURSES_PER_SYNC appels « supports » par synchro, les plus anciens d'abord ;
 * - un cours dont les supports datent de moins de 24 h n'est pas rappelé ;
 * - aucun fichier n'est téléchargé ni stocké ici.
 * Renvoie la liste des parties en échec (synchro partielle).
 */
export async function syncSchoolDocs(token: MygesToken, year: number, fetchImpl?: typeof fetch, now = new Date()): Promise<string[]> {
  const failed: string[] = [];
  let courses: MygesYearCourse[] | null = null;
  try {
    courses = normalizeCourses(await apiGet<unknown>(token, `/me/${year}/courses`, fetchImpl));
    await saveData("courses", courses);
  } catch (error) {
    if (error instanceof MygesError && error.kind === "expired") throw error;
    failed.push("cours de l'année");
  }
  if (courses) {
    const previous = (await storedData<CourseFilesPayload>("course-files"))?.data.byCourse ?? {};
    const byCourse: Record<string, CourseFilesEntry> = {};
    for (const c of courses) if (previous[c.rcId]) byCourse[c.rcId] = previous[c.rcId];
    const stale = courses
      .filter((c) => c.hasDocuments)
      .filter((c) => !byCourse[c.rcId] || now.getTime() - Date.parse(byCourse[c.rcId].fetchedAt) >= FILES_TTL_MS || byCourse[c.rcId].error)
      .sort((a, b) => Date.parse(byCourse[a.rcId]?.fetchedAt ?? "1970-01-01") - Date.parse(byCourse[b.rcId]?.fetchedAt ?? "1970-01-01"))
      .slice(0, MAX_COURSES_PER_SYNC);
    let errors = 0;
    for (const c of stale) {
      try {
        byCourse[c.rcId] = { fetchedAt: now.toISOString(), files: normalizeCourseFiles(await apiGet<unknown>(token, `/me/${encodeURIComponent(c.rcId)}/files`, fetchImpl)) };
      } catch (error) {
        if (error instanceof MygesError && error.kind === "expired") throw error;
        byCourse[c.rcId] = { fetchedAt: now.toISOString(), files: byCourse[c.rcId]?.files ?? [], error: error instanceof Error ? error.message : "Erreur MyGES" };
        errors++;
      }
    }
    if (errors) failed.push(`supports (${errors} cours)`);
    await saveData("course-files", { byCourse } satisfies CourseFilesPayload);
  }
  try {
    const projects: MygesAnnualProject[] = normalizeProjects(await apiGet<unknown>(token, `/me/${year}/projects`, fetchImpl));
    await saveData("annual-projects", projects);
  } catch (error) {
    if (error instanceof MygesError && error.kind === "expired") throw error;
    failed.push("projets annuels");
  }
  return failed;
}

/** Synchronisation complète. En cas d'indisponibilité, les dernières données valides restent en base. */
export async function syncMyges(fetchImpl?: typeof fetch, now = new Date()): Promise<SyncSummary> {
  const d = await db();
  const partial: string[] = [];
  try {
    const token = await currentToken();
    const from = new Date(now.getTime() - 7 * 86400_000);
    const to = new Date(now.getTime() + 60 * 86400_000);
    const agenda = await apiGet<unknown[]>(token, `/me/agenda?start=${from.getTime()}&end=${to.getTime()}`, fetchImpl);
    const counts = await applyAgenda(normalizeAgenda((agenda ?? []) as never), from, to, now);
    const years = (await apiGet<number[]>(token, "/me/years", fetchImpl).catch(() => null)) ?? [];
    const year = years.length ? Math.max(...years) : null;
    const optional: Array<[string, () => Promise<unknown>]> = year
      ? [
          ["grades", async () => normalizeGrades(((await apiGet<unknown[]>(token, `/me/${year}/grades`, fetchImpl)) ?? []) as never)],
          ["absences", async () => normalizeAbsences((await apiGet<unknown[]>(token, `/me/${year}/absences`, fetchImpl)) as never)],
          ["projects", async () => normalizeProjectSteps((await apiGet<unknown[]>(token, `/me/nextProjectSteps`, fetchImpl)) as never)],
          ["news", async () => normalizeNews((await apiGet<unknown>(token, `/me/news?page=0&size=20`, fetchImpl)) as never)],
        ]
      : [];
    for (const [kind, load] of optional) {
      try {
        const payload = await load();
        await saveData(kind, payload);
        if (kind === "grades") {
          // Carnet de notes DAILY : import des notes MyGES, sans toucher aux saisies manuelles.
          try {
            await importMygesGrades(payload as MygesGrade[]);
          } catch {
            partial.push("carnet de notes");
          }
        }
      } catch (error) {
        if (error instanceof MygesError && error.kind === "expired") throw error;
        partial.push(kind);
      }
    }
    if (year) partial.push(...(await syncSchoolDocs(token, year, fetchImpl, now)));
    await d.query(`UPDATE myges_account SET last_sync_at=$1, last_error=$2, status='connected', updated_at=now() WHERE id='owner'`, [now.toISOString(), partial.length ? `Partiel : ${partial.join(", ")}` : null]);
    await d.query(`INSERT INTO myges_runs (ok, summary) VALUES (TRUE, $1)`, [JSON.stringify({ ...counts, partial })]);
    return { ok: true, ...counts, partial };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur MyGES";
    const status = error instanceof MygesError && (error.kind === "expired" || error.kind === "credentials") ? "expired" : "error";
    await d.query(`UPDATE myges_account SET last_error=$1, status=$2, updated_at=now() WHERE id='owner'`, [message, status]);
    await d.query(`INSERT INTO myges_runs (ok, summary) VALUES (FALSE, $1)`, [message]);
    return { ok: false, added: 0, changed: 0, cancelled: 0, unchanged: 0, partial, error: message };
  }
}

/** Synchronise si la dernière synchro a plus de `maxAgeMinutes` (déclenché à l'ouverture de l'agenda, sans cron). */
export async function syncIfStale(maxAgeMinutes = 120): Promise<SyncSummary | null> {
  const s = await accountStatus();
  if (s.status !== "connected") return null;
  if (s.lastSyncAt && Date.now() - Date.parse(s.lastSyncAt) < maxAgeMinutes * 60_000) return null;
  return syncMyges();
}

export type StoredKind = "grades" | "absences" | "projects" | "news" | "courses" | "course-files" | "annual-projects";

export type StoredCourse = MygesCourseEvent & { status: "scheduled" | "changed" | "cancelled"; changes: Array<{ field: string; from: string | null; to: string | null; at: string }> };

export async function storedCourses(from: Date, to: Date): Promise<StoredCourse[]> {
  const d = await db();
  const rows = await d.query(`SELECT * FROM myges_events WHERE start_at < $2 AND end_at >= $1 ORDER BY start_at`, [from.toISOString(), to.toISOString()]);
  const iso = (v: unknown) => new Date(v as string).toISOString();
  return rows.map((r) => ({
    reservationId: String(r.reservation_id),
    name: String(r.name),
    type: (r.type as string | null) ?? undefined,
    modality: (r.modality as string | null) ?? undefined,
    startAt: iso(r.start_at),
    endAt: iso(r.end_at),
    teacher: (r.teacher as string | null) ?? undefined,
    room: (r.room as string | null) ?? undefined,
    campus: (r.campus as string | null) ?? undefined,
    color: (r.color as string | null) ?? undefined,
    status: r.status as StoredCourse["status"],
    changes: Array.isArray(r.changes) ? (r.changes as StoredCourse["changes"]) : JSON.parse(String(r.changes ?? "[]")),
  }));
}

/** Campus déjà vus, du plus ancien au plus récent : l'ordre fixe leur couleur. */
export async function knownCampuses(): Promise<string[]> {
  const rows = await (await db()).query(`SELECT campus FROM myges_events WHERE campus IS NOT NULL AND campus <> '' GROUP BY campus ORDER BY MIN(start_at), campus`);
  return rows.map((r) => String(r.campus));
}

export async function storedData<T>(kind: StoredKind): Promise<{ data: T; fetchedAt: string } | null> {
  const d = await db();
  const rows = await d.query(`SELECT payload, fetched_at FROM myges_data WHERE kind=$1`, [kind]);
  if (!rows[0]) return null;
  const payload = rows[0].payload;
  let data = (typeof payload === "string" ? JSON.parse(payload) : payload) as unknown;
  // Supports enregistrés avant la correction du nom (champ « label » de MyGES) : réparés à la lecture.
  if (kind === "course-files" && data && typeof data === "object" && "byCourse" in data) {
    const byCourse = (data as { byCourse: Record<string, { files?: Array<Parameters<typeof displayFile>[0]> }> }).byCourse;
    data = { ...data, byCourse: Object.fromEntries(Object.entries(byCourse).map(([k, v]) => [k, { ...v, files: (v.files ?? []).map(displayFile) }])) };
  }
  if (kind === "annual-projects" && Array.isArray(data)) {
    data = data.map((p: { files?: Array<Parameters<typeof displayFile>[0]> }) => ({ ...p, files: (p.files ?? []).map(displayFile) }));
  }
  return { data: data as T, fetchedAt: new Date(rows[0].fetched_at as string).toISOString() };
}
