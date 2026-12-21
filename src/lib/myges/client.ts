import "server-only";

/**
 * Client MyGES en lecture seule (API Kordis utilisée par l'application officielle).
 * - Le mot de passe sert UNE fois à obtenir un jeton ; il n'est ni stocké ni journalisé.
 * - Le jeton dure environ 6,5 jours et ne se renouvelle pas sans le mot de passe :
 *   à expiration, l'utilisateur se reconnecte (il est prévenu la veille).
 * Corrige par rapport à l'intégration existante : réponse 204 = liste vide, durée réelle
 * du jeton, User-Agent explicite, coefficient « N.C. » = non communiqué (jamais 1).
 */
const AUTH_URL = "https://authentication.kordis.fr/oauth/authorize?response_type=token&client_id=skolae-app";
const API = "https://api.kordis.fr";
const UA = "daily/1.0";

export type MygesErrorKind = "credentials" | "expired" | "unavailable" | "format";
export class MygesError extends Error {
  constructor(public readonly kind: MygesErrorKind, message: string) {
    super(message);
  }
}

export type MygesToken = { accessToken: string; tokenType: string; expiresAt: string };

export async function login(username: string, password: string, fetchImpl: typeof fetch = fetch): Promise<MygesToken> {
  if (!username || !password) throw new MygesError("credentials", "Identifiant et mot de passe requis");
  let res: Response;
  try {
    res = await fetchImpl(AUTH_URL, {
      method: "GET",
      redirect: "manual",
      headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`, "utf8").toString("base64")}`, "User-Agent": UA },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new MygesError("unavailable", "MyGES ne répond pas");
  }
  if (res.status === 401 || res.status === 403) throw new MygesError("credentials", "Identifiants refusés par MyGES");
  const location = res.headers.get("location") ?? "";
  const fragment = location.split("#")[1] ?? "";
  const params = new URLSearchParams(fragment);
  const accessToken = params.get("access_token");
  if (!accessToken) {
    if (res.status >= 500) throw new MygesError("unavailable", `MyGES indisponible (${res.status})`);
    throw new MygesError("format", "Réponse d'authentification inattendue");
  }
  const seconds = Number(params.get("expires_in"));
  // Valeur réelle observée : environ 560 000 s. Si absente, on reste prudent : 6 jours.
  const ttl = Number.isFinite(seconds) && seconds > 0 ? seconds : 6 * 86400;
  return { accessToken, tokenType: params.get("token_type") || "bearer", expiresAt: new Date(Date.now() + ttl * 1000).toISOString() };
}

export async function apiGet<T>(token: MygesToken, path: string, fetchImpl: typeof fetch = fetch): Promise<T | null> {
  let res: Response;
  try {
    res = await fetchImpl(`${API}${path}`, { headers: { Authorization: `${token.tokenType} ${token.accessToken}`, Accept: "application/json", "User-Agent": UA }, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new MygesError("unavailable", "MyGES ne répond pas");
  }
  if (res.status === 204) return null;
  if (res.status === 401) throw new MygesError("expired", "Session MyGES expirée : reconnexion nécessaire");
  if (res.status === 403) throw new MygesError("credentials", "Accès refusé par MyGES");
  if (res.status >= 500) throw new MygesError("unavailable", `MyGES indisponible (${res.status})`);
  if (!res.ok) throw new MygesError("format", `Réponse MyGES ${res.status} sur ${path.split("?")[0]}`);
  const body = (await res.json().catch(() => null)) as { result?: T } | null;
  if (!body || !("result" in body)) throw new MygesError("format", "Réponse MyGES illisible");
  return body.result ?? null;
}

/**
 * Fichier binaire (support de cours, fichier de projet) : renvoie la réponse brute pour la relayer
 * en flux, sans la lire ni la stocker. Les erreurs suivent les mêmes règles que apiGet.
 */
export async function apiGetBinary(token: MygesToken, path: string, fetchImpl: typeof fetch = fetch): Promise<Response> {
  let res: Response;
  try {
    res = await fetchImpl(`${API}${path}`, { headers: { Authorization: `${token.tokenType} ${token.accessToken}`, Accept: "*/*", "User-Agent": UA }, signal: AbortSignal.timeout(120_000) });
  } catch {
    throw new MygesError("unavailable", "MyGES ne répond pas");
  }
  if (res.status === 401) throw new MygesError("expired", "Session MyGES expirée : reconnexion nécessaire");
  if (res.status === 403) throw new MygesError("credentials", "Accès refusé par MyGES");
  if (res.status === 404 || res.status === 204) throw new MygesError("format", "Fichier introuvable sur MyGES");
  if (res.status >= 500) throw new MygesError("unavailable", `MyGES indisponible (${res.status})`);
  if (!res.ok) throw new MygesError("format", `Réponse MyGES ${res.status}`);
  return res;
}

/* ---------- Données normalisées ---------- */

export type MygesCourseEvent = {
  reservationId: string;
  name: string;
  type?: string;
  modality?: string;
  startAt: string;
  endAt: string;
  teacher?: string;
  room?: string;
  campus?: string;
  color?: string;
};

type RawAgenda = {
  reservation_id: number | string;
  name?: string;
  type?: string;
  modality?: string;
  start_date: number;
  end_date: number;
  teacher?: string;
  discipline?: { name?: string; teacher?: string } | null;
  rooms?: Array<{ name?: string; campus?: string; color?: string }> | null;
};

export function normalizeAgenda(raw: RawAgenda[]): MygesCourseEvent[] {
  return raw
    .filter((r) => r && r.reservation_id !== undefined && Number.isFinite(r.start_date) && Number.isFinite(r.end_date))
    .map((r) => {
      const room = r.rooms?.[0];
      return {
        reservationId: String(r.reservation_id),
        name: (r.name || r.discipline?.name || "Cours").trim(),
        type: r.type || undefined,
        modality: r.modality || undefined,
        startAt: new Date(r.start_date).toISOString(),
        endAt: new Date(r.end_date).toISOString(),
        teacher: (r.teacher || r.discipline?.teacher || "").trim() || undefined,
        room: room?.name?.trim() || undefined,
        campus: room?.campus?.trim() || undefined,
        color: room?.color || undefined,
      };
    });
}

export function parseCoef(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v !== "string") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null; // « N.C. » → non communiqué
}

export type MygesGrade = { course: string; coef: number | null; ects: number | null; grades: number[]; exam: number | null; average: number | null; trimester?: string; teacher?: string };

export function normalizeGrades(raw: Array<Record<string, unknown>>): MygesGrade[] {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : null);
  return raw.map((g) => ({
    course: String(g.course ?? "Matière"),
    coef: parseCoef(g.coef),
    ects: parseCoef(g.ects),
    grades: Array.isArray(g.grades) ? (g.grades as unknown[]).map(n).filter((x): x is number => x !== null) : [],
    exam: n(g.exam),
    average: n(g.average),
    trimester: typeof g.trimester_name === "string" ? g.trimester_name : undefined,
    teacher: [g.teacher_first_name, g.teacher_last_name].filter((x) => typeof x === "string" && x).join(" ") || undefined,
  }));
}

export type MygesAbsence = { course: string; date: string; justified: boolean; trimester?: string };
export function normalizeAbsences(raw: Array<Record<string, unknown>> | null): MygesAbsence[] {
  return (raw ?? []).map((a) => ({ course: String(a.course_name ?? "Cours"), date: new Date(Number(a.date)).toISOString(), justified: Boolean(a.justified), trimester: typeof a.trimester_name === "string" ? a.trimester_name : undefined }));
}

export function stripHtml(html: unknown): string {
  return typeof html === "string" ? html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim() : "";
}

export type MygesProjectStep = { title: string; course?: string; dueAt: string; description: string };
export function normalizeProjectSteps(raw: Array<Record<string, unknown>> | null): MygesProjectStep[] {
  return (raw ?? [])
    .filter((s) => Number.isFinite(Number(s.psp_limit_date)))
    .map((s) => ({ title: String(s.pro_name ?? s.psp_type ?? "Étape de projet"), course: typeof s.course_name === "string" ? s.course_name : undefined, dueAt: new Date(Number(s.psp_limit_date)).toISOString(), description: stripHtml(s.psp_desc).slice(0, 2000) }));
}

export type MygesNews = { id: string; title: string; date: string; text: string };
export function normalizeNews(raw: { content?: Array<Record<string, unknown>> } | Array<Record<string, unknown>> | null): MygesNews[] {
  const list = Array.isArray(raw) ? raw : (raw?.content ?? []);
  return list.map((n) => ({ id: String(n.ne_id ?? n.id ?? ""), title: String(n.title ?? "Actualité"), date: new Date(Number(n.date)).toISOString(), text: stripHtml(n.html).slice(0, 4000) }));
}

/* ---------- Cours de l'année, supports et projets ----------
 * La forme exacte de ces réponses n'est pas documentée officiellement : normalisation défensive.
 * Les identifiants sont gardés sous forme de texte « sûr » (lettres, chiffres, tiret, souligné),
 * les champs inconnus de type simple sont conservés à part dans `extra`.
 */

type Raw = Record<string, unknown>;
const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const idOf = (...values: unknown[]): string | null => {
  for (const v of values) {
    if ((typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.trim())) {
      const s = String(v).trim();
      if (SAFE_ID.test(s)) return s;
    }
  }
  return null;
};
const text = (...values: unknown[]): string | undefined => {
  for (const v of values) if (typeof v === "string" && v.trim()) return v.trim();
  return undefined;
};
const dateOf = (...values: unknown[]): string | undefined => {
  for (const v of values) {
    if (v === null || v === undefined || v === "") continue;
    const d = typeof v === "number" || (typeof v === "string" && /^\d{10,}$/.test(v)) ? new Date(Number(v)) : new Date(String(v));
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return undefined;
};
function listOf(raw: unknown, keys: string[] = ["content", "files", "result", "items"]): Raw[] {
  if (Array.isArray(raw)) return raw.filter((x): x is Raw => !!x && typeof x === "object");
  if (raw && typeof raw === "object") for (const k of keys) if (Array.isArray((raw as Raw)[k])) return listOf((raw as Raw)[k]);
  return [];
}
function extraOf(r: Raw, known: string[]): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(r)) {
    if (known.includes(k)) continue;
    if (typeof v === "string" && v.length <= 300) out[k] = v;
    else if (typeof v === "number" || typeof v === "boolean") out[k] = v;
  }
  return out;
}
function teacherOf(v: unknown, r: Raw): string | undefined {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (v && typeof v === "object") {
    const t = v as Raw;
    const full = [t.firstname ?? t.first_name, t.lastname ?? t.last_name].filter((x) => typeof x === "string" && x).join(" ");
    if (full) return full;
    if (typeof t.name === "string") return t.name;
  }
  const full = [r.teacher_first_name, r.teacher_last_name].filter((x) => typeof x === "string" && x).join(" ");
  return full || undefined;
}

