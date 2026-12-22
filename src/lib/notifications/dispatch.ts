import "server-only";
import { db } from "@/lib/db/client";
import { recordRun } from "@/lib/service-runs";
import { lockScreenContent, nextSuppressionStart, suppression, type Window } from "./policy";
import { sendPush, type Sender } from "./push";
import { emit, readSubscription, unreadCount } from "./store";
import type { Category, Prefs } from "./types";

/**
 * File d'envoi en base :
 * 1. route()   : chaque notification nouvelle est mise en file pour chaque appareil, ou retenue (silence, Chabbat) ;
 * 2. deliver() : les envois dus sont réservés de façon atomique, envoyés, puis notés envoyés, à retenter ou en échec.
 * Tout peut être relancé ou exécuté deux fois en même temps sans doublon.
 */
export const RETRY_MINUTES = [1, 5, 15, 60];
const STALE_CLAIM_MS = 3 * 60_000;
const DAY_S = 86_400;
/**
 * Un abonnement tout neuf peut être annoncé « inconnu » par le service push pendant quelques secondes.
 * L'appareil n'est donc jamais retiré dans ses dix premières minutes : on réessaie tout de suite, puis on retente plus tard.
 */
const FRESH_DEVICE = `created_at > now() - interval '10 minutes'`;
export const FRESH_PAUSES_MS = [1500, 3000];

export async function route(prefs: Prefs, shabbat: Window[], now = new Date()): Promise<void> {
  const d = await db();
  const t = now.toISOString();
  await d.query(`UPDATE notifications SET status='stale' WHERE status IN ('new','held') AND expires_at IS NOT NULL AND expires_at <= $1`, [t]);
  const muted = suppression(prefs, shabbat, now);
  if (muted) {
    // Les envois en attente (nouvelle tentative) ne partent pas non plus pendant la période.
    await d.query(`UPDATE notifications SET status='held' WHERE status='new' OR (status='queued' AND id IN (SELECT notification_id FROM push_deliveries WHERE state='pending'))`);
    await d.query(`DELETE FROM push_deliveries WHERE state='pending'`);
    return;
  }
  const held = await d.query(`SELECT id, created_at FROM notifications WHERE status='held' AND deleted=FALSE ORDER BY created_at, id`);
  if (held.length > 1) {
    // Après le silence : un seul résumé, pas une rafale. Le détail est dans le centre.
    const last = held[held.length - 1];
    await emit({ dedupeKey: `resume:${String(last.id)}`, category: "systeme", title: `${held.length} notifications t'attendent`, body: "Reçues pendant la période silencieuse. Ouvre DAILY pour les lire.", href: "/notifications", expiresAt: new Date(now.getTime() + 12 * 3600_000).toISOString() }, prefs, now);
    await d.query(`UPDATE notifications SET status='summarised' WHERE status='held' AND id = ANY($1::text[])`, [held.map((h) => String(h.id))]);
  }
  await d.query(
    `INSERT INTO push_deliveries (notification_id, device_id, next_attempt_at) SELECT n.id, v.id, $1 FROM notifications n CROSS JOIN push_devices v WHERE n.status IN ('new','held') AND n.deleted=FALSE AND v.enabled=TRUE ON CONFLICT (notification_id, device_id) DO NOTHING`,
    [t],
  );
  await d.query(`UPDATE notifications SET status='queued' WHERE status IN ('new','held')`);
}

export type DeliverySummary = { sent: number; retry: number; failed: number; gone: number };

