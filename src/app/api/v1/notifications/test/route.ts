import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { rateLimit } from "@/lib/auth/ratelimit";
import { ownerOnly } from "@/lib/notifications/api";
import { DEVICE_COOKIE } from "@/lib/notifications/device-cookie";
import { deliver } from "@/lib/notifications/dispatch";
import { pokeSoon } from "@/lib/notifications/loop";
import { suppression } from "@/lib/notifications/policy";
import { readShabbat } from "@/lib/notifications/shabbat";
import { createTest, deliveryOf, getPrefs } from "@/lib/notifications/store";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

/**
 * Vraie notification de test, sur cet appareil. `delaySeconds: 60` passe par le planificateur :
 * de quoi fermer l'application et verrouiller le téléphone avant l'arrivée.
 */
export async function POST(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = z.object({ delaySeconds: z.union([z.literal(0), z.literal(60)]).default(0) }).safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Demande invalide");
  const device = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!device) return jsonError(409, "Cet appareil n'est pas encore activé");
  const limit = rateLimit("notif-test", 6, 10 * 60_000);
  if (!limit.allowed) return jsonError(429, `Trop de tests, réessaie dans ${limit.retryAfter} s`);
  try {
    const now = new Date();
    const [prefs, shabbat] = [await getPrefs(), (await readShabbat()).windows];
    if (!prefs.enabled) return jsonError(409, "Les notifications sont coupées dans les réglages");
    const due = new Date(now.getTime() + parsed.data.delaySeconds * 1000);
    const muted = suppression(prefs, shabbat, due);
    if (muted) return jsonError(409, `${muted.reason === "chabbat" ? "Mode Chabbat" : "Heures silencieuses"} : aucune alerte ne part avant le ${formatDateTime(muted.until)}`);
    const id = await createTest(device, due);
    if (!id) return jsonError(409, "Cet appareil n'est plus enregistré : réactive les notifications");
    if (parsed.data.delaySeconds) {
      pokeSoon();
      return NextResponse.json({ id, state: "scheduled", dueAt: due.toISOString() }, { status: 202, headers: noStore });
    }
    await deliver(prefs, shabbat, now);
    const r = await deliveryOf(id);
    return NextResponse.json({ id, state: r?.state ?? "gone", error: r ? r.error : "Abonnement expiré : réactive les notifications" }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

/** Suivi d'un test : envoyé, reçu par l'appareil, ou en erreur. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return jsonError(400, "Identifiant invalide");
  try {
    const r = await deliveryOf(id.data);
    return r ? NextResponse.json(r, { headers: noStore }) : jsonError(404, "Envoi introuvable");
  } catch (error) {
    return dbFailure(error);
  }
}