export type MygesYearCourse = { rcId: string; name: string; teacher?: string; coef: number | null; ects: number | null; trimester?: string; hasDocuments: boolean; syllabusId?: string };

export function normalizeCourses(raw: unknown): MygesYearCourse[] {
  const out: MygesYearCourse[] = [];
  for (const c of listOf(raw)) {
    const rcId = idOf(c.rc_id, c.id);
    if (!rcId) continue;
    out.push({
      rcId,
      name: text(c.name, c.course_name, c.title) ?? "Cours",
      teacher: teacherOf(c.teacher, c),
      coef: parseCoef(c.coef),
      ects: parseCoef(c.ects),
      trimester: text(c.trimester, c.trimester_name),
      hasDocuments: c.has_documents === true || c.has_documents === 1 || c.has_documents === "true",
      syllabusId: idOf(c.syllabus_id) ?? undefined,
    });
  }
  return out;
}

export type MygesFile = { id: string; name: string; type?: string; date?: string; size?: number; extra: Record<string, string | number | boolean> };

/** Nom affiché d'un support : intitulé + extension (sans la doubler). */
export function fileName(label: string | undefined, extension: string | undefined): string | undefined {
  if (!label) return undefined;
  const ext = extension ? (extension.startsWith(".") ? extension : `.${extension}`) : "";
  return ext && !label.toLowerCase().endsWith(ext.toLowerCase()) ? `${label}${ext}` : label;
}