export async function deliver(prefs: Prefs, shabbat: Window[], now = new Date(), send: Sender = sendPush, pauses: readonly number[] = FRESH_PAUSES_MS): Promise<DeliverySummary> {
  const d = await db();
  const out: DeliverySummary = { sent: 0, retry: 0, failed: 0, gone: 0 };
  if (suppression(prefs, shabbat, now)) return out;
  const t = now.toISOString();
  await d.query(`UPDATE push_deliveries SET state='failed', last_error=COALESCE(last_error, 'Alerte périmée avant l''envoi') WHERE state='pending' AND notification_id IN (SELECT id FROM notifications WHERE expires_at IS NOT NULL AND expires_at <= $1)`, [t]);
  const claimed = await d.query(
    `UPDATE push_deliveries SET state='sending', attempts=attempts+1, claimed_at=$1 WHERE id IN (
       SELECT id FROM push_deliveries WHERE (state='pending' AND next_attempt_at <= $1) OR (state='sending' AND claimed_at < $2)
       ORDER BY next_attempt_at, id LIMIT 60 FOR UPDATE SKIP LOCKED) RETURNING id, notification_id, device_id, attempts`,
    [t, new Date(now.getTime() - STALE_CLAIM_MS).toISOString()],
  );
  if (!claimed.length) return out;
  const badge = await unreadCount();
  const limit = nextSuppressionStart(prefs, shabbat, now);
  await Promise.all(
    claimed.map(async (c) => {
      const n = (await d.query(`SELECT id, category, title, body, href, expires_at FROM notifications WHERE id=$1 AND deleted=FALSE`, [c.notification_id]))[0];
      const sub = await readSubscription(String(c.device_id)).catch(() => null);
      if (!n || !sub) {
        await d.query(`UPDATE push_deliveries SET state='failed', last_error=$2 WHERE id=$1`, [c.id, n ? "Abonnement illisible : réactive les notifications sur l'appareil" : "Notification supprimée"]);
        out.failed++;
        return;
      }
      // Un téléphone éteint ne doit pas recevoir l'alerte trop tard, ni pendant le silence ou Chabbat.
      const until = Math.min(n.expires_at ? new Date(n.expires_at as string).getTime() : Infinity, limit?.getTime() ?? Infinity);
      const ttl = Math.max(0, Math.min(DAY_S, Math.floor((until - now.getTime()) / 1000)));
      const content = lockScreenContent({ category: n.category as Category, title: String(n.title), body: String(n.body) }, prefs);
      const payload = { id: String(n.id), device: String(c.device_id), ...content, href: String(n.href), category: String(n.category), badge };
      let r = await send(sub, payload, ttl);
      if (r.outcome === "gone" && (await d.query(`SELECT id FROM push_devices WHERE id=$1 AND ${FRESH_DEVICE}`, [c.device_id])).length) {
        for (const pause of pauses) {
          await new Promise((resolve) => setTimeout(resolve, pause));
          r = await send(sub, payload, ttl);
          if (r.outcome !== "gone") break;
        }
        if (r.outcome === "gone") r = { outcome: "retry", error: "Appareil pas encore reconnu par le service de notification" };
      }
      out[r.outcome]++;
      if (r.outcome === "sent") {
        await d.query(`UPDATE push_deliveries SET state='sent', sent_at=now(), last_error=NULL WHERE id=$1`, [c.id]);
        await d.query(`UPDATE push_devices SET last_sent_at=now(), last_error=NULL WHERE id=$1`, [c.device_id]);
      } else if (r.outcome === "gone") {
        await d.query(`DELETE FROM push_devices WHERE id=$1`, [c.device_id]);
      } else {
        const wait = RETRY_MINUTES[Number(c.attempts) - 1];
        const retry = r.outcome === "retry" && wait !== undefined;
        const at = new Date(now.getTime() + Math.max((wait ?? 0) * 60, r.retryAfter ?? 0) * 1000).toISOString();
        await d.query(`UPDATE push_deliveries SET state=$2, next_attempt_at=$3, last_error=$4 WHERE id=$1`, [c.id, retry ? "pending" : "failed", at, r.error]);
        await d.query(`UPDATE push_devices SET last_error=$2 WHERE id=$1`, [c.device_id, r.error]);
      }
    }),
  );
  const bad = out.retry + out.failed;
  void recordRun("push", bad === 0, { error: bad ? `${bad} envoi(s) en échec` : undefined, detail: `${out.sent} envoi(s) accepté(s)` });
  return out;
}

/** Prochaine tentative d'envoi prévue, ou null. */
export async function nextRetryAt(): Promise<Date | null> {
  const r = (await (await db()).query(`SELECT min(CASE WHEN state='sending' THEN claimed_at + interval '3 minutes' ELSE next_attempt_at END) AS at FROM push_deliveries WHERE state IN ('pending','sending')`))[0];
  return r?.at ? new Date(r.at as string) : null;
}
