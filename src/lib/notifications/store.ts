import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { decrypt, encrypt } from "@/lib/crypto";
import { db } from "@/lib/db/client";
import { DEFAULT_PREFS, PrefsSchema, type Category, type DeviceView, type Draft, type NotificationView, type Prefs } from "./types";

/** Accès base des notifications. Les abonnements push sont chiffrés (AES-256-GCM) et ne sortent jamais de l'API. */

const parse = <T,>(v: unknown): T => (typeof v === "string" ? (JSON.parse(v) as T) : (v as T));
const iso = (v: unknown): string | null => (v ? new Date(v as string).toISOString() : null);

/* ---------- État et préférences ---------- */

export async function getState<T>(key: string): Promise<T | null> {
  const rows = await (await db()).query(`SELECT value FROM notif_state WHERE key=$1`, [key]);
  return rows[0] ? parse<T>(rows[0].value) : null;
}

export async function setState(key: string, value: unknown): Promise<void> {
  await (await db()).query(`INSERT INTO notif_state (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [key, JSON.stringify(value)]);
}

export async function getPrefs(): Promise<Prefs> {
  const stored = await getState<Partial<Prefs>>("prefs");
  // Réglages d'avant les alertes détaillées : passage unique au contenu complet. Le choix fait ensuite est respecté.
  const parsed = PrefsSchema.safeParse(stored && stored.version === undefined ? { ...stored, preview: "full", version: 2 } : (stored ?? {}));
  return parsed.success ? parsed.data : DEFAULT_PREFS;
}

export async function savePrefs(input: unknown): Promise<{ ok: true; prefs: Prefs } | { ok: false; errors: string[] }> {
  const parsed = PrefsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`) };
  await setState("prefs", parsed.data);
  return { ok: true, prefs: parsed.data };
}

/* ---------- Création ---------- */

