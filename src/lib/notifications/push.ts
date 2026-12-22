import "server-only";
import webpush from "web-push";
import { decrypt, encrypt } from "@/lib/crypto";
import { db } from "@/lib/db/client";
import type { PushSubscriptionData } from "./store";

/**
 * Web Push (norme VAPID), gratuit et sans intermédiaire : DAILY parle directement au service push du navigateur.
 * Les clés VAPID sont créées au premier usage et gardées chiffrées en base ; la clé privée ne quitte jamais le serveur.
 */
type Vapid = { publicKey: string; privateKey: string };
let vapid: Vapid | null = null;

export async function vapidKeys(): Promise<Vapid> {
  if (vapid) return vapid;
  const d = await db();
  const read = async () => (await d.query(`SELECT value_enc FROM app_secrets WHERE name='vapid'`))[0]?.value_enc as string | undefined;
  let stored = await read();
  if (!stored) {
    await d.query(`INSERT INTO app_secrets (name, value_enc) VALUES ('vapid', $1) ON CONFLICT (name) DO NOTHING`, [encrypt(JSON.stringify(webpush.generateVAPIDKeys()))]);
    // Deux instances en même temps : on garde celle qui a été enregistrée.
    stored = (await read())!;
  }
  vapid = JSON.parse(decrypt(stored)) as Vapid;
  return vapid;
}

export function resetVapidCache() {
  vapid = null;
}

export type PushPayload = { id: string; device: string; title: string; body: string; href: string; category: string; badge: number };
export type SendResult = { outcome: "sent" } | { outcome: "gone" | "retry" | "failed"; error: string; retryAfter?: number };

export type Sender = (sub: PushSubscriptionData, payload: PushPayload, ttlSeconds: number) => Promise<SendResult>;

/** Classe une réponse du service push : abonnement mort, échec passager ou refus définitif. */
export function classify(status: number | undefined, retryAfter?: string | null): SendResult {
  if (status && status >= 200 && status < 300) return { outcome: "sent" };
  if (status === 404 || status === 410) return { outcome: "gone", error: "Abonnement expiré ou retiré sur l'appareil" };
  if (status === 429) return { outcome: "retry", error: "Limite du service push atteinte", retryAfter: Math.min(3600, Number(retryAfter) || 300) };
  if (!status) return { outcome: "retry", error: "Service push injoignable" };
  if (status >= 500) return { outcome: "retry", error: `Service push indisponible (${status})` };
  return { outcome: "failed", error: `Refusé par le service push (${status})` };
}

export const sendPush: Sender = async (sub, payload, ttlSeconds) => {
  const keys = await vapidKeys();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  try {
    const r = await webpush.sendNotification(sub, JSON.stringify(payload), {
      vapidDetails: { subject: host ? `https://${host}` : "https://example.com", ...keys },
      TTL: ttlSeconds,
      urgency: "high",
      timeout: 10_000,
    });
    return classify(r.statusCode);
  } catch (error) {
    const e = error as { statusCode?: number; headers?: Record<string, string> };
    return classify(e.statusCode, e.headers?.["retry-after"]);
  }
};