/** Répare un support enregistré par une version antérieure (nom générique « support-… »). */
export function displayFile<T extends { id: string; name: string; date?: string; extra?: Record<string, string | number | boolean> }>(f: T): T {
  if (!/^support-/.test(f.name) || !f.extra) return f;
  const label = typeof f.extra.label === "string" && f.extra.label.trim() ? f.extra.label.trim() : undefined;
  const ext = typeof f.extra.extension === "string" ? f.extra.extension : undefined;
  const date = typeof f.extra.update_date === "number" ? new Date(f.extra.update_date).toISOString() : f.date;
  return { ...f, name: fileName(label, ext) ?? f.name, date };
}

export function normalizeCourseFiles(raw: unknown): MygesFile[] {
  const out: MygesFile[] = [];
  for (const f of listOf(raw)) {
    const id = idOf(f.oc_id, f.id, f.file_id, f.document_id);
    if (!id) continue;
    const size = Number(f.size ?? f.file_size);
    out.push({
      id,
      // Forme réelle observée : { id, type, label, extension, update_date } ; les autres noms restent en secours.
      name: fileName(text(f.label, f.name, f.title, f.oc_name, f.file_name, f.filename), text(f.extension)) ?? `support-${id}`,
      type: text(f.type, f.oc_type, f.mime_type),
      date: dateOf(f.update_date, f.date, f.oc_date, f.upload_date, f.creation_date),
      size: Number.isFinite(size) && size > 0 ? size : undefined,
      extra: extraOf(f, ["oc_id", "id", "file_id", "document_id", "name", "title", "label", "oc_name", "file_name", "filename", "type", "oc_type", "mime_type", "date", "oc_date", "upload_date", "creation_date", "size", "file_size"]),
    });
  }
  return out;
}