/** Enregistre une notification. Renvoie false si elle existe déjà ou si sa catégorie est désactivée. */
export async function emit(draft: Draft, prefs: Prefs, now = new Date()): Promise<boolean> {
  if (!prefs.enabled || (!prefs.categories[draft.category] && draft.category !== "systeme")) return false;
  const rows = await (await db()).query(
    `INSERT INTO notifications (id, dedupe_key, category, title, body, href, due_at, expires_at, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [randomUUID(), draft.dedupeKey, draft.category, draft.title.slice(0, 200), draft.body.slice(0, 500), draft.href, draft.dueAt ?? null, draft.expiresAt ?? null, now.toISOString()],
  );
  return rows.length > 0;
}

/* ---------- Appareils ---------- */

export type PushSubscriptionData = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Services push officiels des navigateurs. Toute autre adresse est refusée (le serveur ne doit pas appeler une URL arbitraire). */
const SERVICES: Array<[RegExp, string]> = [
  [/(^|\.)push\.apple\.com$/, "Apple"],
  [/^(fcm|android)\.googleapis\.com$/, "Google"],
  [/(^|\.)push\.services\.mozilla\.com$/, "Mozilla"],
  [/(^|\.)notify\.windows\.com$/, "Microsoft"],
];

export function pushService(endpoint: string): string | null {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || u.port || u.username || endpoint.length > 2000) return null;
    return SERVICES.find(([re]) => re.test(u.hostname))?.[1] ?? null;
  } catch {
    return null;
  }
}

const KEY_RE = /^[A-Za-z0-9_-]{16,200}={0,2}$/;

export function parseSubscription(input: unknown): PushSubscriptionData | null {
  const s = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (typeof s?.endpoint !== "string" || !pushService(s.endpoint)) return null;
  const { p256dh, auth } = s.keys ?? {};
  if (typeof p256dh !== "string" || typeof auth !== "string" || !KEY_RE.test(p256dh) || !KEY_RE.test(auth)) return null;
  return { endpoint: s.endpoint, keys: { p256dh, auth } };
}

const hash = (v: string) => createHash("sha256").update(v).digest("hex");

export async function saveDevice(sub: PushSubscriptionData, label: string): Promise<string> {
  const rows = await (await db()).query(
    `INSERT INTO push_devices (id, endpoint_hash, subscription_enc, service, label) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (endpoint_hash) DO UPDATE SET subscription_enc=EXCLUDED.subscription_enc, label=EXCLUDED.label, enabled=TRUE, last_error=NULL RETURNING id`,
    [randomUUID(), hash(sub.endpoint), encrypt(JSON.stringify(sub)), pushService(sub.endpoint), label.trim().slice(0, 60) || "Appareil"],
  );
  return String(rows[0].id);
}

export async function listDevices(currentId?: string | null): Promise<DeviceView[]> {
  const rows = await (await db()).query(`SELECT id, label, service, enabled, created_at, last_sent_at, last_received_at, last_error FROM push_devices ORDER BY created_at`);
  return rows.map((r) => ({ id: String(r.id), label: String(r.label), service: String(r.service), enabled: Boolean(r.enabled), current: r.id === currentId, createdAt: iso(r.created_at)!, lastSentAt: iso(r.last_sent_at), lastReceivedAt: iso(r.last_received_at), lastError: (r.last_error as string | null) ?? null }));
}

export async function readSubscription(deviceId: string): Promise<PushSubscriptionData | null> {
  const rows = await (await db()).query(`SELECT subscription_enc FROM push_devices WHERE id=$1`, [deviceId]);
  return rows[0] ? (JSON.parse(decrypt(String(rows[0].subscription_enc))) as PushSubscriptionData) : null;
}

export async function setDeviceEnabled(id: string, enabled: boolean): Promise<boolean> {
  return (await (await db()).query(`UPDATE push_devices SET enabled=$2 WHERE id=$1 RETURNING id`, [id, enabled])).length > 0;
}

export async function deleteDevice(id: string): Promise<boolean> {
  return (await (await db()).query(`DELETE FROM push_devices WHERE id=$1 RETURNING id`, [id])).length > 0;
}

/* ---------- Centre ---------- */

export async function listNotifications(options: { category?: Category | null; before?: string | null; limit?: number } = {}): Promise<NotificationView[]> {
  const rows = await (await db()).query(
    `SELECT n.id, n.category, n.title, n.body, n.href, n.status, n.created_at, n.read_at,
            count(p.id) FILTER (WHERE p.state='sent')::int AS sent,
            count(p.id) FILTER (WHERE p.received_at IS NOT NULL)::int AS received,
            count(p.id) FILTER (WHERE p.state='failed')::int AS failed,
            count(p.id) FILTER (WHERE p.state IN ('pending','sending'))::int AS pending,
            max(p.last_error) FILTER (WHERE p.state IN ('failed','pending')) AS error
       FROM notifications n LEFT JOIN push_deliveries p ON p.notification_id = n.id
      WHERE n.deleted=FALSE AND ($1::text IS NULL OR n.category=$1) AND ($2::timestamptz IS NULL OR n.created_at < $2)
      GROUP BY n.id ORDER BY n.created_at DESC, n.id LIMIT $3`,
    [options.category ?? null, options.before ?? null, Math.min(options.limit ?? 60, 200)],
  );
  return rows.map((r) => ({ id: String(r.id), category: r.category as Category, title: String(r.title), body: String(r.body), href: String(r.href), createdAt: iso(r.created_at)!, readAt: iso(r.read_at), status: r.status as NotificationView["status"], delivery: { sent: Number(r.sent), received: Number(r.received), failed: Number(r.failed), pending: Number(r.pending), error: (r.error as string | null) ?? null } }));
}

export async function unreadCount(): Promise<number> {
  return Number((await (await db()).query(`SELECT count(*)::int AS n FROM notifications WHERE deleted=FALSE AND read_at IS NULL`))[0].n);
}

/** `ids` à null : toutes. */
export async function markRead(ids: string[] | null, read: boolean): Promise<void> {
  await (await db()).query(`UPDATE notifications SET read_at=CASE WHEN $2 THEN COALESCE(read_at, now()) ELSE NULL END WHERE deleted=FALSE AND ($1::text[] IS NULL OR id = ANY($1::text[]))`, [ids, read]);
}

/** Suppression douce : la clé unique reste, l'événement supprimé ne revient donc pas. Aucun envoi en attente ne part. */
export async function removeNotifications(ids: string[]): Promise<void> {
  const d = await db();
  await d.query(`UPDATE notifications SET deleted=TRUE WHERE id = ANY($1::text[])`, [ids]);
  await d.query(`DELETE FROM push_deliveries WHERE state='pending' AND notification_id = ANY($1::text[])`, [ids]);
}

/** Accusé de réception envoyé par l'appareil (service worker) : seule preuve d'une réception réelle. */
export async function markReceived(notificationId: string, deviceId: string): Promise<boolean> {
  const d = await db();
  const rows = await d.query(`UPDATE push_deliveries SET received_at=COALESCE(received_at, now()) WHERE notification_id=$1 AND device_id=$2 RETURNING id`, [notificationId, deviceId]);
  if (rows.length) await d.query(`UPDATE push_devices SET last_received_at=now() WHERE id=$1`, [deviceId]);
  return rows.length > 0;
}

export type DelayStats = { count: number; medianSeconds: number | null; maxSeconds: number | null };

/** Retards réellement observés entre l'heure prévue d'un rappel et son acceptation par le service push (30 jours). */
export async function delayStats(): Promise<DelayStats> {
  const r = (await (await db()).query(
    `SELECT count(*)::int AS n, percentile_cont(0.5) WITHIN GROUP (ORDER BY s) AS med, max(s) AS max FROM (
       SELECT EXTRACT(EPOCH FROM (p.sent_at - n.due_at)) AS s FROM push_deliveries p JOIN notifications n ON n.id=p.notification_id
        WHERE p.sent_at IS NOT NULL AND n.due_at IS NOT NULL AND p.sent_at > now() - interval '30 days') t`,
  ))[0];
  const n = (v: unknown) => (v === null || v === undefined ? null : Math.max(0, Math.round(Number(v))));
  return { count: Number(r.n), medianSeconds: n(r.med), maxSeconds: n(r.max) };
}

export async function purgeOld(now = new Date()): Promise<void> {
  await (await db()).query(`DELETE FROM notifications WHERE created_at < $1`, [new Date(now.getTime() - 120 * 86400_000).toISOString()]);
}

/** Test demandé depuis un appareil : envoyé à cet appareil seulement. */
export async function createTest(deviceId: string, due: Date): Promise<string | null> {
  const d = await db();
  if (!(await d.query(`SELECT id FROM push_devices WHERE id=$1 AND enabled=TRUE`, [deviceId])).length) return null;
  const id = randomUUID();
  await d.query(
    `INSERT INTO notifications (id, dedupe_key, category, title, body, href, status, due_at, expires_at) VALUES ($1,$2,'systeme','Notification de test','DAILY peut t''envoyer des alertes sur cet appareil.','/notifications','queued',$3,$4)`,
    [id, `test:${id}`, due.toISOString(), new Date(due.getTime() + 30 * 60_000).toISOString()],
  );
  await d.query(`INSERT INTO push_deliveries (notification_id, device_id, next_attempt_at) VALUES ($1,$2,$3)`, [id, deviceId, due.toISOString()]);
  return id;
}

export type DeliveryStatus = { state: "pending" | "sending" | "sent" | "failed"; attempts: number; dueAt: string | null; sentAt: string | null; receivedAt: string | null; error: string | null };

export async function deliveryOf(notificationId: string): Promise<DeliveryStatus | null> {
  const r = (await (await db()).query(`SELECT p.state, p.attempts, p.sent_at, p.received_at, p.last_error, n.due_at FROM push_deliveries p JOIN notifications n ON n.id=p.notification_id WHERE p.notification_id=$1 LIMIT 1`, [notificationId]))[0];
  return r ? { state: r.state as DeliveryStatus["state"], attempts: Number(r.attempts), dueAt: iso(r.due_at), sentAt: iso(r.sent_at), receivedAt: iso(r.received_at), error: (r.last_error as string | null) ?? null } : null;
}
