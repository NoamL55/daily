import { cookies } from "next/headers";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { sessionCookieOptions } from "@/lib/auth/session";
import { encryptionConfigured } from "@/lib/crypto";
import { ownerOnly } from "@/lib/notifications/api";
import { DEVICE_COOKIE } from "@/lib/notifications/device-cookie";
import { ensureLoop } from "@/lib/notifications/loop";
import { vapidKeys } from "@/lib/notifications/push";
import { deleteDevice, listDevices, parseSubscription, saveDevice, setDeviceEnabled } from "@/lib/notifications/store";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };
const current = async () => (await cookies()).get(DEVICE_COOKIE)?.value ?? null;

/** Appareils enregistrés et clé publique d'abonnement. L'adresse push d'un appareil n'est jamais renvoyée. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  if (!encryptionConfigured()) return jsonError(503, "Clé de chiffrement manquante sur le serveur (DAILY_ENCRYPTION_KEY)");
  try {
    return NextResponse.json({ publicKey: (await vapidKeys()).publicKey, devices: await listDevices(await current()) }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function POST(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const data = body.data as { subscription?: unknown; label?: unknown } | null;
  const sub = parseSubscription(data?.subscription);
  if (!sub) return jsonError(422, "Abonnement refusé : service de notification inconnu ou données invalides");
  try {
    const id = await saveDevice(sub, typeof data?.label === "string" ? data.label : "");
    after(() => ensureLoop(true));
    const response = NextResponse.json({ id }, { status: 201, headers: noStore });
    response.cookies.set(DEVICE_COOKIE, id, { ...sessionCookieOptions(), maxAge: 400 * 86400 });
    return response;
  } catch (error) {
    return dbFailure(error);
  }
}

export async function PATCH(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = z.object({ id: z.uuid(), enabled: z.boolean() }).safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Demande invalide");
  try {
    if (!(await setDeviceEnabled(parsed.data.id, parsed.data.enabled))) return jsonError(404, "Appareil introuvable");
    return NextResponse.json({ devices: await listDevices(await current()) }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function DELETE(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = z.object({ id: z.uuid() }).safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Demande invalide");
  try {
    if (!(await deleteDevice(parsed.data.id))) return jsonError(404, "Appareil introuvable");
    return NextResponse.json({ devices: await listDevices(await current()) }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