export type MygesAnnualProject = {
  id: string;
  name: string;
  course?: string;
  group?: string;
  steps: Array<{ id?: string; title: string; type?: string; dueAt?: string; description: string }>;
  files: MygesFile[];
  extra: Record<string, string | number | boolean>;
};

export function normalizeProjects(raw: unknown): MygesAnnualProject[] {
  const out: MygesAnnualProject[] = [];
  for (const p of listOf(raw)) {
    const id = idOf(p.pro_id, p.id, p.project_id);
    if (!id) continue;
    const groups = listOf(p.groups ?? p.project_groups, []);
    const steps = listOf(p.steps ?? p.project_steps, []).map((s) => ({
      id: idOf(s.psp_id, s.id) ?? undefined,
      title: text(s.psp_title, s.title, s.name) ?? (Number.isFinite(Number(s.psp_number)) ? `Étape ${Number(s.psp_number)}` : "Étape"),
      type: text(s.psp_type, s.type),
      dueAt: dateOf(s.psp_limit_date, s.limit_date, s.due_date),
      description: stripHtml(s.psp_desc ?? s.description).slice(0, 2000),
    }));
    const files = normalizeCourseFiles(listOf(p.files ?? p.project_files ?? p.projectFiles, [])
      .map((f) => ({ ...f, id: f.pf_id ?? f.id, name: f.pf_title ?? f.pf_file ?? f.name ?? f.title, date: f.pf_crea_date ?? f.date })));
    out.push({
      id,
      name: text(p.name, p.pro_name, p.title) ?? "Projet",
      course: text(p.course_name, p.course),
      group: text(groups[0]?.group_name, groups[0]?.name),
      steps: steps.sort((a, b) => (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9")),
      files,
      extra: extraOf(p, ["pro_id", "id", "project_id", "name", "pro_name", "title", "course_name", "course", "groups", "project_groups", "steps", "project_steps", "files", "project_files", "projectFiles"]),
    });
  }
  return out;
}
