import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions, verifySessionToken } from "@/lib/auth/session";
import { DEVICE_COOKIE } from "@/lib/notifications/device-cookie";
import { deleteDevice } from "@/lib/notifications/store";

export async function POST() {
  const jar = await cookies();
  const device = jar.get(DEVICE_COOKIE)?.value;
  // Appareil déconnecté : il ne doit plus recevoir d'alertes personnelles.
  if (device && (await verifySessionToken(jar.get(SESSION_COOKIE)?.value))) await deleteDevice(device).catch(() => false);
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  response.cookies.set(DEVICE_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return response;
}
